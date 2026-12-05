package io.github.omerlidor106.reader;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.drawable.Icon;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Binder;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Does the actual speaking inside the Android app, with the device's own text-to-speech.
 *
 * It holds the whole message (as the spoken parts the page prepared), so it keeps reading
 * with the screen off or while another app is open, and it shows the media notification
 * (also on the lock screen) with previous sentence, play/pause and next sentence.
 * It reports its progress to the page, which moves the highlight.
 *
 * Everything here runs on the main thread; speech-engine reports are posted to it.
 */
public class ReaderService extends Service {
    static final String ACTION_TOGGLE = "reader.TOGGLE";
    static final String ACTION_NEXT = "reader.NEXT";
    static final String ACTION_PREV = "reader.PREV";
    private static final String CHANNEL = "reading";
    private static final int NOTIFY_ID = 7;
    private static final int AHEAD = 3; // parts handed to the speech engine in advance
    private static final long WAKE_MS = 4L * 60 * 60 * 1000;

    interface Listener { void onEvent(String name, String json); }

    private static final class Part { String lang; String voice; String text; int s; }

    final class LocalBinder extends Binder { ReaderService service() { return ReaderService.this; } }

    private final IBinder binder = new LocalBinder();
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Map<String, Voice> voices = new HashMap<String, Voice>();
    private TextToSpeech tts;
    private volatile boolean ready;
    private boolean initDone = false;   // the speech engine has answered (ready or not)
    private int pendingIdx = -1;        // a start asked for before the engine was ready
    private int pendingOff = 0;
    private Listener listener;
    private MediaSession session;
    private PowerManager.WakeLock wake;
    private Bitmap art;

    private List<Part> queue = new ArrayList<Part>();
    private int q = 0;          // which message, as the page numbers them
    private int gen = 0;        // goes up on every restart, so late reports of the old run are ignored
    private int cur = -1;       // the part being spoken
    private int word = 0;       // where in that part the last reported word starts
    private int enqueuedTo = -1;
    private int runStart = 0;   // first part of the current run (no pause before it)
    private String lastVoice = null;
    private float rate = 1f;
    private boolean playing = false;
    private boolean finished = false;
    private boolean foreground = false;
    private String title = "";

    // ---- life cycle ----------------------------------------------------------------

    @Override
    public void onCreate() {
        super.onCreate();
        art = BitmapFactory.decodeResource(getResources(), R.drawable.icon_maskable);
        NotificationChannel ch = new NotificationChannel(CHANNEL, getString(R.string.channel), NotificationManager.IMPORTANCE_LOW);
        ch.setShowBadge(false);
        getSystemService(NotificationManager.class).createNotificationChannel(ch);
        wake = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "reader:speaking");
        wake.setReferenceCounted(false);
        session = new MediaSession(this, "reader");
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { resume(); }
            @Override public void onPause() { pause(); }
            @Override public void onStop() { pause(); }
            @Override public void onSkipToNext() { next(); }
            @Override public void onSkipToPrevious() { prev(); }
        });
        updateSession();
        tts = new TextToSpeech(this, new TextToSpeech.OnInitListener() {
            @Override public void onInit(final int status) {
                main.post(new Runnable() {
                    @Override public void run() {
                        ready = status == TextToSpeech.SUCCESS;
                        initDone = true;
                        if (ready) {
                            tts.setOnUtteranceProgressListener(progress);
                            loadVoices();
                        }
                        emit("voices", "null");
                        if (pendingIdx >= 0) {
                            int i = pendingIdx;
                            pendingIdx = -1;
                            if (ready) startAt(i, pendingOff);
                            else emit("state", state()); // no speech engine: tell the page it isn't playing
                        }
                    }
                });
            }
        });
    }

    @Override
    public IBinder onBind(Intent intent) { return binder; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String a = intent == null ? null : intent.getAction();
        if (ACTION_TOGGLE.equals(a)) toggle();
        else if (ACTION_NEXT.equals(a)) next();
        else if (ACTION_PREV.equals(a)) prev();
        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        gen++;
        if (tts != null) { tts.stop(); tts.shutdown(); }
        session.release();
        wake.release();
        super.onDestroy();
    }

    // ---- what the page asks for (through Bridge) ---------------------------------------

    void setListener(Listener l) { listener = l; }

    boolean isReady() { return ready; }

    /** Installed voices as JSON: [{name, lang, local, quality}]. Safe to call from any thread. */
    String voicesJson() {
        JSONArray a = new JSONArray();
        synchronized (voices) {
            for (Voice v : voices.values()) {
                Set<String> f = v.getFeatures();
                if (f != null && f.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
                try {
                    a.put(new JSONObject()
                            .put("name", v.getName())
                            .put("lang", v.getLocale().toLanguageTag())
                            .put("local", !v.isNetworkConnectionRequired())
                            .put("quality", v.getQuality()));
                } catch (JSONException e) { /* skip this voice */ }
            }
        }
        return a.toString();
    }

    /** A new list of parts to read (the whole message), starting at part idx, character off. */
    void speak(String json, int id, int idx, int off, float r) {
        List<Part> list = new ArrayList<Part>();
        try {
            JSONArray a = new JSONArray(json);
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                Part p = new Part();
                p.lang = o.optString("lang", "he");
                p.voice = o.optString("voice", "");
                p.text = o.optString("text", "");
                p.s = o.optInt("s", 0);
                list.add(p);
            }
        } catch (JSONException e) { return; }
        queue = list;
        q = id;
        rate = r;
        startAt(idx, off);
    }

    void pause() {
        if (!playing) return;
        gen++;
        tts.stop();
        setPlaying(false);
    }

    void resume() {
        if (playing || queue.isEmpty()) return;
        if (finished || cur < 0) startAt(0, 0);
        else startAt(cur, word);
    }

    void toggle() { if (playing) pause(); else resume(); }

    void next() {
        if (cur < 0 || queue.isEmpty()) return;
        int s = queue.get(cur).s;
        for (int k = cur + 1; k < queue.size(); k++) {
            if (queue.get(k).s != s) { startAt(k, 0); return; }
        }
    }

    /** Back to the start of this sentence, or to the previous one if already at its start. */
    void prev() {
        if (cur < 0 || queue.isEmpty()) return;
        int first = sentenceStart(cur);
        if (first == cur && word <= 2 && first > 0) first = sentenceStart(first - 1);
        startAt(first, 0);
    }

    void setRate(float r) {
        rate = r;
        if (playing) startAt(cur, word);
    }

    void setTitle(String t) {
        title = t == null ? "" : t;
        session.setMetadata(new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, title.isEmpty() ? getString(R.string.app_name) : title)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, getString(R.string.app_name))
                .putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, art)
                .build());
        updateNotification();
    }

    /** Stop and forget the message (leaving it, or opening another). Removes the notification. */
    void stopAll() {
        gen++;
        if (tts != null) tts.stop();
        boolean was = playing;
        playing = false;
        finished = false;
        cur = -1;
        queue = new ArrayList<Part>();
        wake.release();
        session.setActive(false);
        updateSession();
        if (foreground) {
            stopForeground(STOP_FOREGROUND_REMOVE);
            foreground = false;
        }
        stopSelf();
        if (was) emit("state", state());
    }

    /** Tell the page where the reading is (when it comes back on screen). */
    void resync() { if (cur >= 0) emit("sync", state()); }

    // ---- speaking ----------------------------------------------------------------

    private void startAt(int idx, int off) {
        if (queue.isEmpty()) return;
        if (!ready) {
            if (initDone) emit("state", state()); // no speech engine on the device
            else { pendingIdx = idx; pendingOff = off; }
            return;
        }
        idx = Math.max(0, Math.min(idx, queue.size() - 1));
        gen++;
        tts.stop();
        cur = idx;
        word = off;
        enqueuedTo = idx - 1;
        runStart = idx;
        finished = false;
        setPlaying(true);
        speakPart(idx, off);
        fill();
    }

    private void fill() {
        int last = Math.min(queue.size() - 1, cur + AHEAD);
        while (enqueuedTo < last) speakPart(enqueuedTo + 1, 0);
    }

    private void speakPart(int k, int off) {
        Part p = queue.get(k);
        if (off < 0 || off >= p.text.length()) off = 0;
        Voice v = p.voice.isEmpty() ? null : voices.get(p.voice);
        String key = v != null ? "v:" + v.getName() : "l:" + p.lang;
        if (!key.equals(lastVoice)) {
            if (v != null) tts.setVoice(v);
            else tts.setLanguage(Locale.forLanguageTag("he".equals(p.lang) ? "he-IL" : "en-US"));
            lastVoice = key;
        }
        tts.setSpeechRate(rate);
        // A short breath before the other language's voice starts (same as js/speech/player.js).
        if (k > runStart && !queue.get(k - 1).lang.equals(p.lang)) {
            tts.playSilentUtterance(Math.max(80, Math.round(220 / rate)), TextToSpeech.QUEUE_ADD, "gap");
        }
        tts.speak(p.text.substring(off), TextToSpeech.QUEUE_ADD, null, gen + "/" + k + "/" + off);
        enqueuedTo = k;
    }

    private int sentenceStart(int k) {
        int s = queue.get(k).s;
        while (k > 0 && queue.get(k - 1).s == s) k--;
        return k;
    }

    private final UtteranceProgressListener progress = new UtteranceProgressListener() {
        @Override public void onStart(final String id) {
            main.post(new Runnable() { @Override public void run() { started(id); } });
        }
        @Override public void onDone(final String id) {
            main.post(new Runnable() { @Override public void run() { done(id); } });
        }
        @Override public void onError(final String id) {
            main.post(new Runnable() { @Override public void run() { done(id); } });
        }
        @Override public void onError(String id, int code) { onError(id); }
        @Override public void onRangeStart(final String id, final int start, int end, int frame) {
            main.post(new Runnable() { @Override public void run() { range(id, start); } });
        }
    };

    /** utterance id "gen/part/offset" → numbers, or null if it belongs to an old run. */
    private int[] mine(String id) {
        if (id == null) return null;
        String[] a = id.split("/");
        if (a.length != 3) return null;
        try {
            int[] n = { Integer.parseInt(a[0]), Integer.parseInt(a[1]), Integer.parseInt(a[2]) };
            return n[0] == gen ? n : null;
        } catch (NumberFormatException e) { return null; }
    }

    private void started(String id) {
        int[] n = mine(id);
        if (n == null) return;
        cur = n[1];
        word = n[2];
        fill();
        emit("start", json("idx", cur, "offset", word));
    }

    private void range(String id, int start) {
        int[] n = mine(id);
        if (n == null) return;
        cur = n[1];
        word = n[2] + start;
        emit("word", json("idx", cur, "char", word));
    }

    private void done(String id) {
        int[] n = mine(id);
        if (n == null || n[1] < queue.size() - 1) return;
        finished = true;
        setPlaying(false);
        emit("end", json("idx", cur, "char", word));
    }

    // ---- playing state, notification, media session ---------------------------------------

    private void setPlaying(boolean on) {
        playing = on;
        if (on) {
            wake.acquire(WAKE_MS);
            session.setActive(true);
            goForeground();
        } else {
            wake.release();
        }
        updateSession();
        updateNotification();
        emit("state", state());
    }

    private void goForeground() {
        if (foreground) return;
        try {
            // Started (not only connected to the page), so Android keeps it running.
            startForegroundService(new Intent(this, ReaderService.class));
        } catch (RuntimeException e) { /* not allowed from the background; startForeground below may still work */ }
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(NOTIFY_ID, notification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            else startForeground(NOTIFY_ID, notification());
            foreground = true;
        } catch (RuntimeException e) { /* reading still works while the app is open */ }
    }

    private void updateSession() {
        session.setPlaybackState(new PlaybackState.Builder()
                .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE
                        | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS | PlaybackState.ACTION_STOP)
                .setState(playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED,
                        PlaybackState.PLAYBACK_POSITION_UNKNOWN, playing ? 1f : 0f)
                .build());
    }

    private void updateNotification() {
        if (foreground) getSystemService(NotificationManager.class).notify(NOTIFY_ID, notification());
    }

    private Notification notification() {
        Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent openPi = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new Notification.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.ic_notify)
                .setLargeIcon(art)
                .setContentTitle(title.isEmpty() ? getString(R.string.app_name) : title)
                .setContentText(getString(R.string.app_name))
                .setContentIntent(openPi)
                .setOngoing(playing)
                .setShowWhen(false)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .addAction(action(android.R.drawable.ic_media_previous, R.string.prev, ACTION_PREV, 1))
                .addAction(playing
                        ? action(android.R.drawable.ic_media_pause, R.string.pause, ACTION_TOGGLE, 2)
                        : action(android.R.drawable.ic_media_play, R.string.play, ACTION_TOGGLE, 2))
                .addAction(action(android.R.drawable.ic_media_next, R.string.next, ACTION_NEXT, 3))
                .setStyle(new Notification.MediaStyle()
                        .setMediaSession(session.getSessionToken())
                        .setShowActionsInCompactView(0, 1, 2))
                .build();
    }

    private Notification.Action action(int icon, int label, String act, int req) {
        Intent i = new Intent(this, ReaderService.class).setAction(act);
        PendingIntent pi = PendingIntent.getService(this, req, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new Notification.Action.Builder(Icon.createWithResource(this, icon), getString(label), pi).build();
    }

    // ---- helpers ----------------------------------------------------------------

    private void loadVoices() {
        Set<Voice> set = null;
        try { set = tts.getVoices(); } catch (RuntimeException e) { /* engine without voice list */ }
        synchronized (voices) {
            voices.clear();
            if (set != null) for (Voice v : set) voices.put(v.getName(), v);
        }
    }

    private String state() {
        try {
            return new JSONObject().put("q", q).put("idx", cur).put("char", word).put("playing", playing).toString();
        } catch (JSONException e) { return "{}"; }
    }

    private String json(String k1, int v1, String k2, int v2) {
        try {
            return new JSONObject().put("q", q).put(k1, v1).put(k2, v2).toString();
        } catch (JSONException e) { return "{}"; }
    }

    private void emit(String name, String json) {
        if (listener != null) listener.onEvent(name, json);
    }
}
