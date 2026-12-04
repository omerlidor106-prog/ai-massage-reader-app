package io.github.omerlidor106.reader;

import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;

/**
 * What the web page can ask of the installed app. In the page it is window.AndroidReader
 * (see js/android/bridge.js). Reports go back through window.__androidReader.emit(...).
 */
public final class Bridge {
    /**
     * The installed app's version. Raise it (and NEED_VERSION in js/android/bridge.js) when
     * the page starts needing something new from this side: the page then asks the person
     * to install the new file. The build script uses it as the Android version number.
     */
    static final int VERSION = 1;

    private final MainActivity app;
    private final Handler main = new Handler(Looper.getMainLooper());

    Bridge(MainActivity app) { this.app = app; }

    private interface Job { void run(ReaderService s); }

    private void onService(final Job job) {
        main.post(new Runnable() {
            @Override public void run() {
                ReaderService s = app.service();
                if (s != null) job.run(s);
            }
        });
    }

    @JavascriptInterface public int version() { return VERSION; }

    @JavascriptInterface public boolean ready() {
        ReaderService s = app.service();
        return s != null && s.isReady();
    }

    @JavascriptInterface public String voices() {
        ReaderService s = app.service();
        return s == null ? "[]" : s.voicesJson();
    }

    @JavascriptInterface public void speak(final String json, final int q, final int idx, final int off, final float rate) {
        onService(new Job() { @Override public void run(ReaderService s) { s.speak(json, q, idx, off, rate); } });
    }

    @JavascriptInterface public void pause() {
        onService(new Job() { @Override public void run(ReaderService s) { s.pause(); } });
    }

    @JavascriptInterface public void resume() {
        onService(new Job() { @Override public void run(ReaderService s) { s.resume(); } });
    }

    @JavascriptInterface public void stop() {
        onService(new Job() { @Override public void run(ReaderService s) { s.stopAll(); } });
    }

    @JavascriptInterface public void setRate(final float rate) {
        onService(new Job() { @Override public void run(ReaderService s) { s.setRate(rate); } });
    }

    @JavascriptInterface public void setTitle(final String title) {
        onService(new Job() { @Override public void run(ReaderService s) { s.setTitle(title); } });
    }

    @JavascriptInterface public String clipboard() { return app.clipboardJson(); }

    @JavascriptInterface public void keepScreenOn(boolean on) { app.keepScreenOn(on); }

    @JavascriptInterface public void setBars(String color, boolean dark) { app.setBars(color, dark); }
}
