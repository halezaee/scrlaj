package my.hale.scrlaj;

import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.Context;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.media.ExifInterface;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import android.util.Size;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import android.content.res.AssetFileDescriptor;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Reads the phone gallery (MediaStore) and serves thumbnails / pictures to the WebView under https://appassets.androidplatform.net/sj/ */
final class Gallery {
    private final Context ctx;
    private final ContentResolver cr;

    Gallery(Context c) { ctx = c; cr = c.getContentResolver(); }

    static Uri imageUri(long id) { return ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, id); }
    static Uri videoUri(long id) { return ContentUris.withAppendedId(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, id); }

    /** Size of the small preview copy: the shown (rotated) picture, longest side at most max, even numbers. */
    int[] proxySize(long id, int max) {
        MediaMetadataRetriever r = new MediaMetadataRetriever();
        try {
            r.setDataSource(ctx, videoUri(id));
            int w = Integer.parseInt(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH));
            int h = Integer.parseInt(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT));
            String rot = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION);
            if (rot != null && (rot.equals("90") || rot.equals("270"))) { int t = w; w = h; h = t; }
            if (w <= 0 || h <= 0) return null;
            float s = Math.min(1f, max / (float) Math.max(w, h));
            int ow = Math.max(16, Math.round(w * s / 2f) * 2), oh = Math.max(16, Math.round(h * s / 2f) * 2);
            return new int[]{ ow, oh };
        } catch (Throwable t) { L.e("proxySize " + id, t); return null; }
        finally { try { r.release(); } catch (Throwable ignored) { } }
    }

    private static final class Row { long id; boolean vid; int w, h; String bucket, bname; long dur, when; }

    /** JSON: {"items":[[id,isVideo,w,h,bucket,durMs,uri]...newest first],"albums":[[bucket,name,count]...]} */
    String mediaJson() {
        List<Row> rows = new ArrayList<>();
        query(false, rows);
        query(true, rows);
        Collections.sort(rows, (a, b) -> Long.compare(b.when, a.when));
        LinkedHashMap<String, int[]> counts = new LinkedHashMap<>();
        Map<String, String> names = new HashMap<>();
        StringBuilder sb = new StringBuilder(rows.size() * 64 + 64);
        sb.append("{\"items\":[");
        for (int i = 0; i < rows.size(); i++) {
            Row r = rows.get(i);
            if (i > 0) sb.append(',');
            String uri = (r.vid ? videoUri(r.id) : imageUri(r.id)).toString();
            sb.append('[').append(r.id).append(',').append(r.vid ? 1 : 0).append(',').append(r.w).append(',').append(r.h).append(',')
              .append(q(r.bucket)).append(',').append(r.dur).append(',').append(q(uri)).append(']');
            if (r.bucket != null) {
                int[] c = counts.get(r.bucket); if (c == null) { c = new int[1]; counts.put(r.bucket, c); names.put(r.bucket, r.bname); }
                c[0]++;
            }
        }
        sb.append("],\"albums\":[");
        boolean first = true;
        for (Map.Entry<String, int[]> e : counts.entrySet()) {
            if (!first) sb.append(','); first = false;
            String n = names.get(e.getKey());
            sb.append('[').append(q(e.getKey())).append(',').append(q(n == null ? "Album" : n)).append(',').append(e.getValue()[0]).append(']');
        }
        sb.append("]}");
        L.i("gallery: " + rows.size() + " items, " + counts.size() + " albums");
        return sb.toString();
    }

    private void query(boolean vid, List<Row> out) {
        Uri base = vid ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI : MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
        List<String> cols = new ArrayList<>();
        cols.add(MediaStore.MediaColumns._ID); cols.add(MediaStore.MediaColumns.WIDTH); cols.add(MediaStore.MediaColumns.HEIGHT);
        cols.add("bucket_id"); cols.add("bucket_display_name"); cols.add(MediaStore.MediaColumns.DATE_ADDED); cols.add("datetaken");
        if (vid) cols.add("duration"); else cols.add("orientation");
        if (vid && Build.VERSION.SDK_INT >= 29) cols.add("orientation");
        try (Cursor c = cr.query(base, cols.toArray(new String[0]), null, null, MediaStore.MediaColumns.DATE_ADDED + " DESC")) {
            if (c == null) return;
            int iId = c.getColumnIndex(MediaStore.MediaColumns._ID), iW = c.getColumnIndex(MediaStore.MediaColumns.WIDTH), iH = c.getColumnIndex(MediaStore.MediaColumns.HEIGHT);
            int iB = c.getColumnIndex("bucket_id"), iN = c.getColumnIndex("bucket_display_name"), iA = c.getColumnIndex(MediaStore.MediaColumns.DATE_ADDED);
            int iT = c.getColumnIndex("datetaken"), iD = c.getColumnIndex("duration"), iO = c.getColumnIndex("orientation");
            while (c.moveToNext()) {
                Row r = new Row();
                r.id = c.getLong(iId); r.vid = vid;
                r.w = iW >= 0 ? c.getInt(iW) : 0; r.h = iH >= 0 ? c.getInt(iH) : 0;
                int o = iO >= 0 ? c.getInt(iO) : 0;
                if (o == 90 || o == 270) { int t = r.w; r.w = r.h; r.h = t; }
                if (r.w <= 0 || r.h <= 0) { r.w = 1; r.h = 1; }
                r.bucket = iB >= 0 ? c.getString(iB) : null; r.bname = iN >= 0 ? c.getString(iN) : null;
                r.dur = iD >= 0 ? c.getLong(iD) : 0;
                long taken = iT >= 0 ? c.getLong(iT) : 0, added = iA >= 0 ? c.getLong(iA) * 1000L : 0;
                r.when = taken > 0 ? taken : added;
                out.add(r);
            }
        } catch (Throwable t) { L.e("query " + (vid ? "videos" : "images"), t); }
    }

    private static String q(String s) {
        if (s == null) return "null";
        StringBuilder b = new StringBuilder(s.length() + 2).append('"');
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            if (ch == '"' || ch == '\\') b.append('\\').append(ch);
            else if (ch < 0x20) b.append(String.format("\\u%04x", (int) ch));
            else b.append(ch);
        }
        return b.append('"').toString();
    }

    /** path after "sj/": t/i/ID, t/v/ID, p/ID[/max], f/ID/max */
    WebResourceResponse serve(String path) {
        try {
            String[] p = path.split("/");
            byte[] jpg = null;
            if (p.length >= 3 && p[0].equals("t")) jpg = thumb(p[1].equals("v"), Long.parseLong(p[2]));
            else if (p.length >= 2 && p[0].equals("p")) jpg = poster(Long.parseLong(p[1]), p.length >= 3 ? Integer.parseInt(p[2]) : 720);
            else if (p.length >= 3 && p[0].equals("f")) jpg = picture(Long.parseLong(p[1]), Integer.parseInt(p[2]));
            if (jpg == null) return notFound();
            Map<String, String> h = new HashMap<>();
            h.put("Access-Control-Allow-Origin", "*");
            h.put("Cache-Control", "max-age=3600");
            return new WebResourceResponse("image/jpeg", null, 200, "OK", h, new ByteArrayInputStream(jpg));
        } catch (Throwable t) {
            L.e("serve " + path, t);
            return notFound();
        }
    }

    private static WebResourceResponse notFound() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
    }

    private static byte[] jpeg(Bitmap b, int q) {
        if (b == null) return null;
        ByteArrayOutputStream o = new ByteArrayOutputStream(64 * 1024);
        b.compress(Bitmap.CompressFormat.JPEG, q, o);
        return o.toByteArray();
    }

    @SuppressWarnings("deprecation")
    private byte[] thumb(boolean vid, long id) {
        Bitmap b = null;
        try {
            if (Build.VERSION.SDK_INT >= 29) b = cr.loadThumbnail(vid ? videoUri(id) : imageUri(id), new Size(320, 320), null);
            else if (vid) b = MediaStore.Video.Thumbnails.getThumbnail(cr, id, MediaStore.Video.Thumbnails.MINI_KIND, null);
            else b = MediaStore.Images.Thumbnails.getThumbnail(cr, id, MediaStore.Images.Thumbnails.MINI_KIND, null);
        } catch (Throwable t) { L.e("thumb " + id, t); }
        if (b == null && !vid) return picture(id, 320);
        if (b == null) return poster(id, 320);
        try { return jpeg(b, 82); } finally { b.recycle(); }
    }

    byte[] poster(long id, int max) {
        MediaMetadataRetriever r = new MediaMetadataRetriever();
        try {
            r.setDataSource(ctx, videoUri(id));
            Bitmap b = r.getFrameAtTime(0, MediaMetadataRetriever.OPTION_CLOSEST_SYNC);
            if (b == null) return null;
            Bitmap s = fit(b, max);
            byte[] out = jpeg(s, 88);
            if (s != b) s.recycle();
            b.recycle();
            return out;
        } catch (Throwable t) { L.e("poster " + id, t); return null; }
        finally { try { r.release(); } catch (Throwable ignored) { } }
    }

    static Bitmap fit(Bitmap b, int max) {
        int w = b.getWidth(), h = b.getHeight(), m = Math.max(w, h);
        if (m <= max) return b;
        float s = max / (float) m;
        return Bitmap.createScaledBitmap(b, Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s)), true);
    }

    /** Decodes a gallery picture no bigger than max on its long side, upright (EXIF applied), as JPEG. */
    byte[] picture(long id, int max) {
        max = Math.max(64, Math.min(max, 8000));
        Uri u = imageUri(id);
        try {
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            try (InputStream in = cr.openInputStream(u)) { BitmapFactory.decodeStream(in, null, o); }
            int w = o.outWidth, h = o.outHeight;
            if (w <= 0 || h <= 0) return null;
            int sample = 1;
            while (Math.max(w, h) / (sample * 2) >= max) sample *= 2;
            BitmapFactory.Options o2 = new BitmapFactory.Options();
            o2.inSampleSize = sample;
            Bitmap b;
            try (InputStream in = cr.openInputStream(u)) { b = BitmapFactory.decodeStream(in, null, o2); }
            if (b == null) return null;
            int rot = 0;
            try (InputStream in = cr.openInputStream(u)) {
                int ori = new ExifInterface(in).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
                rot = ori == ExifInterface.ORIENTATION_ROTATE_90 ? 90 : ori == ExifInterface.ORIENTATION_ROTATE_180 ? 180 : ori == ExifInterface.ORIENTATION_ROTATE_270 ? 270 : 0;
            } catch (Throwable ignored) { }
            float s = Math.min(1f, max / (float) Math.max(b.getWidth(), b.getHeight()));
            Bitmap out = b;
            if (rot != 0 || s < 0.999f) {
                Matrix m = new Matrix();
                m.postScale(s, s);
                if (rot != 0) m.postRotate(rot);
                out = Bitmap.createBitmap(b, 0, 0, b.getWidth(), b.getHeight(), m, true);
            }
            byte[] j = jpeg(out, 92);
            if (out != b) out.recycle();
            b.recycle();
            return j;
        } catch (OutOfMemoryError oom) {
            L.e("picture OOM " + id + " max " + max, oom);
            return max > 1200 ? picture(id, max / 2) : null;
        } catch (Throwable t) { L.e("picture " + id, t); return null; }
    }

    /** Copies a gallery video into the app cache so the WebView can play it if streaming the original fails. */
    String cacheVideo(long id) {
        try {
            File dir = new File(ctx.getCacheDir(), "v"); dir.mkdirs();
            File f = new File(dir, id + ".mp4");
            if (f.length() > 0) return MainActivity.ORIGIN + "sj/c/" + id;
            try (InputStream in = cr.openInputStream(videoUri(id)); OutputStream o = new FileOutputStream(f)) {
                if (in == null) return null;
                FastStart.copy(in, o);
            }
            return MainActivity.ORIGIN + "sj/c/" + id;
        } catch (Throwable t) { L.e("cacheVideo " + id, t); return null; }
    }

    /** Streams a video to the WebView with HTTP Range support. key: v/ID (gallery) or c/ID (cache copy). */
    WebResourceResponse serveVideo(String key, String range) {
        try {
            String[] p = key.split("/");
            long id = Long.parseLong(p[1]);
            FileInputStream fin; long start0, total;
            if (p[0].equals("c") || p[0].equals("x")) {
                File f = new File(new File(ctx.getCacheDir(), p[0].equals("x") ? "px" : "v"), id + ".mp4");
                fin = new FileInputStream(f); start0 = 0; total = f.length();
            } else {
                AssetFileDescriptor afd = cr.openAssetFileDescriptor(videoUri(id), "r");
                if (afd == null) return notFound();
                fin = afd.createInputStream(); start0 = 0;
                total = afd.getLength();
                if (total < 0) total = fin.getChannel().size();
            }
            long from = 0, to = total - 1; boolean partial = false;
            if (range != null && range.startsWith("bytes=")) {
                String r = range.substring(6).split(",")[0].trim(); int d = r.indexOf('-');
                String a = r.substring(0, d).trim(), b = r.substring(d + 1).trim();
                if (a.isEmpty()) { long n = Long.parseLong(b); from = Math.max(0, total - n); }
                else { from = Long.parseLong(a); if (!b.isEmpty()) to = Math.min(total - 1, Long.parseLong(b)); }
                partial = true;
            }
            if (from > to || from >= total) { fin.close(); Map<String, String> h = new HashMap<>(); h.put("Content-Range", "bytes */" + total); return new WebResourceResponse("video/mp4", null, 416, "Range Not Satisfiable", h, new ByteArrayInputStream(new byte[0])); }
            long skip = from; while (skip > 0) { long k = fin.skip(skip); if (k <= 0) break; skip -= k; }
            final long len = to - from + 1;
            InputStream body = new FilterInputStream(fin) {
                long left = len;
                @Override public int read() throws IOException { if (left <= 0) return -1; int c = super.read(); if (c >= 0) left--; return c; }
                @Override public int read(byte[] buf, int off, int n) throws IOException { if (left <= 0) return -1; int c = super.read(buf, off, (int) Math.min(n, left)); if (c > 0) left -= c; return c; }
            };
            Map<String, String> h = new HashMap<>();
            h.put("Accept-Ranges", "bytes");
            h.put("Content-Length", String.valueOf(len));
            h.put("Cache-Control", "no-store");
            if (partial) h.put("Content-Range", "bytes " + from + "-" + to + "/" + total);
            return new WebResourceResponse("video/mp4", null, partial ? 206 : 200, partial ? "Partial Content" : "OK", h, body);
        } catch (Throwable t) { L.e("serveVideo " + key, t); return notFound(); }
    }

    static void clearCache(Context c) {
        try {
            for (String sub : new String[]{ "v", "px" }) {
                File[] fs = new File(c.getCacheDir(), sub).listFiles();
                if (fs != null) for (File f : fs) //noinspection ResultOfMethodCallIgnored
                    f.delete();
            }
            File[] r = c.getCacheDir().listFiles();
            if (r != null) for (File f : r) if (f.isFile()) //noinspection ResultOfMethodCallIgnored
                f.delete(); // render temps and any other leftovers
        } catch (Throwable ignored) { }
    }
}
