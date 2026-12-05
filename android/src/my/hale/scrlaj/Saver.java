package my.hale.scrlaj;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;

/** Writes finished pictures and videos into the Gallery: Pictures/SCRLAJ and Movies/SCRLAJ. */
final class Saver {
    static final String FOLDER = "SCRLAJ";
    private final Context ctx;
    private final ContentResolver cr;
    private final Map<Integer, Open> open = new HashMap<>();
    private int seq = 1;

    private static final class Open { Uri uri; File file; OutputStream out; String mime; }

    Saver(Context c) { ctx = c; cr = c.getContentResolver(); }

    private static boolean isVideo(String mime) { return mime != null && mime.startsWith("video"); }

    private Open create(String name, String mime) throws Exception {
        Open o = new Open(); o.mime = mime;
        long now = System.currentTimeMillis();
        if (Build.VERSION.SDK_INT >= 29) {
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, (isVideo(mime) ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_PICTURES) + "/" + FOLDER);
            v.put(MediaStore.MediaColumns.IS_PENDING, 1);
            v.put(MediaStore.MediaColumns.DATE_TAKEN, now);
            Uri col = isVideo(mime) ? MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
                                    : MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
            o.uri = cr.insert(col, v);
            if (o.uri == null) throw new IllegalStateException("MediaStore insert failed");
            o.out = cr.openOutputStream(o.uri);
        } else {
            @SuppressWarnings("deprecation")
            File dir = new File(Environment.getExternalStoragePublicDirectory(isVideo(mime) ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_PICTURES), FOLDER);
            if (!dir.isDirectory() && !dir.mkdirs()) throw new IllegalStateException("cannot create " + dir);
            o.file = new File(dir, name);
            o.out = new FileOutputStream(o.file);
        }
        if (o.out == null) throw new IllegalStateException("no output stream");
        return o;
    }

    private void finish(Open o, boolean ok) {
        try { o.out.close(); } catch (Throwable ignored) { }
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                if (ok) { ContentValues v = new ContentValues(); v.put(MediaStore.MediaColumns.IS_PENDING, 0); cr.update(o.uri, v, null, null); }
                else cr.delete(o.uri, null, null);
            } else if (ok) {
                MediaScannerConnection.scanFile(ctx, new String[]{o.file.getAbsolutePath()}, new String[]{o.mime}, null);
            } else //noinspection ResultOfMethodCallIgnored
                o.file.delete();
        } catch (Throwable t) { L.e("finish save", t); }
    }

    synchronized int begin(String name, String mime) {
        try { Open o = create(name, mime); int id = seq++; open.put(id, o); L.i("save begin " + name); return id; }
        catch (Throwable t) { L.e("save begin " + name, t); return -1; }
    }

    synchronized boolean chunk(int id, String b64) {
        Open o = open.get(id); if (o == null) return false;
        try { o.out.write(Base64.decode(b64, Base64.DEFAULT)); return true; }
        catch (Throwable t) { L.e("save chunk", t); return false; }
    }

    synchronized boolean end(int id, boolean ok) {
        Open o = open.remove(id); if (o == null) return false;
        finish(o, ok);
        L.i("save end ok=" + ok);
        return ok;
    }

    /** Saves a finished file (the rendered video). */
    boolean saveFile(File src, String name, String mime) {
        Open o = null;
        try (InputStream in = new FileInputStream(src)) {
            o = create(name, mime);
            FastStart.copy(in, o.out);
            finish(o, true);
            return true;
        } catch (Throwable t) {
            L.e("saveFile " + name, t);
            if (o != null) finish(o, false);
            return false;
        }
    }
}
