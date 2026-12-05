package my.hale.scrlaj;

import android.content.Context;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.Charset;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Over-the-air screen updates: the app checks Hale's GitHub Pages copy of the page and keeps the newest one it can run. */
final class WebUpdate {
    /** Native features this APK offers. A page that needs more than this is never used. */
    static final int NATIVE = 1;
    private static final String URL_PAGE = "https://halezaee.github.io/scrlaj/index.html";
    private static final Pattern BUILD = Pattern.compile("<meta name=\"sj-build\" content=\"(\\d+)\"");
    private static final Pattern NEED = Pattern.compile("<meta name=\"sj-native\" content=\"(\\d+)\"");
    private static final Charset UTF8 = Charset.forName("UTF-8");

    private WebUpdate() { }

    private static File file(Context c) { return new File(new File(c.getFilesDir(), "web"), "index.html"); }

    static long build(byte[] page) {
        String head = new String(page, 0, Math.min(page.length, 4096), UTF8);
        Matcher m = BUILD.matcher(head); return m.find() ? Long.parseLong(m.group(1)) : 0;
    }

    static int needs(byte[] page) {
        String head = new String(page, 0, Math.min(page.length, 4096), UTF8);
        Matcher m = NEED.matcher(head); return m.find() ? Integer.parseInt(m.group(1)) : 999;
    }

    private static boolean usable(byte[] p) {
        return p != null && p.length > 50000 && needs(p) <= NATIVE && build(p) > 0
            && new String(p, p.length - Math.min(p.length, 200), Math.min(p.length, 200), UTF8).contains("</html>");
    }

    static byte[] read(InputStream in) throws Exception {
        ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[65536]; int n;
        try { while ((n = in.read(b)) > 0) o.write(b, 0, n); } finally { in.close(); }
        return o.toByteArray();
    }

    /** The downloaded page, when it is newer than the one inside the APK and this APK can run it. */
    static byte[] newer(Context c) {
        try {
            File f = file(c); if (!f.exists()) return null;
            byte[] p = read(new FileInputStream(f));
            byte[] bundled = read(c.getAssets().open("index.html"));
            if (usable(p) && build(p) > build(bundled)) return p;
        } catch (Throwable t) { L.e("web update read", t); }
        return null;
    }

    static long current(Context c) {
        byte[] p = newer(c); if (p != null) return build(p);
        try { return build(read(c.getAssets().open("index.html"))); } catch (Throwable t) { return 0; }
    }

    /** Downloads the newest page in the background; it is used from the next launch. Returns true when a newer one was saved. */
    static boolean check(Context c) {
        HttpURLConnection h = null;
        try {
            h = (HttpURLConnection) new URL(URL_PAGE + "?t=" + System.currentTimeMillis()).openConnection();
            h.setConnectTimeout(8000); h.setReadTimeout(20000); h.setUseCaches(false);
            h.setRequestProperty("Cache-Control", "no-cache");
            if (h.getResponseCode() != 200) return false;
            byte[] p = read(h.getInputStream());
            if (!usable(p) || build(p) <= current(c)) return false;
            File f = file(c); f.getParentFile().mkdirs();
            File tmp = new File(f.getParentFile(), "index.tmp");
            FileOutputStream o = new FileOutputStream(tmp); try { o.write(p); o.getFD().sync(); } finally { o.close(); }
            if (!tmp.renameTo(f)) { f.delete(); if (!tmp.renameTo(f)) return false; }
            L.i("web update saved build " + build(p));
            return true;
        } catch (Throwable t) {
            L.i("web update skipped: " + t);
            return false;
        } finally { if (h != null) h.disconnect(); }
    }
}
