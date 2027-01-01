package my.hale.scrlaj;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.SurfaceTexture;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaCodecList;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.media.MediaMetadataRetriever;
import android.media.MediaMuxer;
import android.net.Uri;
import android.opengl.EGL14;
import android.opengl.EGLConfig;
import android.opengl.EGLContext;
import android.opengl.EGLDisplay;
import android.opengl.EGLExt;
import android.opengl.EGLSurface;
import android.opengl.GLES11Ext;
import android.opengl.GLES20;
import android.opengl.GLUtils;
import android.opengl.Matrix;
import android.os.Handler;
import android.os.HandlerThread;
import android.view.Surface;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import java.util.ArrayList;
import java.util.List;

/**
 * Native video export. The web layer sends a base picture (background + photos), an optional overlay (text, PNG)
 * and the video tiles (normalised clip rect, draw rect, corner radius, sound). Each video is decoded with MediaCodec
 * into a SurfaceTexture and composited with OpenGL ES 2 straight into the H.264 encoder's input surface.
 * Output: H.264 High profile (level 4.0 when the frame fits it), constant 30 fps, AAC-LC 48 kHz stereo,
 * MP4 with the moov box moved to the front (faststart).
 */
final class VideoRenderer {
    interface Listener { void progress(float f); void done(boolean ok, String msg); }

    private final Context ctx;
    private final Saver saver;

    VideoRenderer(Context c, Saver s) { ctx = c; saver = s; }

    // ---------- spec ----------
    private static final class Tile {
        String uri; boolean sound; float[] clip = new float[4], draw = new float[4]; float rad;
        MediaExtractor ex; MediaCodec dec; MediaFormat fmt; String codecName; int track = -1;
        SurfaceTexture st; Surface surf; int tex; final float[] mtx = new float[16];
        long durUs, basePts = Long.MIN_VALUE, lastPts, offsetUs, loopLenUs;
        boolean inputDone, eosOut, stuck, hasFrame;
        int pendIdx = -1; long pendPts;
        final Object lock = new Object(); boolean avail;
        Bitmap still; int stillTex; boolean stillTried;
        int hdr; // 0 SDR, 1 HLG, 2 PQ: converted to SDR in the shader unless the decoder already did
        int frameNo; // counts frames shown on tex (frames-first dump writes only new ones)
        File frames; long[] offs; int[] lens; int ftex; long fcur = -1; Bitmap fbmp; byte[] fbuf; // frames-first
    }

    // ---------- run ----------
    void run(String json, byte[] base, byte[] over, Listener ls) {
        File tmp = new File(ctx.getCacheDir(), "render_" + System.nanoTime() + ".mp4");
        File fast = new File(ctx.getCacheDir(), "render_fast_" + System.nanoTime() + ".mp4");
        String name = "SCRLAJ.mp4";
        try {
            JSONObject s = new JSONObject(json);
            name = s.optString("name", name);
            int W = s.getInt("w"), H = s.getInt("h");
            int fps = s.optInt("fps", 30);
            int bitrate = s.optInt("bitrate", 12000000);
            boolean level40 = s.optBoolean("level40", true);
            long maxUs = s.optLong("maxMs", 60000) * 1000L;
            List<Tile> tiles = new ArrayList<>();
            JSONArray ta = s.optJSONArray("tiles");
            if (ta != null) for (int i = 0; i < ta.length(); i++) {
                JSONObject o = ta.getJSONObject(i); Tile t = new Tile();
                t.uri = o.getString("uri"); t.sound = o.optBoolean("sound", true); t.rad = (float) o.optDouble("rad", 0);
                JSONArray c = o.getJSONArray("clip"), d = o.getJSONArray("draw");
                for (int k = 0; k < 4; k++) { t.clip[k] = (float) c.getDouble(k); t.draw[k] = (float) d.getDouble(k); }
                tiles.add(t);
            }
            L.i("render " + name + " " + W + "x" + H + " tiles=" + tiles.size() + " level40=" + level40);
            render(W, H, fps, bitrate, level40, maxUs, tiles, base, over, tmp, ls);
            boolean fs = false;
            try { fs = FastStart.process(tmp, fast); } catch (Throwable t) { L.e("faststart", t); }
            L.i("faststart " + (fs ? "ok" : "skipped"));
            File out = fs ? fast : tmp;
            if (!saver.saveFile(out, name, "video/mp4")) throw new IllegalStateException("could not save to Gallery");
            ls.done(true, "");
        } catch (Throwable t) {
            L.e("render failed", t);
            ls.done(false, t.getMessage() == null ? t.getClass().getSimpleName() : t.getMessage());
        } finally {
            //noinspection ResultOfMethodCallIgnored
            tmp.delete();
            //noinspection ResultOfMethodCallIgnored
            fast.delete();
        }
    }

    /** A small silent copy of one video, used only for the editor preview so many videos can play at once. */
    boolean proxy(String uri, int W, int H, File out) {
        File tmp = new File(ctx.getCacheDir(), "px_" + System.nanoTime() + ".mp4");
        try {
            Tile t = new Tile(); t.uri = uri; t.sound = false; t.rad = 0;
            t.clip = new float[]{ 0, 0, 1, 1 }; t.draw = new float[]{ 0, 0, 1, 1 };
            List<Tile> tiles = new ArrayList<>(); tiles.add(t);
            int bitrate = Math.max(700000, W * H * 5);
            render(W, H, 30, bitrate, false, 60000000L, tiles, null, null, tmp, new Listener() {
                @Override public void progress(float f) { }
                @Override public void done(boolean ok, String msg) { }
            });
            boolean fs = false;
            try { fs = FastStart.process(tmp, out); } catch (Throwable e) { L.e("proxy faststart", e); }
            //noinspection ResultOfMethodCallIgnored
            if (!fs) { out.delete(); if (!tmp.renameTo(out)) return false; }
            L.i("proxy " + W + "x" + H + " " + out.length() + " bytes");
            return out.length() > 0;
        } catch (Throwable e) {
            L.e("proxy failed " + uri, e);
            //noinspection ResultOfMethodCallIgnored
            out.delete();
            return false;
        } finally {
            //noinspection ResultOfMethodCallIgnored
            tmp.delete();
        }
    }

    // ---------- encoder ----------
    private static int levelFor(int W, int H, int fps) {
        long mbs = (long) ((W + 15) / 16) * ((H + 15) / 16);
        long rate = mbs * fps;
        if (mbs <= 8192 && rate <= 245760) return MediaCodecInfo.CodecProfileLevel.AVCLevel4;
        if (mbs <= 8704 && rate <= 522240) return MediaCodecInfo.CodecProfileLevel.AVCLevel42;
        if (mbs <= 22080 && rate <= 589824) return MediaCodecInfo.CodecProfileLevel.AVCLevel5;
        if (mbs <= 36864 && rate <= 983040) return MediaCodecInfo.CodecProfileLevel.AVCLevel51;
        return MediaCodecInfo.CodecProfileLevel.AVCLevel52;
    }

    private MediaCodec enc; private Surface encSurface; private int outW, outH;

    private void openEncoder(int W, int H, int fps, int bitrate, boolean level40) throws Exception {
        String mime = MediaFormat.MIMETYPE_VIDEO_AVC;
        // fit the size to what this phone's encoder can do
        MediaCodec probe = MediaCodec.createEncoderByType(mime);
        try {
            MediaCodecInfo.VideoCapabilities vc = probe.getCodecInfo().getCapabilitiesForType(mime).getVideoCapabilities();
            int wa = Math.max(2, vc.getWidthAlignment()), ha = Math.max(2, vc.getHeightAlignment());
            float sc = 1f; int w = W, h = H;
            for (int i = 0; i < 60; i++) {
                w = Math.max(wa, (int) (W * sc) / wa * wa); h = Math.max(ha, (int) (H * sc) / ha * ha);
                if (vc.isSizeSupported(w, h)) break;
                sc *= 0.95f;
            }
            outW = w; outH = h;
        } catch (Throwable t) { L.e("caps", t); outW = W - W % 2; outH = H - H % 2; }
        finally { probe.release(); }
        int level = level40 ? MediaCodecInfo.CodecProfileLevel.AVCLevel4 : levelFor(outW, outH, fps);
        if (level40 && levelFor(outW, outH, fps) != MediaCodecInfo.CodecProfileLevel.AVCLevel4) level = levelFor(outW, outH, fps);
        // attempts: High+level, High, plain
        for (int attempt = 0; attempt < 3; attempt++) {
            MediaFormat f = MediaFormat.createVideoFormat(mime, outW, outH);
            f.setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface);
            f.setInteger(MediaFormat.KEY_BIT_RATE, bitrate);
            f.setInteger(MediaFormat.KEY_FRAME_RATE, fps);
            f.setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 1);
            if (attempt < 2) f.setInteger(MediaFormat.KEY_PROFILE, MediaCodecInfo.CodecProfileLevel.AVCProfileHigh);
            if (attempt < 1) f.setInteger(MediaFormat.KEY_LEVEL, level);
            if (attempt < 2) { // tag output as plain SDR BT.709 so players show photos and videos with the same brightness
                f.setInteger(MediaFormat.KEY_COLOR_STANDARD, MediaFormat.COLOR_STANDARD_BT709);
                f.setInteger(MediaFormat.KEY_COLOR_RANGE, MediaFormat.COLOR_RANGE_LIMITED);
                f.setInteger(MediaFormat.KEY_COLOR_TRANSFER, MediaFormat.COLOR_TRANSFER_SDR_VIDEO);
            }
            MediaCodec c = MediaCodec.createEncoderByType(mime);
            try {
                c.configure(f, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
                encSurface = c.createInputSurface();
                c.start();
                enc = c;
                L.i("encoder " + c.getName() + " " + outW + "x" + outH + " attempt " + attempt + " level 0x" + Integer.toHexString(level));
                return;
            } catch (Throwable t) {
                L.e("encoder attempt " + attempt, t);
                try { c.release(); } catch (Throwable ignored) { }
            }
        }
        throw new IllegalStateException("no H.264 encoder on this phone");
    }

    // ---------- EGL / GL ----------
    private EGLDisplay dpy = EGL14.EGL_NO_DISPLAY; private EGLContext eglCtx = EGL14.EGL_NO_CONTEXT; private EGLSurface eglSurf = EGL14.EGL_NO_SURFACE;
    private int prog2d, progOes;

    private void setupEgl() {
        dpy = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY);
        int[] v = new int[2];
        if (!EGL14.eglInitialize(dpy, v, 0, v, 1)) throw new IllegalStateException("eglInitialize");
        int[] attr = { EGL14.EGL_RED_SIZE, 8, EGL14.EGL_GREEN_SIZE, 8, EGL14.EGL_BLUE_SIZE, 8, EGL14.EGL_ALPHA_SIZE, 8,
                EGL14.EGL_RENDERABLE_TYPE, EGL14.EGL_OPENGL_ES2_BIT, EGLExt.EGL_RECORDABLE_ANDROID, 1, EGL14.EGL_NONE };
        EGLConfig[] cfg = new EGLConfig[1]; int[] n = new int[1];
        if (!EGL14.eglChooseConfig(dpy, attr, 0, cfg, 0, 1, n, 0) || n[0] < 1) throw new IllegalStateException("eglChooseConfig");
        eglCtx = EGL14.eglCreateContext(dpy, cfg[0], EGL14.EGL_NO_CONTEXT, new int[]{ EGL14.EGL_CONTEXT_CLIENT_VERSION, 2, EGL14.EGL_NONE }, 0);
        if (eglCtx == null || eglCtx == EGL14.EGL_NO_CONTEXT) throw new IllegalStateException("eglCreateContext");
        eglSurf = EGL14.eglCreateWindowSurface(dpy, cfg[0], encSurface, new int[]{ EGL14.EGL_NONE }, 0);
        if (eglSurf == null || eglSurf == EGL14.EGL_NO_SURFACE) throw new IllegalStateException("eglCreateWindowSurface");
        if (!EGL14.eglMakeCurrent(dpy, eglSurf, eglSurf, eglCtx)) throw new IllegalStateException("eglMakeCurrent");
    }

    private void releaseEgl() {
        try {
            if (dpy != EGL14.EGL_NO_DISPLAY) {
                EGL14.eglMakeCurrent(dpy, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT);
                if (eglSurf != EGL14.EGL_NO_SURFACE) EGL14.eglDestroySurface(dpy, eglSurf);
                if (eglCtx != EGL14.EGL_NO_CONTEXT) EGL14.eglDestroyContext(dpy, eglCtx);
                EGL14.eglReleaseThread();
                EGL14.eglTerminate(dpy);
            }
        } catch (Throwable t) { L.e("releaseEgl", t); }
        dpy = EGL14.EGL_NO_DISPLAY; eglCtx = EGL14.EGL_NO_CONTEXT; eglSurf = EGL14.EGL_NO_SURFACE;
    }

    private static final String VS = "attribute vec4 aPos; attribute vec4 aUv; uniform mat4 uTex; varying vec2 vUv;\n" +
            "void main(){ gl_Position = aPos; vUv = (uTex * aUv).xy; }";
    // rounded-rect clip in window pixels; output premultiplied
    private static final String CLIP = "uniform vec4 uClip; uniform float uRad;\n" +
            "float cov(){ vec2 c = (uClip.xy + uClip.zw) * 0.5; vec2 hs = (uClip.zw - uClip.xy) * 0.5;\n" +
            " vec2 q = abs(gl_FragCoord.xy - c) - (hs - vec2(uRad));\n" +
            " float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRad; return clamp(0.5 - d, 0.0, 1.0); }\n";
    private static final String PREC = "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n";
    private static final String FS2D = PREC + "varying vec2 vUv; uniform sampler2D uS;\n" + CLIP +
            "void main(){ vec4 col = texture2D(uS, vUv); gl_FragColor = col * cov(); }";
    private static final String FSOES = "#extension GL_OES_EGL_image_external : require\n" + PREC + "varying vec2 vUv; uniform samplerExternalOES uS;\n" + CLIP +
            "uniform float uHdr;\n" +
            "vec3 hlgLin(vec3 e){ vec3 lo = e*e/3.0; vec3 hi = (exp((e-0.55991073)/0.17883277)+0.28466892)/12.0; return mix(lo, hi, step(0.5, e)); }\n" +
            "vec3 pqNits(vec3 e){ vec3 p = pow(max(e,0.0), vec3(1.0/78.84375)); return 10000.0*pow(max(p-0.8359375,0.0)/(18.8515625-18.6875*p), vec3(1.0/0.1593017578)); }\n" +
            "vec3 toSdr(vec3 c){ vec3 n; float peak;\n" +
            " if (uHdr < 1.5) { vec3 l = hlgLin(clamp(c,0.0,1.0)); float y = max(dot(l, vec3(0.2627,0.678,0.0593)), 1e-6); n = l*pow(y,0.2)*1000.0/203.0; peak = 1000.0/203.0; }\n" +
            " else { n = pqNits(c)/203.0; peak = 4.9; }\n" +
            " n = mat3(1.6605,-0.1246,-0.0182, -0.5876,1.1329,-0.1006, -0.0728,-0.0083,1.1187) * n; n = max(n, 0.0);\n" +
            " float m = max(max(n.r,n.g),n.b); if (m > 1e-6) { float t = m*(1.0+m/(peak*peak))/(1.0+m); n *= t/m; }\n" +
            " return pow(clamp(n,0.0,1.0), vec3(1.0/2.2)); }\n" +
            "void main(){ vec4 col = texture2D(uS, vUv); if (uHdr > 0.5) col.rgb = toSdr(col.rgb); col.a = 1.0; gl_FragColor = col * cov(); }";

    private static int shader(int type, String src) {
        int s = GLES20.glCreateShader(type);
        GLES20.glShaderSource(s, src); GLES20.glCompileShader(s);
        int[] ok = new int[1]; GLES20.glGetShaderiv(s, GLES20.GL_COMPILE_STATUS, ok, 0);
        if (ok[0] == 0) { String log = GLES20.glGetShaderInfoLog(s); GLES20.glDeleteShader(s); throw new IllegalStateException("shader: " + log); }
        return s;
    }

    private static int program(String vs, String fs) {
        int p = GLES20.glCreateProgram();
        GLES20.glAttachShader(p, shader(GLES20.GL_VERTEX_SHADER, vs));
        GLES20.glAttachShader(p, shader(GLES20.GL_FRAGMENT_SHADER, fs));
        GLES20.glLinkProgram(p);
        int[] ok = new int[1]; GLES20.glGetProgramiv(p, GLES20.GL_LINK_STATUS, ok, 0);
        if (ok[0] == 0) throw new IllegalStateException("link: " + GLES20.glGetProgramInfoLog(p));
        return p;
    }

    private static int texFromBitmap(Bitmap b) {
        int[] t = new int[1]; GLES20.glGenTextures(1, t, 0);
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, t[0]);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE);
        GLUtils.texImage2D(GLES20.GL_TEXTURE_2D, 0, b, 0);
        return t[0];
    }

    private final FloatBuffer quad = ByteBuffer.allocateDirect(16 * 4).order(ByteOrder.nativeOrder()).asFloatBuffer();
    private static final float[] IDENT = new float[16];
    static { Matrix.setIdentityM(IDENT, 0); }

    /**
     * Draws a texture into the normalised rect r (x,y,w,h, y down from the top) clipped to clip (same space) with radius rad (px).
     * flipV: bitmaps are stored top row first, external textures bottom row first.
     */
    private void drawQuad(int prog, int target, int tex, float[] r, float[] clip, float radPx, float[] texM, boolean bitmap) {
        float x0 = r[0] * 2 - 1, x1 = (r[0] + r[2]) * 2 - 1, yt = 1 - r[1] * 2, yb = 1 - (r[1] + r[3]) * 2;
        float vt = bitmap ? 0f : 1f, vb = bitmap ? 1f : 0f;
        quad.clear();
        quad.put(new float[]{ x0, yb, 0f, vb, x1, yb, 1f, vb, x0, yt, 0f, vt, x1, yt, 1f, vt });
        quad.position(0);
        GLES20.glUseProgram(prog);
        int aPos = GLES20.glGetAttribLocation(prog, "aPos"), aUv = GLES20.glGetAttribLocation(prog, "aUv");
        GLES20.glEnableVertexAttribArray(aPos);
        GLES20.glVertexAttribPointer(aPos, 2, GLES20.GL_FLOAT, false, 16, quad);
        quad.position(2);
        GLES20.glEnableVertexAttribArray(aUv);
        GLES20.glVertexAttribPointer(aUv, 2, GLES20.GL_FLOAT, false, 16, quad);
        GLES20.glUniformMatrix4fv(GLES20.glGetUniformLocation(prog, "uTex"), 1, false, texM, 0);
        float cx0 = clip[0] * outW, cx1 = (clip[0] + clip[2]) * outW, cy0 = (1 - clip[1] - clip[3]) * outH, cy1 = (1 - clip[1]) * outH;
        GLES20.glUniform4f(GLES20.glGetUniformLocation(prog, "uClip"), cx0, cy0, cx1, cy1);
        GLES20.glUniform1f(GLES20.glGetUniformLocation(prog, "uRad"), Math.max(0f, Math.min(radPx, Math.min(cx1 - cx0, cy1 - cy0) / 2f)));
        GLES20.glActiveTexture(GLES20.GL_TEXTURE0);
        GLES20.glBindTexture(target, tex);
        GLES20.glUniform1i(GLES20.glGetUniformLocation(prog, "uS"), 0);
        GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4);
    }

    // ---------- decoders ----------
    private HandlerThread frameThread; private Handler frameHandler;

    private static int videoTrack(MediaExtractor ex) {
        for (int i = 0; i < ex.getTrackCount(); i++) {
            String m = ex.getTrackFormat(i).getString(MediaFormat.KEY_MIME);
            if (m != null && m.startsWith("video/")) return i;
        }
        return -1;
    }

    private static List<String> decoderNames(MediaFormat f) {
        List<String> out = new ArrayList<>();
        String mime = f.getString(MediaFormat.KEY_MIME);
        try {
            MediaFormat g = new MediaFormat();
            g.setString(MediaFormat.KEY_MIME, mime);
            if (f.containsKey(MediaFormat.KEY_WIDTH)) g.setInteger(MediaFormat.KEY_WIDTH, f.getInteger(MediaFormat.KEY_WIDTH));
            if (f.containsKey(MediaFormat.KEY_HEIGHT)) g.setInteger(MediaFormat.KEY_HEIGHT, f.getInteger(MediaFormat.KEY_HEIGHT));
            String best = new MediaCodecList(MediaCodecList.REGULAR_CODECS).findDecoderForFormat(g);
            if (best != null) out.add(best);
        } catch (Throwable ignored) { }
        try {
            for (MediaCodecInfo ci : new MediaCodecList(MediaCodecList.ALL_CODECS).getCodecInfos()) {
                if (ci.isEncoder()) continue;
                for (String t : ci.getSupportedTypes()) if (t.equalsIgnoreCase(mime) && !out.contains(ci.getName())) out.add(ci.getName());
            }
        } catch (Throwable ignored) { }
        return out;
    }

    /** HDR phone videos (HLG / PQ) are decoded raw unless asked; ask the decoder to tone-map them to SDR (Android 12+). */
    // the decoder's own tone-map left Hale's HDR clips washed out (v7.4); we tone-map in the shader instead
    private static final boolean NO_DEC_TONEMAP = true;
    private static MediaFormat sdrRequest(MediaFormat f) {
        try {
            if (android.os.Build.VERSION.SDK_INT >= 31 && f.containsKey(MediaFormat.KEY_COLOR_TRANSFER)) {
                int tr = f.getInteger(MediaFormat.KEY_COLOR_TRANSFER);
                if (tr == MediaFormat.COLOR_TRANSFER_HLG || tr == MediaFormat.COLOR_TRANSFER_ST2084) {
                    if (NO_DEC_TONEMAP) return f;
                    f.setInteger("color-transfer-request", MediaFormat.COLOR_TRANSFER_SDR_VIDEO);
                    L.i("HDR video -> SDR tone-map requested (transfer " + tr + ")");
                }
            }
        } catch (Throwable e) { L.e("sdrRequest", e); }
        return f;
    }

    private boolean startDecoder(Tile t) {
        List<String> names = t.codecName != null ? java.util.Collections.singletonList(t.codecName) : decoderNames(t.fmt);
        for (String n : names) {
            MediaCodec c = null;
            try {
                c = MediaCodec.createByCodecName(n);
                c.configure(sdrRequest(t.fmt), t.surf, null, 0);
                c.start();
                t.dec = c; t.codecName = n;
                return true;
            } catch (Throwable e) {
                L.e("decoder " + n, e);
                if (c != null) try { c.release(); } catch (Throwable ignored) { }
            }
        }
        return false;
    }

    private static final int OPEN_OK = 0, OPEN_NO_DECODER = 1, OPEN_STILL = 2;

    /** Opens a video tile for decoding. With stillIfNoDecoder false, a tile that finds no free decoder is released and
     *  reported as OPEN_NO_DECODER, so it can wait for the next pass. Broken videos always fall back to a still. */
    private int openTile(Tile t, boolean stillIfNoDecoder) {
        try {
            t.ex = new MediaExtractor();
            t.ex.setDataSource(ctx, Uri.parse(t.uri), null);
            t.track = videoTrack(t.ex);
            if (t.track < 0) throw new IllegalStateException("no video track");
            t.ex.selectTrack(t.track);
            t.fmt = t.ex.getTrackFormat(t.track);
            t.hdr = 0;
            try {
                int tr = t.fmt.containsKey(MediaFormat.KEY_COLOR_TRANSFER) ? t.fmt.getInteger(MediaFormat.KEY_COLOR_TRANSFER) : -1;
                if (tr == MediaFormat.COLOR_TRANSFER_HLG) t.hdr = 1; else if (tr == MediaFormat.COLOR_TRANSFER_ST2084) t.hdr = 2;
                String mime = t.fmt.getString(MediaFormat.KEY_MIME);
                if (t.hdr == 0 && mime != null && mime.contains("dolby-vision")) t.hdr = 1;
                L.i("video " + mime + " transfer=" + tr + " hdr=" + t.hdr + " fmt=" + t.fmt);
            } catch (Throwable e) { L.e("hdr detect", e); }
            if (t.durUs <= 0) t.durUs = t.fmt.containsKey(MediaFormat.KEY_DURATION) ? t.fmt.getLong(MediaFormat.KEY_DURATION) : 0;
            t.ex.seekTo(0, MediaExtractor.SEEK_TO_CLOSEST_SYNC);
        } catch (Throwable e) {
            L.e("tile extractor failed, using still " + t.uri, e);
            try { if (t.ex != null) t.ex.release(); } catch (Throwable ignored) { }
            t.ex = null; makeStill(t); return OPEN_STILL;
        }
        try {
            int[] tx = new int[1]; GLES20.glGenTextures(1, tx, 0); t.tex = tx[0];
            GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, t.tex);
            GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR);
            GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR);
            GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE);
            GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE);
            t.st = new SurfaceTexture(t.tex);
            final Tile tt = t;
            t.st.setOnFrameAvailableListener(st -> { synchronized (tt.lock) { tt.avail = true; tt.lock.notifyAll(); } }, frameHandler);
            t.surf = new Surface(t.st);
            if (!startDecoder(t)) throw new IllegalStateException("no decoder could open this video");
            L.i("tile open " + t.codecName + " dur " + t.durUs / 1000 + "ms");
            return OPEN_OK;
        } catch (Throwable e) {
            L.e("tile decoder failed " + t.uri, e);
            closeDecoder(t);
            try { if (t.surf != null) t.surf.release(); } catch (Throwable ignored) { }
            try { if (t.st != null) t.st.release(); } catch (Throwable ignored) { }
            t.surf = null; t.st = null;
            if (t.tex != 0) { GLES20.glDeleteTextures(1, new int[]{ t.tex }, 0); t.tex = 0; }
            if (!stillIfNoDecoder) {
                try { if (t.ex != null) t.ex.release(); } catch (Throwable ignored) { }
                t.ex = null; return OPEN_NO_DECODER;
            }
            makeStill(t); return OPEN_STILL;
        }
    }

    /** First frame as a picture, only as big as the tile is drawn (keeps memory low with many videos). */
    private void makeStill(Tile t) {
        if (t.stillTried) return;
        t.stillTried = true;
        MediaMetadataRetriever r = new MediaMetadataRetriever();
        try {
            r.setDataSource(ctx, Uri.parse(t.uri));
            if (t.durUs == 0) { String d = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION); if (d != null) t.durUs = Long.parseLong(d) * 1000L; }
            Bitmap b = r.getFrameAtTime(0, MediaMetadataRetriever.OPTION_CLOSEST_SYNC);
            if (b != null) {
                int px = (int) Math.ceil(Math.max(t.draw[2] * outW, t.draw[3] * outH));
                Bitmap f = Gallery.fit(b, Math.max(256, Math.min(2048, px)));
                if (f != b) b.recycle();
                t.still = f; t.stillTex = texFromBitmap(t.still);
            }
        } catch (Throwable e2) { L.e("still fallback", e2); }
        finally { try { r.release(); } catch (Throwable ignored) { } }
    }

    private long probeDurUs(Tile t) {
        MediaExtractor ex = new MediaExtractor();
        try {
            ex.setDataSource(ctx, Uri.parse(t.uri), null);
            int tr = videoTrack(ex);
            if (tr >= 0) { MediaFormat f = ex.getTrackFormat(tr); if (f.containsKey(MediaFormat.KEY_DURATION)) return f.getLong(MediaFormat.KEY_DURATION); }
        } catch (Throwable e) { L.e("probe dur", e); }
        finally { try { ex.release(); } catch (Throwable ignored) { } }
        return 0;
    }

    private static Tile copyOf(Tile t) {
        Tile c = new Tile(); c.uri = t.uri; c.sound = t.sound; c.rad = t.rad; c.durUs = t.durUs;
        System.arraycopy(t.clip, 0, c.clip, 0, 4); System.arraycopy(t.draw, 0, c.draw, 0, 4);
        return c;
    }

    private void closeDecoder(Tile t) {
        try { if (t.dec != null) { t.dec.stop(); } } catch (Throwable ignored) { }
        try { if (t.dec != null) t.dec.release(); } catch (Throwable ignored) { }
        t.dec = null;
    }

    private void closeTile(Tile t) {
        closeDecoder(t);
        try { if (t.ex != null) t.ex.release(); } catch (Throwable ignored) { }
        try { if (t.surf != null) t.surf.release(); } catch (Throwable ignored) { }
        try { if (t.st != null) t.st.release(); } catch (Throwable ignored) { }
        if (t.still != null) t.still.recycle();
        try { if (t.tex != 0) GLES20.glDeleteTextures(1, new int[]{ t.tex }, 0); if (t.stillTex != 0) GLES20.glDeleteTextures(1, new int[]{ t.stillTex }, 0); } catch (Throwable ignored) { }
        t.dec = null; t.ex = null; t.surf = null; t.st = null; t.still = null; t.tex = 0; t.stillTex = 0;
    }

    private void restart(Tile t) {
        closeDecoder(t);
        t.ex.seekTo(0, MediaExtractor.SEEK_TO_CLOSEST_SYNC);
        t.inputDone = false; t.eosOut = false; t.pendIdx = -1;
        if (!startDecoder(t)) { t.stuck = true; L.i("loop restart failed, holding last frame"); }
    }

    /** A decoder that stopped answering (or could not restart for a loop) is opened again at the current time (8.9). */
    private boolean recover(Tile t, long tUs) {
        try {
            closeDecoder(t);
            try { Thread.sleep(250); } catch (InterruptedException ignored) { }
            long local = Math.max(0, tUs - t.offsetUs);
            if (t.loopLenUs > 0 && local >= t.loopLenUs) { t.offsetUs += (local / t.loopLenUs) * t.loopLenUs; local = tUs - t.offsetUs; }
            long base = t.basePts == Long.MIN_VALUE ? 0 : t.basePts;
            t.ex.seekTo(base + local, MediaExtractor.SEEK_TO_PREVIOUS_SYNC);
            t.inputDone = false; t.eosOut = false; t.pendIdx = -1; t.stuck = false;
            if (!startDecoder(t)) { t.stuck = true; return false; }
            return true;
        } catch (Throwable e) { L.e("recover", e); t.stuck = true; return false; }
    }

    private final MediaCodec.BufferInfo dinfo = new MediaCodec.BufferInfo();

    /** Gets the next decoded frame into t.pendIdx. Returns false at end of stream or when the decoder is stuck. */
    private boolean pull(Tile t) {
        long deadline = System.currentTimeMillis() + 3000;
        while (System.currentTimeMillis() < deadline) {
            if (!t.inputDone) {
                int ii = t.dec.dequeueInputBuffer(2000);
                if (ii >= 0) {
                    ByteBuffer b = t.dec.getInputBuffer(ii);
                    int sz = b == null ? -1 : t.ex.readSampleData(b, 0);
                    if (sz < 0) { t.dec.queueInputBuffer(ii, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM); t.inputDone = true; }
                    else { t.dec.queueInputBuffer(ii, 0, sz, t.ex.getSampleTime(), 0); t.ex.advance(); }
                }
            }
            int oi = t.dec.dequeueOutputBuffer(dinfo, 4000);
            if (oi == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED && t.hdr != 0) {
                try { MediaFormat of = t.dec.getOutputFormat();
                    if (of.containsKey(MediaFormat.KEY_COLOR_TRANSFER) && of.getInteger(MediaFormat.KEY_COLOR_TRANSFER) == MediaFormat.COLOR_TRANSFER_SDR_VIDEO) { t.hdr = 0; L.i("decoder output already SDR"); }
                } catch (Throwable e) { L.e("out fmt", e); }
            }
            if (oi >= 0) {
                if ((dinfo.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) {
                    t.dec.releaseOutputBuffer(oi, false);
                    t.eosOut = true;
                    t.loopLenUs = Math.max(t.lastPts + 33333, 100000);
                    return false;
                }
                if (t.basePts == Long.MIN_VALUE) t.basePts = dinfo.presentationTimeUs;
                t.pendIdx = oi; t.pendPts = Math.max(0, dinfo.presentationTimeUs - t.basePts); t.lastPts = Math.max(t.lastPts, t.pendPts);
                return true;
            }
        }
        L.i("decoder stuck, holding frame");
        t.stuck = true;
        return false;
    }

    /** Shows the frame for output time tUs on the tile's texture (latest frame due, dropping late ones). */
    private void advance(Tile t, long tUs, long halfFrame) {
        if (t.dec == null || t.stuck) return;
        long local = tUs - t.offsetUs;
        if (t.eosOut && t.pendIdx < 0 && local >= t.loopLenUs) {
            t.offsetUs += t.loopLenUs; local = tUs - t.offsetUs; restart(t);
            if (t.stuck) return;
        }
        int cand = -1;
        while (true) {
            if (t.pendIdx < 0) { if (t.eosOut || !pull(t)) break; }
            if (t.pendIdx < 0) break;
            if (t.pendPts > local + halfFrame && t.hasFrame) break;
            if (cand >= 0) t.dec.releaseOutputBuffer(cand, false);
            cand = t.pendIdx; t.pendIdx = -1;
            if (!t.hasFrame && t.pendPts > local + halfFrame) break; // first frame: show it even if a bit early
        }
        if (cand < 0) return;
        synchronized (t.lock) { t.avail = false; }
        t.dec.releaseOutputBuffer(cand, true);
        synchronized (t.lock) {
            long end = System.currentTimeMillis() + 2500;
            while (!t.avail) {
                long w = end - System.currentTimeMillis(); if (w <= 0) break;
                try { t.lock.wait(w); } catch (InterruptedException e) { Thread.currentThread().interrupt(); break; }
            }
            if (!t.avail) { L.i("frame wait timed out"); return; }
        }
        t.st.updateTexImage();
        t.st.getTransformMatrix(t.mtx);
        t.hasFrame = true;
        t.frameNo++;
    }

    // ---------- muxing ----------
    private MediaMuxer muxer; private int vTrack = -1, aTrack = -1; private boolean muxing; private AudioMix audio; private int audioPos;
    private final MediaCodec.BufferInfo einfo = new MediaCodec.BufferInfo();

    private void writeAudioUpTo(long pts) {
        if (audio == null || aTrack < 0) return;
        MediaCodec.BufferInfo bi = new MediaCodec.BufferInfo();
        while (audioPos < audio.samples.size() && audio.samples.get(audioPos).pts <= pts) {
            AudioMix.Sample s = audio.samples.get(audioPos++);
            bi.set(0, s.data.length, s.pts, s.flags);
            muxer.writeSampleData(aTrack, ByteBuffer.wrap(s.data), bi);
        }
    }

    private void drain(boolean end) {
        long deadline = System.currentTimeMillis() + (end ? 10000 : 2000);
        while (System.currentTimeMillis() < deadline) {
            int oi = enc.dequeueOutputBuffer(einfo, end ? 10000 : 0);
            if (oi == MediaCodec.INFO_TRY_AGAIN_LATER) { if (!end) return; continue; }
            if (oi == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                if (muxing) throw new IllegalStateException("format changed twice");
                vTrack = muxer.addTrack(enc.getOutputFormat());
                if (audio != null && audio.format != null) aTrack = muxer.addTrack(audio.format);
                muxer.start(); muxing = true;
                continue;
            }
            if (oi < 0) continue;
            ByteBuffer ob = enc.getOutputBuffer(oi);
            if ((einfo.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0) einfo.size = 0;
            if (einfo.size > 0 && muxing && ob != null) {
                ob.position(einfo.offset); ob.limit(einfo.offset + einfo.size);
                writeAudioUpTo(einfo.presentationTimeUs);
                muxer.writeSampleData(vTrack, ob, einfo);
            }
            enc.releaseOutputBuffer(oi, false);
            if ((einfo.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) return;
        }
        if (end) L.i("encoder drain timed out");
    }

    // ---------- main render ----------
    /** Most decoders open at once in one pass. Phones run out of video decoders around 6-8 (Hale's 36-video grid
     *  rendered only its first row), so bigger collages render in passes: each pass decodes the previous pass's
     *  video as the background plus the next few clips, until every clip is in. Text and sound go in the last pass. */
    private static final int MAX_DEC = 6;

    // ---------- frames-first (more than DIRECT_MAX clips) ----------
    /** Up to DIRECT_MAX clips go straight from the decoders into the encoder: one encode, best quality.
     *  Bigger collages first turn each clip, one at a time, into JPEG frames at its tile size (one decoder in use),
     *  then build the video from those frames with a single encode. No decoder limit, so every clip moves. */
    private static final int DIRECT_MAX = 6;
    private static final int JPEG_Q = 92;

    private void setupPbufferEgl() {
        dpy = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY);
        int[] v = new int[2];
        if (!EGL14.eglInitialize(dpy, v, 0, v, 1)) throw new IllegalStateException("eglInitialize");
        int[] attr = { EGL14.EGL_RED_SIZE, 8, EGL14.EGL_GREEN_SIZE, 8, EGL14.EGL_BLUE_SIZE, 8, EGL14.EGL_ALPHA_SIZE, 8,
                EGL14.EGL_RENDERABLE_TYPE, EGL14.EGL_OPENGL_ES2_BIT, EGL14.EGL_SURFACE_TYPE, EGL14.EGL_PBUFFER_BIT, EGL14.EGL_NONE };
        EGLConfig[] cfg = new EGLConfig[1]; int[] n = new int[1];
        if (!EGL14.eglChooseConfig(dpy, attr, 0, cfg, 0, 1, n, 0) || n[0] < 1) throw new IllegalStateException("eglChooseConfig pbuffer");
        eglCtx = EGL14.eglCreateContext(dpy, cfg[0], EGL14.EGL_NO_CONTEXT, new int[]{ EGL14.EGL_CONTEXT_CLIENT_VERSION, 2, EGL14.EGL_NONE }, 0);
        if (eglCtx == null || eglCtx == EGL14.EGL_NO_CONTEXT) throw new IllegalStateException("eglCreateContext");
        eglSurf = EGL14.eglCreatePbufferSurface(dpy, cfg[0], new int[]{ EGL14.EGL_WIDTH, 16, EGL14.EGL_HEIGHT, 16, EGL14.EGL_NONE }, 0);
        if (eglSurf == null || eglSurf == EGL14.EGL_NO_SURFACE) throw new IllegalStateException("eglCreatePbufferSurface");
        if (!EGL14.eglMakeCurrent(dpy, eglSurf, eglSurf, eglCtx)) throw new IllegalStateException("eglMakeCurrent");
    }

    private void renderFramesFirst(int W, int H, int fps, int bitrate, boolean level40, long durUs, List<Tile> tiles,
                                   byte[] base, byte[] over, File out, Listener ls) throws Exception {
        int frames = (int) Math.max(1, (durUs * fps + 999999) / 1000000L);
        long half = 1000000L / fps / 2;
        // room check: about 0.25 bytes a pixel per stored frame at q92
        double px = 0; for (Tile t : tiles) px += Math.max(4, t.clip[2] * W * t.clip[3] * H);
        long need = (long) (px * 0.25 * frames) + 200L * 1024 * 1024;
        File work = new File(ctx.getCacheDir(), "render_frames_" + System.nanoTime());
        long free = ctx.getCacheDir().getUsableSpace();
        L.i("frames-first " + tiles.size() + " clips, " + frames + " frames, need ~" + need / 1048576 + " MB, free " + free / 1048576 + " MB");
        if (free < need) throw new IllegalStateException("not enough free space for frames");
        if (!work.mkdirs() && !work.isDirectory()) throw new IllegalStateException("no work dir");
        Bitmap baseBmp = null, overBmp = null;
        try {
            // 1) dump every clip to frames, one decoder at a time
            setupPbufferEgl();
            try {
                progOes = program(VS, FSOES);
                for (int k = 0; k < tiles.size(); k++) {
                    dumpTile(tiles.get(k), k, W, H, frames, fps, half, work, ls, 0.03f + 0.77f * k / tiles.size(), 0.77f / tiles.size());
                    if (Thread.currentThread().isInterrupted()) throw new InterruptedException();
                }
            } finally { releaseEgl(); }
            // 2) one encode from the stored frames
            openEncoder(W, H, fps, bitrate, level40);
            setupEgl();
            prog2d = program(VS, FS2D);
            int[] mts = new int[1]; GLES20.glGetIntegerv(GLES20.GL_MAX_TEXTURE_SIZE, mts, 0);
            int maxTex = Math.max(2048, mts[0]);
            int baseTex = 0, overTex = 0;
            if (base != null && base.length > 0) { baseBmp = decodeFit(base, maxTex); if (baseBmp != null) baseTex = texFromBitmap(baseBmp); }
            if (over != null && over.length > 0) { overBmp = decodeFit(over, maxTex); if (overBmp != null) overTex = texFromBitmap(overBmp); }
            List<String> sound = new ArrayList<>();
            for (Tile t : tiles) if (t.sound) sound.add(t.uri);
            audio = new AudioMix();
            if (sound.isEmpty() || !audio.build(ctx, sound, durUs)) audio = null;
            muxer = new MediaMuxer(out.getAbsolutePath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
            java.io.RandomAccessFile[] raf = new java.io.RandomAccessFile[tiles.size()];
            for (int k = 0; k < tiles.size(); k++) if (tiles.get(k).frames != null) raf[k] = new java.io.RandomAccessFile(tiles.get(k).frames, "r");
            BitmapFactory.Options bo = new BitmapFactory.Options();
            float[] full = { 0, 0, 1, 1 };
            GLES20.glViewport(0, 0, outW, outH);
            GLES20.glEnable(GLES20.GL_BLEND);
            GLES20.glBlendFunc(GLES20.GL_ONE, GLES20.GL_ONE_MINUS_SRC_ALPHA);
            try {
                for (int i = 0; i < frames; i++) {
                    long tUs = i * 1000000L / fps;
                    GLES20.glClearColor(0f, 0f, 0f, 1f);
                    GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT);
                    if (baseTex != 0) drawQuad(prog2d, GLES20.GL_TEXTURE_2D, baseTex, full, full, 0f, IDENT, true);
                    for (int k = 0; k < tiles.size(); k++) {
                        Tile t = tiles.get(k);
                        float radPx = t.rad * outW;
                        if (raf[k] != null && t.offs[i] >= 0) {
                            if (t.offs[i] != t.fcur) {
                                int len = t.lens[i];
                                if (t.fbuf == null || t.fbuf.length < len) t.fbuf = new byte[len + 4096];
                                raf[k].seek(t.offs[i]); raf[k].readFully(t.fbuf, 0, len);
                                bo.inMutable = true; bo.inBitmap = t.fbmp; bo.inPreferredConfig = Bitmap.Config.ARGB_8888;
                                Bitmap b;
                                try { b = BitmapFactory.decodeByteArray(t.fbuf, 0, len, bo); }
                                catch (IllegalArgumentException e) { bo.inBitmap = null; b = BitmapFactory.decodeByteArray(t.fbuf, 0, len, bo); }
                                if (b != null) {
                                    if (t.ftex == 0 || b != t.fbmp) {
                                        if (t.ftex != 0) GLES20.glDeleteTextures(1, new int[]{ t.ftex }, 0);
                                        if (t.fbmp != null && t.fbmp != b) t.fbmp.recycle();
                                        t.fbmp = b; t.ftex = texFromBitmap(b);
                                    } else {
                                        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, t.ftex);
                                        GLUtils.texSubImage2D(GLES20.GL_TEXTURE_2D, 0, 0, 0, b);
                                    }
                                    t.fcur = t.offs[i];
                                }
                            }
                            // stored frames are bottom row first (glReadPixels), so draw them like an external texture
                            if (t.ftex != 0) drawQuad(prog2d, GLES20.GL_TEXTURE_2D, t.ftex, t.clip, t.clip, radPx, IDENT, false);
                        } else {
                            if (t.stillTex == 0 && !t.stillTried) makeStill(t);
                            if (t.stillTex != 0) drawQuad(prog2d, GLES20.GL_TEXTURE_2D, t.stillTex, t.draw, t.clip, radPx, IDENT, true);
                        }
                    }
                    if (overTex != 0) drawQuad(prog2d, GLES20.GL_TEXTURE_2D, overTex, full, full, 0f, IDENT, true);
                    EGLExt.eglPresentationTimeANDROID(dpy, eglSurf, tUs * 1000L);
                    if (!EGL14.eglSwapBuffers(dpy, eglSurf)) throw new IllegalStateException("eglSwapBuffers 0x" + Integer.toHexString(EGL14.eglGetError()));
                    drain(false);
                    if (i % 6 == 0) ls.progress(0.80f + 0.16f * i / frames);
                }
            } finally { for (java.io.RandomAccessFile r : raf) try { if (r != null) r.close(); } catch (Throwable ignored) { } }
            enc.signalEndOfInputStream();
            drain(true);
            if (!muxing) throw new IllegalStateException("encoder produced no video");
            writeAudioUpTo(Long.MAX_VALUE);
        } finally {
            for (Tile t : tiles) {
                closeTile(t);
                try { if (t.ftex != 0 && dpy != EGL14.EGL_NO_DISPLAY) GLES20.glDeleteTextures(1, new int[]{ t.ftex }, 0); } catch (Throwable ignored) { }
                if (t.fbmp != null) t.fbmp.recycle();
                t.ftex = 0; t.fbmp = null; t.fbuf = null; t.fcur = -1;
            }
            try { if (enc != null) { enc.stop(); enc.release(); } } catch (Throwable ignored) { }
            enc = null;
            try { if (muxer != null) { if (muxing) muxer.stop(); muxer.release(); } } catch (Throwable e) { L.e("muxer stop", e); }
            muxer = null; muxing = false; vTrack = -1; aTrack = -1; audioPos = 0; audio = null;
            releaseEgl();
            try { if (encSurface != null) encSurface.release(); } catch (Throwable ignored) { }
            encSurface = null;
            if (baseBmp != null) baseBmp.recycle();
            if (overBmp != null) overBmp.recycle();
            File[] fs = work.listFiles(); if (fs != null) for (File f : fs) //noinspection ResultOfMethodCallIgnored
                f.delete();
            //noinspection ResultOfMethodCallIgnored
            work.delete();
        }
    }

    /** Decodes one clip and stores each new frame, cropped to its tile, as a JPEG at the tile's own size. */
    private void dumpTile(Tile t, int k, int W, int H, int frames, int fps, long half, File work, Listener ls, float p0, float pw) throws Exception {
        int fw = Math.max(2, Math.round(t.clip[2] * W)), fh = Math.max(2, Math.round(t.clip[3] * H));
        fw -= fw % 2; fh -= fh % 2;
        int saveW = outW, saveH = outH;
        outW = fw; outH = fh; // drawQuad measures its clip in these
        int[] fb = new int[1], tx = new int[1];
        java.io.RandomAccessFile raf = null;
        Bitmap bm = null;
        try {
            if (openTile(t, true) != OPEN_OK) { L.i("clip " + k + " stays a still"); closeTile(t); t.stillTried = false; t.frames = null; return; }
            GLES20.glGenTextures(1, tx, 0);
            GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, tx[0]);
            GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR);
            GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR);
            GLES20.glTexImage2D(GLES20.GL_TEXTURE_2D, 0, GLES20.GL_RGBA, fw, fh, 0, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, null);
            GLES20.glGenFramebuffers(1, fb, 0);
            GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, fb[0]);
            GLES20.glFramebufferTexture2D(GLES20.GL_FRAMEBUFFER, GLES20.GL_COLOR_ATTACHMENT0, GLES20.GL_TEXTURE_2D, tx[0], 0);
            if (GLES20.glCheckFramebufferStatus(GLES20.GL_FRAMEBUFFER) != GLES20.GL_FRAMEBUFFER_COMPLETE) throw new IllegalStateException("framebuffer");
            GLES20.glViewport(0, 0, fw, fh);
            GLES20.glDisable(GLES20.GL_BLEND);
            float[] ld = { (t.draw[0] - t.clip[0]) / t.clip[2], (t.draw[1] - t.clip[1]) / t.clip[3], t.draw[2] / t.clip[2], t.draw[3] / t.clip[3] };
            float[] full = { 0, 0, 1, 1 };
            t.frames = new File(work, "t" + k + ".bin");
            raf = new java.io.RandomAccessFile(t.frames, "rw");
            t.offs = new long[frames]; t.lens = new int[frames];
            ByteBuffer pix = ByteBuffer.allocateDirect(fw * fh * 4).order(ByteOrder.nativeOrder());
            bm = Bitmap.createBitmap(fw, fh, Bitmap.Config.ARGB_8888);
            java.io.ByteArrayOutputStream bos = new java.io.ByteArrayOutputStream(fw * fh / 2);
            int lastNo = -1; long lastOff = -1; int lastLen = 0; int retries = 0;
            for (int i = 0; i < frames; i++) {
                long tUs = i * 1000000L / fps;
                try { advance(t, tUs, half); } catch (Throwable e) { L.e("dump advance", e); t.stuck = true; }
                if (t.stuck && t.ex != null && retries < 4) {
                    retries++; L.i("clip " + k + " decoder stuck at " + tUs / 1000 + " ms, reopening #" + retries);
                    if (recover(t, tUs)) { try { advance(t, tUs, half); } catch (Throwable e) { L.e("dump advance 2", e); t.stuck = true; } }
                }
                if (t.hasFrame && t.frameNo != lastNo) {
                    GLES20.glClearColor(0f, 0f, 0f, 1f);
                    GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT);
                    GLES20.glUseProgram(progOes);
                    GLES20.glUniform1f(GLES20.glGetUniformLocation(progOes, "uHdr"), t.hdr);
                    drawQuad(progOes, GLES11Ext.GL_TEXTURE_EXTERNAL_OES, t.tex, ld, full, 0f, t.mtx, false);
                    pix.rewind();
                    GLES20.glReadPixels(0, 0, fw, fh, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, pix);
                    pix.rewind();
                    bm.copyPixelsFromBuffer(pix);
                    bos.reset();
                    bm.compress(Bitmap.CompressFormat.JPEG, JPEG_Q, bos);
                    lastOff = raf.getFilePointer(); lastLen = bos.size();
                    raf.write(bos.toByteArray(), 0, lastLen);
                    lastNo = t.frameNo;
                }
                t.offs[i] = lastLen > 0 ? lastOff : -1; t.lens[i] = lastLen;
                if (i % 10 == 0) ls.progress(p0 + pw * i / frames);
            }
            if (lastLen == 0) { L.i("clip " + k + " gave no frames, using a still"); t.frames = null; }
            L.i("clip " + k + " dumped " + fw + "x" + fh + " " + (raf.length() / 1024) + " KB");
        } finally {
            if (raf != null) try { raf.close(); } catch (Throwable ignored) { }
            if (bm != null) bm.recycle();
            GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, 0);
            if (fb[0] != 0) GLES20.glDeleteFramebuffers(1, fb, 0);
            if (tx[0] != 0) GLES20.glDeleteTextures(1, tx, 0);
            closeTile(t);
            if (t.frames == null) t.stillTried = false; // the composite context makes the still
            outW = saveW; outH = saveH;
        }
    }

    private void render(int W, int H, int fps, int bitrate, boolean level40, long maxUs, List<Tile> tiles, byte[] base, byte[] over, File out, Listener ls) throws Exception {
        frameThread = new HandlerThread("sj-frames"); frameThread.start(); frameHandler = new Handler(frameThread.getLooper());
        File prev = null;
        try {
            long durUs = 0;
            for (Tile t : tiles) { t.durUs = probeDurUs(t); durUs = Math.max(durUs, t.durUs); }
            if (durUs <= 0) durUs = 3000000L;
            durUs = Math.min(durUs, maxUs);
            int n = tiles.size();
            if (n > DIRECT_MAX) {
                try { renderFramesFirst(W, H, fps, bitrate, level40, durUs, tiles, base, over, out, ls); ls.progress(0.97f); return; }
                catch (Throwable e) {
                    L.e("frames-first failed, using passes", e);
                    List<Tile> fresh = new ArrayList<>();
                    for (Tile t : tiles) fresh.add(copyOf(t));
                    tiles = fresh;
                }
            }
            int passes = n <= MAX_DEC ? 1 : 1 + (n - MAX_DEC + MAX_DEC - 2) / (MAX_DEC - 1);
            java.util.ArrayDeque<Tile> queue = new java.util.ArrayDeque<>(tiles);
            List<String> sound = new ArrayList<>();
            for (Tile t : tiles) if (t.sound) sound.add(t.uri);
            int pass = 0;
            while (true) {
                File passOut = new File(ctx.getCacheDir(), "render_pass" + pass + "_" + System.nanoTime() + ".mp4");
                boolean last = renderPass(W, H, fps, bitrate, level40, durUs, prev, queue, sound, pass == 0 ? base : null, over, out, passOut, ls, pass, Math.max(passes, pass + 1));
                if (prev != null) //noinspection ResultOfMethodCallIgnored
                    prev.delete();
                prev = last ? null : passOut;
                if (last) break;
                pass++;
                if (pass > 60) throw new IllegalStateException("too many passes");
            }
            ls.progress(0.97f);
        } finally {
            if (prev != null) //noinspection ResultOfMethodCallIgnored
                prev.delete();
            frameThread.quitSafely();
        }
    }

    /** One pass. Returns true when it was the last one (wrote out, with overlay and sound). */
    private boolean renderPass(int W, int H, int fps, int bitrate, boolean level40, long durUs, File bgFile, java.util.ArrayDeque<Tile> queue, List<String> sound,
                               byte[] base, byte[] over, File out, File passOut, Listener ls, int pass, int passes) throws Exception {
        Bitmap baseBmp = null, overBmp = null;
        Tile bg = null; List<Tile> tiles = new ArrayList<>();
        boolean last = false;
        try {
            // a pass that will not be the last writes an intermediate file: high bitrate so the next pass loses next to nothing
            boolean likelyLast = queue.size() <= MAX_DEC - (bgFile != null ? 1 : 0);
            if (likelyLast) openEncoder(W, H, fps, bitrate, level40);
            else openEncoder(W, H, fps, Math.min(Math.max(bitrate * 2, 24000000), 40000000), false);
            setupEgl();
            prog2d = program(VS, FS2D);
            progOes = program(VS, FSOES);
            int[] mts = new int[1]; GLES20.glGetIntegerv(GLES20.GL_MAX_TEXTURE_SIZE, mts, 0);
            int maxTex = Math.max(2048, mts[0]);
            int baseTex = 0, overTex = 0;
            if (base != null && base.length > 0) { baseBmp = decodeFit(base, maxTex); if (baseBmp != null) baseTex = texFromBitmap(baseBmp); }
            int used = 0;
            if (bgFile != null) {
                bg = new Tile(); bg.uri = Uri.fromFile(bgFile).toString(); bg.sound = false; bg.draw = new float[]{ 0, 0, 1, 1 }; bg.clip = new float[]{ 0, 0, 1, 1 };
                if (openTile(bg, false) != OPEN_OK) throw new IllegalStateException("could not reopen pass " + (pass - 1));
                used = 1;
            }
            while (!queue.isEmpty() && used < MAX_DEC) {
                Tile t = queue.pollFirst();
                // the first clip of a pass always gets in (as a still if even one decoder is too many)
                boolean mustTake = tiles.isEmpty();
                int r = openTile(t, mustTake);
                if (r == OPEN_NO_DECODER) { queue.addFirst(copyOf(t)); L.i("decoders full at " + used + ", rest next pass"); break; }
                tiles.add(t);
                if (r == OPEN_OK) used++;
            }
            last = queue.isEmpty();
            L.i("pass " + pass + "/" + passes + " bg=" + (bg != null) + " clips=" + tiles.size() + " left=" + queue.size() + " last=" + last);
            if (last && over != null && over.length > 0) { overBmp = decodeFit(over, maxTex); if (overBmp != null) overTex = texFromBitmap(overBmp); }
            if (last) {
                audio = new AudioMix();
                if (sound.isEmpty() || !audio.build(ctx, sound, durUs)) audio = null;
            }
            muxer = new MediaMuxer((last ? out : passOut).getAbsolutePath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
            int frames = (int) Math.max(1, (durUs * fps + 999999) / 1000000L);
            long half = 1000000L / fps / 2;
            float[] full = { 0, 0, 1, 1 };
            GLES20.glViewport(0, 0, outW, outH);
            GLES20.glEnable(GLES20.GL_BLEND);
            GLES20.glBlendFunc(GLES20.GL_ONE, GLES20.GL_ONE_MINUS_SRC_ALPHA);
            L.i("frames " + frames + " dur " + durUs / 1000 + "ms audio=" + (audio != null));
            float p0 = 0.05f + 0.9f * pass / passes, pw = 0.9f / passes;
            for (int i = 0; i < frames; i++) {
                long tUs = i * 1000000L / fps;
                if (bg != null) { try { advance(bg, tUs, half); } catch (Throwable e) { L.e("advance bg", e); bg.stuck = true; } }
                for (Tile t : tiles) {
                    try { advance(t, tUs, half); } catch (Throwable e) { L.e("advance", e); t.stuck = true; }
                    if (t.stuck && !t.hasFrame && t.stillTex == 0) makeStill(t);
                }
                GLES20.glClearColor(0f, 0f, 0f, 1f);
                GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT);
                if (bg != null && bg.hasFrame) drawQuad(progOes, GLES11Ext.GL_TEXTURE_EXTERNAL_OES, bg.tex, full, full, 0f, bg.mtx, false);
                if (baseTex != 0) drawQuad(prog2d, GLES20.GL_TEXTURE_2D, baseTex, full, full, 0f, IDENT, true);
                for (Tile t : tiles) {
                    float radPx = t.rad * outW;
                    if (t.dec != null && t.hasFrame) { GLES20.glUseProgram(progOes); GLES20.glUniform1f(GLES20.glGetUniformLocation(progOes, "uHdr"), t.hdr); drawQuad(progOes, GLES11Ext.GL_TEXTURE_EXTERNAL_OES, t.tex, t.draw, t.clip, radPx, t.mtx, false); }
                    else if (t.stillTex != 0) drawQuad(prog2d, GLES20.GL_TEXTURE_2D, t.stillTex, t.draw, t.clip, radPx, IDENT, true);
                }
                if (overTex != 0) drawQuad(prog2d, GLES20.GL_TEXTURE_2D, overTex, full, full, 0f, IDENT, true);
                EGLExt.eglPresentationTimeANDROID(dpy, eglSurf, tUs * 1000L);
                if (!EGL14.eglSwapBuffers(dpy, eglSurf)) throw new IllegalStateException("eglSwapBuffers 0x" + Integer.toHexString(EGL14.eglGetError()));
                drain(false);
                if (i % 6 == 0) ls.progress(p0 + pw * i / frames);
            }
            enc.signalEndOfInputStream();
            drain(true);
            if (!muxing) throw new IllegalStateException("encoder produced no video");
            writeAudioUpTo(Long.MAX_VALUE);
            return last;
        } finally {
            for (Tile t : tiles) closeTile(t);
            if (bg != null) closeTile(bg);
            try { if (enc != null) { enc.stop(); enc.release(); } } catch (Throwable ignored) { }
            enc = null;
            try { if (muxer != null) { if (muxing) muxer.stop(); muxer.release(); } } catch (Throwable e) { L.e("muxer stop", e); }
            muxer = null; muxing = false; vTrack = -1; aTrack = -1; audioPos = 0; audio = null;
            releaseEgl();
            try { if (encSurface != null) encSurface.release(); } catch (Throwable ignored) { }
            encSurface = null;
            if (baseBmp != null) baseBmp.recycle();
            if (overBmp != null) overBmp.recycle();
        }
    }

    private static Bitmap decodeFit(byte[] d, int max) {
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inPremultiplied = true;
        Bitmap b = BitmapFactory.decodeByteArray(d, 0, d.length, o);
        if (b == null) return null;
        Bitmap f = Gallery.fit(b, max);
        if (f != b) b.recycle();
        return f;
    }
}
