package my.hale.scrlaj;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.nio.ByteBuffer;
import java.util.ArrayList;
import java.util.List;

/**
 * Moves the 'moov' box in front of 'mdat' (MP4 "faststart") and shifts the chunk offsets.
 * Pure Java so it can be tested on a desktop JVM.
 */
final class FastStart {
    private static final class Box { long pos, size; String type; }

    /** @return true when out was written (faststart or already-fast copy). */
    static boolean process(File in, File out) throws IOException {
        List<Box> boxes = new ArrayList<>();
        try (RandomAccessFile f = new RandomAccessFile(in, "r")) {
            long len = f.length(), p = 0;
            while (p + 8 <= len) {
                f.seek(p);
                long size = f.readInt() & 0xffffffffL;
                byte[] t = new byte[4]; f.readFully(t);
                if (size == 1) size = f.readLong(); else if (size == 0) size = len - p;
                if (size < 8 || p + size > len) break;
                Box b = new Box(); b.pos = p; b.size = size; b.type = new String(t, "ISO-8859-1"); boxes.add(b);
                p += size;
            }
            Box moov = null, mdat = null;
            for (Box b : boxes) { if (b.type.equals("moov") && moov == null) moov = b; if (b.type.equals("mdat") && mdat == null) mdat = b; }
            if (moov == null || mdat == null) return false;
            if (moov.size > Integer.MAX_VALUE) return false;
            byte[] mv = new byte[(int) moov.size];
            f.seek(moov.pos); f.readFully(mv);
            boolean alreadyFast = moov.pos < mdat.pos;
            if (!alreadyFast && !shift(mv, 0, mv.length, moov.size)) return false;
            try (OutputStream o = new FileOutputStream(out)) {
                byte[] buf = new byte[1 << 16];
                boolean moovWritten = false;
                for (Box b : boxes) {
                    if (b == moov) { if (!moovWritten) { o.write(mv); moovWritten = true; } continue; }
                    if (!moovWritten && !b.type.equals("ftyp")) { o.write(mv); moovWritten = true; }
                    f.seek(b.pos);
                    long left = b.size;
                    while (left > 0) { int n = f.read(buf, 0, (int) Math.min(buf.length, left)); if (n < 0) throw new IOException("short read"); o.write(buf, 0, n); left -= n; }
                }
                if (!moovWritten) o.write(mv);
            }
            return true;
        }
    }

    private static boolean isContainer(String t) {
        return t.equals("moov") || t.equals("trak") || t.equals("mdia") || t.equals("minf") || t.equals("stbl") || t.equals("edts") || t.equals("dinf");
    }

    /** Walks boxes in [start,end) and adds delta to every stco/co64 entry. */
    private static boolean shift(byte[] d, int start, int end, long delta) {
        ByteBuffer bb = ByteBuffer.wrap(d);
        int p = start;
        while (p + 8 <= end) {
            long size = bb.getInt(p) & 0xffffffffL;
            String t = new String(d, p + 4, 4, java.nio.charset.StandardCharsets.ISO_8859_1);
            int hdr = 8;
            if (size == 1) { size = bb.getLong(p + 8); hdr = 16; }
            if (size < hdr || p + size > end) return false;
            int body = p + hdr;
            if (p == start && t.equals("moov")) {
                if (!shift(d, body, (int) (p + size), delta)) return false;
            } else if (isContainer(t)) {
                if (!shift(d, body, (int) (p + size), delta)) return false;
            } else if (t.equals("stco")) {
                int n = bb.getInt(body + 4);
                for (int i = 0; i < n; i++) {
                    int at = body + 8 + i * 4;
                    long v = (bb.getInt(at) & 0xffffffffL) + delta;
                    if (v > 0xffffffffL) return false;
                    bb.putInt(at, (int) v);
                }
            } else if (t.equals("co64")) {
                int n = bb.getInt(body + 4);
                for (int i = 0; i < n; i++) { int at = body + 8 + i * 8; bb.putLong(at, bb.getLong(at) + delta); }
            }
            p += (int) size;
        }
        return true;
    }

    /** Desktop test entry: java FastStart in.mp4 out.mp4 */
    public static void main(String[] a) throws Exception {
        System.out.println(process(new File(a[0]), new File(a[1])) ? "ok" : "not changed");
    }

    static void copy(InputStream in, OutputStream out) throws IOException {
        byte[] b = new byte[1 << 16]; int n;
        while ((n = in.read(b)) > 0) out.write(b, 0, n);
    }

    static void copyFile(File a, File b) throws IOException {
        try (InputStream i = new FileInputStream(a); OutputStream o = new FileOutputStream(b)) { copy(i, o); }
    }
}
