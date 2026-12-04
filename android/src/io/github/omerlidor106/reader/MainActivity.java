package io.github.omerlidor106.reader;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ComponentName;
import android.content.Intent;
import android.content.ServiceConnection;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.IBinder;
import android.view.View;
import android.view.WindowManager;
import android.webkit.ValueCallback;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONException;
import org.json.JSONObject;

/**
 * The app's window: shows the same web app as the site (so look-and-feel updates arrive
 * by themselves, and it works offline from its saved copy), and connects it to
 * ReaderService, which does the speaking with the device's own voices.
 */
public class MainActivity extends Activity {
    static final String HOST = "omerlidor106-prog.github.io";
    static final String PATH = "/ai-message-reader-app/";
    static final String BASE = "https://" + HOST + PATH;

    private WebView web;
    private volatile ReaderService service;

    private final ServiceConnection conn = new ServiceConnection() {
        @Override public void onServiceConnected(ComponentName n, IBinder b) {
            service = ((ReaderService.LocalBinder) b).service();
            service.setListener(new ReaderService.Listener() {
                @Override public void onEvent(String name, String json) { toPage(name, json); }
            });
            toPage("voices", "null");
        }
        @Override public void onServiceDisconnected(ComponentName n) { service = null; }
    };

    ReaderService service() { return service; }

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        web = new WebView(this);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        s.setSupportZoom(false);
        s.setAllowFileAccess(false);
        web.addJavascriptInterface(new Bridge(this), "AndroidReader");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (isOurs(u)) return false;
                // Anything else (like the update download) opens in the browser.
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException e) { /* nothing to open it */ }
                return true;
            }
        });
        bindService(new Intent(this, ReaderService.class), conn, BIND_AUTO_CREATE);
        web.loadUrl(startUrl(getIntent()));
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[] { "android.permission.POST_NOTIFICATIONS" }, 1);
        }
    }

    /** Text shared from another app while this one is already open. */
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String text = sharedText(intent);
        if (text != null) {
            web.evaluateJavascript("window.__receiveShare && window.__receiveShare(" + JSONObject.quote(text) + ")", null);
        }
    }

    /** Back closes an open panel; otherwise the app goes to the background and keeps reading. */
    @Override
    public void onBackPressed() {
        web.evaluateJavascript("(window.__onBack && window.__onBack()) ? 1 : 0", new ValueCallback<String>() {
            @Override public void onReceiveValue(String v) { if (!"1".equals(v)) moveTaskToBack(true); }
        });
    }

    @Override
    protected void onResume() {
        super.onResume();
        ReaderService sv = service;
        if (sv != null) sv.resync();
    }

    @Override
    protected void onDestroy() {
        ReaderService sv = service;
        if (sv != null) { sv.setListener(null); sv.stopAll(); }
        unbindService(conn);
        web.destroy();
        super.onDestroy();
    }

    // ---- used by Bridge ----------------------------------------------------------------

    void toPage(final String name, final String json) {
        runOnUiThread(new Runnable() {
            @Override public void run() {
                web.evaluateJavascript("window.__androidReader && window.__androidReader.emit("
                        + JSONObject.quote(name) + "," + JSONObject.quote(json) + ")", null);
            }
        });
    }

    void keepScreenOn(final boolean on) {
        runOnUiThread(new Runnable() {
            @Override public void run() {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }
        });
    }

    /** Colour the phone's status and navigation bars to match the app's light/dark look. */
    void setBars(final String color, final boolean dark) {
        runOnUiThread(new Runnable() {
            @Override public void run() {
                int c;
                try { c = Color.parseColor(color); } catch (IllegalArgumentException e) { return; }
                getWindow().setStatusBarColor(c);
                getWindow().setNavigationBarColor(c);
                View d = getWindow().getDecorView();
                int light = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                int f = d.getSystemUiVisibility();
                d.setSystemUiVisibility(dark ? (f & ~light) : (f | light));
            }
        });
    }

    /** What the clipboard holds, as JSON {html, text} (the formatted version keeps formulas). */
    String clipboardJson() {
        try {
            ClipboardManager cm = getSystemService(ClipboardManager.class);
            ClipData c = cm == null ? null : cm.getPrimaryClip();
            if (c == null || c.getItemCount() == 0) return "null";
            ClipData.Item it = c.getItemAt(0);
            String html = it.getHtmlText();
            CharSequence text = it.coerceToText(this);
            return new JSONObject()
                    .put("html", html == null ? "" : html)
                    .put("text", text == null ? "" : text.toString())
                    .toString();
        } catch (RuntimeException | JSONException e) {
            return "null";
        }
    }

    // ---- helpers ----------------------------------------------------------------

    private static boolean isOurs(Uri u) {
        String p = u.getPath() == null ? "" : u.getPath();
        return "https".equals(u.getScheme()) && HOST.equals(u.getHost()) && p.startsWith(PATH) && !p.endsWith(".apk");
    }

    private static String sharedText(Intent i) {
        if (i == null || !Intent.ACTION_SEND.equals(i.getAction())) return null;
        CharSequence t = i.getCharSequenceExtra(Intent.EXTRA_TEXT);
        return t == null || t.toString().trim().isEmpty() ? null : t.toString();
    }

    private static String startUrl(Intent i) {
        String text = sharedText(i);
        return text == null ? BASE : BASE + "?text=" + Uri.encode(text);
    }
}
