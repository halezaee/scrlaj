package my.hale.scrlaj;

import android.content.Context;
import android.media.AudioFormat;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.net.Uri;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.ArrayList;
import java.util.List;

/**
 * Decodes the sound of each video that has sound on, resamples to 48 kHz stereo, mixes (looping shorter clips
 * the same way their pictures loop), and encodes AAC-LC 48 kHz. Encoded samples stay in memory until muxing.
 */
final class AudioMix {
    static final int RATE = 48000;
    static final class Sample { byte[] data; long pts; int flags; }

    MediaFormat format;              // AAC output format (with csd) for the muxer
    final List<Sample> samples = new ArrayList<>();

    /** @return true when there is audio to mux */
    boolean build(Context ctx, List<String> uris, long durUs) {
        int frames = (int) Math.min(Integer.MAX_VALUE / 2 - 8, durUs * RATE / 1000000L);
        if (frames <= 0 || uris.isEmpty()) return false;
        float[] mix = new float[frames * 2];
        int used = 0;
        for (String u : uris) {
            try { if (addSource(ctx, Uri.parse(u), mix, frames)) used++; }
            catch (Throwable t) { L.e("audio source " + u, t); }
        }
        if (used == 0) return false;
        float peak = 0f;
        for (float v : mix) peak = Math.max(peak, Math.abs(v));
        float gain = peak > 0.98f ? 0.98f / peak : 1f;
        try { encode(mix, frames, gain); }
        catch (Throwable t) { L.e("aac encode", t); samples.clear(); format = null; return false; }
        L.i("audio: " + used + " source(s), " + samples.size() + " aac samples");
        return format != null && !samples.isEmpty();
    }

    private static int audioTrack(MediaExtractor ex) {
        for (int i = 0; i < ex.getTrackCount(); i++) {
            String m = ex.getTrackFormat(i).getString(MediaFormat.KEY_MIME);
            if (m != null && m.startsWith("audio/")) return i;
        }
        return -1;
    }

    /** Decodes one source fully to PCM, then mixes it into mix (looping). */
    private boolean addSource(Context ctx, Uri uri, float[] mix, int outFrames) throws Exception {
        MediaExtractor ex = new MediaExtractor();
        MediaCodec dec = null;
        try {
            ex.setDataSource(ctx, uri, null);
            int tr = audioTrack(ex);
            if (tr < 0) { L.i("no audio track in " + uri); return false; }
            ex.selectTrack(tr);
            MediaFormat f = ex.getTrackFormat(tr);
            dec = MediaCodec.createDecoderByType(f.getString(MediaFormat.KEY_MIME));
            dec.configure(f, null, null, 0);
            dec.start();
            int rate = f.getInteger(MediaFormat.KEY_SAMPLE_RATE), ch = f.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
            int enc = AudioFormat.ENCODING_PCM_16BIT;
            // decoded source, interleaved stereo floats; grows as needed but never past what the output needs
            long maxSrcFrames = (long) outFrames * Math.max(rate, 8000) / RATE + 4096;
            float[] src = new float[1 << 16];
            int n = 0;
            MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
            boolean inDone = false, outDone = false;
            long deadline = System.currentTimeMillis() + 60000;
            while (!outDone && System.currentTimeMillis() < deadline) {
                if (!inDone) {
                    int ii = dec.dequeueInputBuffer(5000);
                    if (ii >= 0) {
                        ByteBuffer b = dec.getInputBuffer(ii);
                        int sz = b == null ? -1 : ex.readSampleData(b, 0);
                        if (sz < 0 || (long) n / 2 > maxSrcFrames) { dec.queueInputBuffer(ii, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM); inDone = true; }
                        else { dec.queueInputBuffer(ii, 0, sz, ex.getSampleTime(), 0); ex.advance(); }
                    }
                }
                int oi = dec.dequeueOutputBuffer(info, 5000);
                if (oi == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                    MediaFormat of = dec.getOutputFormat();
                    if (of.containsKey(MediaFormat.KEY_SAMPLE_RATE)) rate = of.getInteger(MediaFormat.KEY_SAMPLE_RATE);
                    if (of.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) ch = of.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
                    if (of.containsKey("pcm-encoding")) enc = of.getInteger("pcm-encoding");
                } else if (oi >= 0) {
                    ByteBuffer ob = dec.getOutputBuffer(oi);
                    if (ob != null && info.size > 0) {
                        ob.position(info.offset); ob.limit(info.offset + info.size);
                        ByteBuffer le = ob.slice().order(ByteOrder.nativeOrder());
                        int bytesPer = enc == AudioFormat.ENCODING_PCM_FLOAT ? 4 : 2;
                        int count = info.size / bytesPer / Math.max(1, ch);
                        if (n + count * 2 > src.length) {
                            int cap = src.length; while (n + count * 2 > cap) cap *= 2;
                            float[] g = new float[cap]; System.arraycopy(src, 0, g, 0, n); src = g;
                        }
                        for (int i = 0; i < count; i++) {
                            float l, r;
                            if (enc == AudioFormat.ENCODING_PCM_FLOAT) {
                                l = le.getFloat((i * ch) * 4); r = ch > 1 ? le.getFloat((i * ch + 1) * 4) : l;
                            } else {
                                l = le.getShort((i * ch) * 2) / 32768f; r = ch > 1 ? le.getShort((i * ch + 1) * 2) / 32768f : l;
                            }
                            src[n++] = l; src[n++] = r;
                        }
                    }
                    dec.releaseOutputBuffer(oi, false);
                    if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) outDone = true;
                }
            }
            int srcFrames = n / 2;
            if (srcFrames < 2) return false;
            double step = rate / (double) RATE;
            for (int o = 0; o < outFrames; o++) {
                double sp = (o * step) % srcFrames;
                int a = (int) sp; int b = a + 1 >= srcFrames ? 0 : a + 1; float fr = (float) (sp - a);
                mix[o * 2] += src[a * 2] * (1 - fr) + src[b * 2] * fr;
                mix[o * 2 + 1] += src[a * 2 + 1] * (1 - fr) + src[b * 2 + 1] * fr;
            }
            L.i("audio source " + rate + "Hz x" + ch + " enc " + enc + ", " + srcFrames + " frames");
            return true;
        } finally {
            try { if (dec != null) { dec.stop(); dec.release(); } } catch (Throwable ignored) { }
            try { ex.release(); } catch (Throwable ignored) { }
        }
    }

    private void encode(float[] mix, int frames, float gain) throws Exception {
        MediaFormat f = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, RATE, 2);
        f.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC);
        f.setInteger(MediaFormat.KEY_BIT_RATE, 192000);
        f.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16384);
        MediaCodec enc = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC);
        try {
            enc.configure(f, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
            enc.start();
            MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
            int pos = 0; boolean inDone = false, outDone = false;
            long deadline = System.currentTimeMillis() + 120000;
            while (!outDone && System.currentTimeMillis() < deadline) {
                if (!inDone) {
                    int ii = enc.dequeueInputBuffer(5000);
                    if (ii >= 0) {
                        ByteBuffer b = enc.getInputBuffer(ii);
                        b.clear();
                        int cnt = Math.min(1024, Math.min(frames - pos, b.capacity() / 4));
                        long pts = pos * 1000000L / RATE;
                        if (cnt <= 0) { enc.queueInputBuffer(ii, 0, 0, pts, MediaCodec.BUFFER_FLAG_END_OF_STREAM); inDone = true; }
                        else {
                            ByteBuffer le = b.order(ByteOrder.LITTLE_ENDIAN);
                            for (int i = 0; i < cnt * 2; i++) {
                                float v = mix[pos * 2 + i] * gain; if (v > 1f) v = 1f; else if (v < -1f) v = -1f;
                                le.putShort((short) Math.round(v * 32767f));
                            }
                            enc.queueInputBuffer(ii, 0, cnt * 4, pts, 0);
                            pos += cnt;
                        }
                    }
                }
                int oi = enc.dequeueOutputBuffer(info, 5000);
                if (oi == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) format = enc.getOutputFormat();
                else if (oi >= 0) {
                    if ((info.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) == 0 && info.size > 0) {
                        ByteBuffer ob = enc.getOutputBuffer(oi);
                        Sample s = new Sample(); s.data = new byte[info.size];
                        ob.position(info.offset); ob.get(s.data, 0, info.size);
                        s.pts = info.presentationTimeUs; s.flags = info.flags & ~MediaCodec.BUFFER_FLAG_END_OF_STREAM;
                        samples.add(s);
                    }
                    enc.releaseOutputBuffer(oi, false);
                    if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) outDone = true;
                }
            }
        } finally {
            try { enc.stop(); } catch (Throwable ignored) { }
            enc.release();
        }
    }
}
