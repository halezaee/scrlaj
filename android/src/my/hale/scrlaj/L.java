package my.hale.scrlaj;

import android.util.Log;
import java.text.SimpleDateFormat;
import java.util.ArrayDeque;
import java.util.Date;
import java.util.Locale;

/** Small in-memory log the web layer can read with SCRLAJ.getLog(). */
final class L {
    private static final ArrayDeque<String> LINES = new ArrayDeque<>();
    private static final SimpleDateFormat F = new SimpleDateFormat("HH:mm:ss.SSS", Locale.US);

    static synchronized void i(String m) {
        Log.i("SCRLAJ", m);
        LINES.addLast(F.format(new Date()) + " " + m);
        while (LINES.size() > 400) LINES.removeFirst();
    }

    static void e(String m, Throwable t) {
        i(m + ": " + (t == null ? "" : t.getClass().getSimpleName() + " " + t.getMessage()));
        if (t != null) Log.w("SCRLAJ", m, t);
    }

    static synchronized String dump() {
        StringBuilder b = new StringBuilder();
        for (String s : LINES) b.append(s).append('\n');
        return b.toString();
    }
}
