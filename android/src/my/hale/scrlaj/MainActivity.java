package my.hale.scrlaj;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.Window;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/** SCRLAJ by Hale Irwin: hosts the web app (assets/index.html) and gives it the gallery, saving and native video export. */
public class MainActivity extends Activity {
    /** Page, gallery pictures and videos all share one https origin, so canvases are never tainted. */
    static final String ORIGIN = "https://appassets.androidplatform.net/";
    private static final String START = ORIGIN + "index.html";
    private static final String SJ = ORIGIN + "sj/";
    private static final int REQ_ACCESS = 41, REQ_FILES = 42, REQ_NOTIFY = 43;
    private volatile boolean inFront;

    private WebView web;
    private Gallery gallery;
    private Saver saver;
    private VideoRenderer renderer;
    private ValueCallback<Uri[]> fileCallback;
    private final List<String> picked = new ArrayList<>();
    private final ExecutorService io = Executors.newFixedThreadPool(2);
    private final ExecutorService px = Executors.newSingleThreadExecutor();
    private VideoRenderer proxer;
    private final AtomicBoolean proxying = new AtomicBoolean(false);
    private final AtomicBoolean rendering = new AtomicBoolean(false);
    private final ByteArrayOutputStream putBase = new ByteArrayOutputStream(), putOver = new ByteArrayOutputStream();

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        try {
            Window w = getWindow();
            // Light look (8.8): light bars with dark icons
            w.setStatusBarColor(0xFFF3F3F3);
            w.setNavigationBarColor(0xFFF3F3F3);
            int f = w.getDecorView().getSystemUiVisibility() | 0x2000 | (android.os.Build.VERSION.SDK_INT >= 26 ? 0x10 : 0);
            w.getDecorView().setSystemUiVisibility(f);
        } catch (Throwable ignored) { }
        gallery = new Gallery(this);
        saver = new Saver(this);
        renderer = new VideoRenderer(this, saver);
        io.execute(() -> Gallery.clearCache(this));
        io.execute(() -> { if (WebUpdate.check(this)) js("window.onWebUpdate&&onWebUpdate()"); });
        web = new WebView(this);
        web.setBackgroundColor(0xFFF3F3F3);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE); // everything is local; keep no web cache on the phone
        try { web.clearCache(true); } catch (Throwable ignored) { }
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setBuiltInZoomControls(false);
        s.setSupportZoom(false);
        setFileUrlAccess(s);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.addJavascriptInterface(new Bridge(), "SCRLAJ");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                String u = r.getUrl().toString();
                if (!u.startsWith(ORIGIN)) return null;
                int q = u.indexOf('?'); if (q < 0) q = u.indexOf('#');
                String path = (q >= 0 ? u.substring(0, q) : u).substring(ORIGIN.length());
                if (path.startsWith("sj/v/") || path.startsWith("sj/c/") || path.startsWith("sj/x/")) {
                    String range = null;
                    Map<String, String> rh = r.getRequestHeaders();
                    if (rh != null) for (Map.Entry<String, String> e : rh.entrySet()) if ("range".equalsIgnoreCase(e.getKey())) range = e.getValue();
                    return gallery.serveVideo(path.substring(3), range);
                }
                if (path.startsWith("sj/")) return gallery.serve(path.substring(3));
                return asset(path.isEmpty() ? "index.html" : path);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return !r.getUrl().toString().startsWith(ORIGIN);
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage m) {
                if (m.messageLevel() == ConsoleMessage.MessageLevel.ERROR || m.messageLevel() == ConsoleMessage.MessageLevel.WARNING)
                    L.i("js " + m.messageLevel() + ": " + m.message() + " @" + m.lineNumber());
                return true;
            }

            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = cb;
                try {
                    Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType("*/*");
                    i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"image/*", "video/*"});
                    i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                    startActivityForResult(Intent.createChooser(i, "Choose photos and videos"), REQ_FILES);
                    return true;
                } catch (Throwable t) {
                    L.e("file chooser", t);
                    fileCallback = null;
                    return false;
                }
            }
        });
        setContentView(web);
        web.loadUrl(START);
    }

    private WebResourceResponse asset(String path) {
        try {
            String mime = path.endsWith(".html") ? "text/html" : path.endsWith(".js") ? "application/javascript" : path.endsWith(".css") ? "text/css"
                : path.endsWith(".png") ? "image/png" : path.endsWith(".json") || path.endsWith(".webmanifest") ? "application/json"
                : path.endsWith(".woff2") ? "font/woff2" : "application/octet-stream";
            java.util.HashMap<String, String> h = new java.util.HashMap<>();
            h.put("Cache-Control", "no-cache");
            java.io.InputStream in = null;
            if ("index.html".equals(path)) { byte[] p = WebUpdate.newer(this); if (p != null) in = new java.io.ByteArrayInputStream(p); }
            if (in == null) in = getAssets().open(path);
            return new WebResourceResponse(mime, mime.startsWith("text") || mime.endsWith("javascript") ? "utf-8" : null, 200, "OK", h, in);
        } catch (Throwable t) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new java.util.HashMap<String, String>(), new java.io.ByteArrayInputStream(new byte[0]));
        }
    }

    @SuppressWarnings("deprecation")
    private static void setFileUrlAccess(WebSettings s) {
        // legacy file:// access (page now loads from the https ORIGIN)
        s.setAllowFileAccessFromFileURLs(true);
        s.setAllowUniversalAccessFromFileURLs(true);
    }

    private void js(final String code) {
        runOnUiThread(() -> { try { if (web != null) web.evaluateJavascript(code, null); } catch (Throwable t) { L.e("js", t); } });
    }

    // ---------- permissions ----------
    private boolean granted(String p) { return checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED; }

    private boolean hasAccessNow() {
        if (Build.VERSION.SDK_INT >= 34)
            return granted(Manifest.permission.READ_MEDIA_IMAGES) || granted(Manifest.permission.READ_MEDIA_VIDEO) || granted("android.permission.READ_MEDIA_VISUAL_USER_SELECTED");
        if (Build.VERSION.SDK_INT >= 33) return granted(Manifest.permission.READ_MEDIA_IMAGES) || granted(Manifest.permission.READ_MEDIA_VIDEO);
        if (Build.VERSION.SDK_INT <= 28) return granted(Manifest.permission.READ_EXTERNAL_STORAGE) && granted(Manifest.permission.WRITE_EXTERNAL_STORAGE);
        return granted(Manifest.permission.READ_EXTERNAL_STORAGE);
    }

    private void askAccessNow() {
        String[] p;
        if (Build.VERSION.SDK_INT >= 34) p = new String[]{Manifest.permission.READ_MEDIA_IMAGES, Manifest.permission.READ_MEDIA_VIDEO, "android.permission.READ_MEDIA_VISUAL_USER_SELECTED"};
        else if (Build.VERSION.SDK_INT >= 33) p = new String[]{Manifest.permission.READ_MEDIA_IMAGES, Manifest.permission.READ_MEDIA_VIDEO};
        else if (Build.VERSION.SDK_INT <= 28) p = new String[]{Manifest.permission.READ_EXTERNAL_STORAGE, Manifest.permission.WRITE_EXTERNAL_STORAGE};
        else p = new String[]{Manifest.permission.READ_EXTERNAL_STORAGE};
        requestPermissions(p, REQ_ACCESS);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        super.onRequestPermissionsResult(code, perms, res);
        if (code == REQ_ACCESS) js("window.sjAccess&&window.sjAccess(" + hasAccessNow() + ")");
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code != REQ_FILES) return;
        Uri[] out = null;
        synchronized (picked) {
            picked.clear();
            if (result == RESULT_OK && data != null) {
                List<Uri> list = new ArrayList<>();
                ClipData cd = data.getClipData();
                if (cd != null) for (int i = 0; i < cd.getItemCount(); i++) list.add(cd.getItemAt(i).getUri());
                else if (data.getData() != null) list.add(data.getData());
                for (Uri u : list) {
                    try { getContentResolver().takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION); } catch (Throwable ignored) { }
                    picked.add(u.toString());
                }
                out = list.toArray(new Uri[0]);
            }
        }
        if (fileCallback != null) { fileCallback.onReceiveValue(out); fileCallback = null; }
    }

    // ---------- "video saved" notification (only when SCRLAJ is not on screen) ----------
    private static final String CH = "sj_saved";
    private static final int NOTE_ID = 7;

    private void askNotifyOnce() {
        if (Build.VERSION.SDK_INT < 33 || granted("android.permission.POST_NOTIFICATIONS")) return;
        android.content.SharedPreferences sp = getSharedPreferences("sj", MODE_PRIVATE);
        if (sp.getBoolean("askedNotify", false)) return;
        sp.edit().putBoolean("askedNotify", true).apply();
        runOnUiThread(() -> { try { requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, REQ_NOTIFY); } catch (Throwable t) { L.e("ask notify", t); } });
    }

    @SuppressWarnings("deprecation")
    private void notifyDone(boolean ok) {
        if (inFront) return;
        try {
            if (Build.VERSION.SDK_INT >= 33 && !granted("android.permission.POST_NOTIFICATIONS")) return;
            android.app.NotificationManager nm = (android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm == null) return;
            if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CH) == null)
                nm.createNotificationChannel(new android.app.NotificationChannel(CH, "Saved videos", android.app.NotificationManager.IMPORTANCE_HIGH));
            Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            android.app.PendingIntent pi = android.app.PendingIntent.getActivity(this, 0, open,
                    android.app.PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? android.app.PendingIntent.FLAG_IMMUTABLE : 0));
            int icon = getResources().getIdentifier("ic_launcher_monochrome", "drawable", getPackageName());
            if (icon == 0) icon = getApplicationInfo().icon;
            android.app.Notification.Builder nb = Build.VERSION.SDK_INT >= 26 ? new android.app.Notification.Builder(this, CH) : new android.app.Notification.Builder(this);
            nb.setSmallIcon(icon)
              .setContentTitle(ok ? "Your video is ready" : "Video not saved")
              .setContentText(ok ? "Saved to your Gallery." : "Something went wrong. Open SCRLAJ to try again.")
              .setColor(0xFFFFB020)
              .setAutoCancel(true)
              .setContentIntent(pi);
            if (Build.VERSION.SDK_INT < 26) nb.setPriority(android.app.Notification.PRIORITY_HIGH).setDefaults(android.app.Notification.DEFAULT_ALL);
            nm.notify(NOTE_ID, nb.build());
        } catch (Throwable t) { L.e("notify", t); }
    }

    private void clearDoneNote() {
        try { android.app.NotificationManager nm = (android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE); if (nm != null) nm.cancel(NOTE_ID); } catch (Throwable ignored) { }
    }

    // ---------- lifecycle ----------
    @Override
    protected void onPause() { super.onPause(); inFront = false; js("window.sjPause&&window.sjPause()"); }

    @Override
    protected void onResume() { super.onResume(); inFront = true; clearDoneNote(); js("window.sjResume&&window.sjResume()"); }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web == null) { super.onBackPressed(); return; }
        web.evaluateJavascript("(window.sjBack&&window.sjBack())?'y':'n'", v -> {
            if (v == null || !v.contains("y")) finish();
        });
    }

    @Override
    protected void onDestroy() {
        if (isFinishing()) { final android.content.Context app = getApplicationContext(); new Thread(() -> Gallery.clearCache(app)).start(); }
        io.shutdownNow();
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }

    // ---------- the bridge (window.SCRLAJ) ----------
    final class Bridge {
        @JavascriptInterface public String version() { return "7.0"; }
        @JavascriptInterface public boolean hasAccess() { return hasAccessNow(); }
        @JavascriptInterface public void askAccess() { runOnUiThread(MainActivity.this::askAccessNow); }
        @JavascriptInterface public String media() { try { return gallery.mediaJson(); } catch (Throwable t) { L.e("media", t); return "{\"items\":[],\"albums\":[]}"; } }

        @JavascriptInterface public void cacheVideo(final String id) {
            io.execute(() -> {
                String u = null;
                try { u = gallery.cacheVideo(Long.parseLong(id)); } catch (Throwable t) { L.e("cacheVideo", t); }
                js("window.sjCached&&window.sjCached(" + JSONObject.quote(id) + "," + (u == null ? "null" : JSONObject.quote(u)) + ")");
            });
        }

        /** Makes a small silent preview copy of a gallery video (8.9); answers sjProxy(id, url|null). */
        @JavascriptInterface public void proxyVideo(final String id) {
            px.execute(() -> {
                String u = null;
                try {
                    long n = Long.parseLong(id);
                    java.io.File dir = new java.io.File(getCacheDir(), "px"); //noinspection ResultOfMethodCallIgnored
                    dir.mkdirs();
                    java.io.File f = new java.io.File(dir, n + ".mp4");
                    if (f.length() == 0) {
                        while (rendering.get()) Thread.sleep(400); // saving needs the decoders
                        proxying.set(true);
                        try {
                            int[] wh = gallery.proxySize(n, 640);
                            if (proxer == null) proxer = new VideoRenderer(MainActivity.this, saver);
                            if (wh == null || !proxer.proxy(Gallery.videoUri(n).toString(), wh[0], wh[1], f)) { //noinspection ResultOfMethodCallIgnored
                                f.delete(); }
                        } finally { proxying.set(false); }
                    }
                    if (f.length() > 0) u = ORIGIN + "sj/x/" + n;
                } catch (Throwable t) { L.e("proxyVideo", t); }
                js("window.sjProxy&&window.sjProxy(" + JSONObject.quote(id) + "," + (u == null ? "null" : JSONObject.quote(u)) + ")");
            });
        }

        @JavascriptInterface public String pickedUris() { synchronized (picked) { return new JSONArray(picked).toString(); } }

        @JavascriptInterface public int saveBegin(String name, String mime) { return saver.begin(name, mime); }
        @JavascriptInterface public boolean saveChunk(int id, String b64) { return saver.chunk(id, b64); }
        @JavascriptInterface public boolean saveEnd(int id, boolean ok) { return saver.end(id, ok); }

        @JavascriptInterface public boolean renderPut(String slot, String b64, boolean first) {
            if (rendering.get()) return false;
            ByteArrayOutputStream o = "over".equals(slot) ? putOver : putBase;
            synchronized (o) {
                try {
                    if (first) o.reset();
                    byte[] d = android.util.Base64.decode(b64, android.util.Base64.DEFAULT);
                    o.write(d, 0, d.length);
                    return true;
                } catch (Throwable t) { L.e("renderPut", t); return false; }
            }
        }

        @JavascriptInterface public boolean renderVideo(final String json) {
            if (!rendering.compareAndSet(false, true)) return false;
            final byte[] base, over;
            synchronized (putBase) { base = putBase.toByteArray(); putBase.reset(); }
            boolean hasOver = false;
            try { hasOver = new JSONObject(json).optBoolean("over", false); } catch (Throwable ignored) { }
            synchronized (putOver) { over = hasOver ? putOver.toByteArray() : null; putOver.reset(); }
            askNotifyOnce();
            Thread t = new Thread(() -> {
                try {
                    // a preview copy in progress holds a decoder and the encoder; let it finish first (8.9)
                    long until = System.currentTimeMillis() + 60000;
                    while (proxying.get() && System.currentTimeMillis() < until) try { Thread.sleep(200); } catch (InterruptedException ie) { break; }
                    try { Thread.sleep(300); } catch (InterruptedException ignored) { } // WebView players release their decoders
                    renderer.run(json, base, over, new VideoRenderer.Listener() {
                        long last = 0;
                        @Override public void progress(float f) {
                            long now = System.currentTimeMillis();
                            if (now - last < 150) return; last = now;
                            js("window.sjRenderProgress&&window.sjRenderProgress(" + f + ")");
                        }
                        @Override public void done(boolean ok, String msg) {
                            rendering.set(false);
                            notifyDone(ok);
                            js("window.sjRenderDone&&window.sjRenderDone(" + ok + "," + JSONObject.quote(msg == null ? "" : msg) + ")");
                        }
                    });
                } catch (Throwable e) {
                    L.e("render thread", e);
                    rendering.set(false);
                    notifyDone(false);
                    js("window.sjRenderDone&&window.sjRenderDone(false," + JSONObject.quote(String.valueOf(e.getMessage())) + ")");
                }
            }, "sj-render");
            t.start();
            return true;
        }

        @JavascriptInterface public void tap() {
            runOnUiThread(() -> { try { web.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY); } catch (Throwable ignored) { } });
        }
        @JavascriptInterface public boolean canNotify() { return true; }
        @JavascriptInterface public void share(String text) {
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Intent.ACTION_SEND); i.setType("text/plain"); i.putExtra(Intent.EXTRA_TEXT, text);
                    startActivity(Intent.createChooser(i, "Share SCRLAJ"));
                } catch (Throwable t) { L.i("share " + t); }
            });
        }
        @JavascriptInterface public void log(String m) { L.i("web: " + m); }
        @JavascriptInterface public String getLog() { return L.dump(); }
    }
}
