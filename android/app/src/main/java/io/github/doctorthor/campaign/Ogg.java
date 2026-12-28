package io.github.doctorthor.campaign;

import java.io.Closeable;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.RandomAccessFile;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;

/** Writes Opus sound as an Ogg file, one page a second, so a file that is cut off still plays up to its last second. */
final class Ogg implements Closeable {
    static final int RATE = 48000, SKIP = 312;
    private static final int[] CRC = new int[256];
    static {
        for (int i = 0; i < 256; i++) {
            int r = i << 24;
            for (int j = 0; j < 8; j++) r = (r << 1) ^ (r < 0 ? 0x04c11db7 : 0);
            CRC[i] = r;
        }
    }

    private final FileOutputStream out;
    private final int serial;
    private final byte[] laces = new byte[255], body = new byte[255 * 255];
    private int nLaces, nBody, pages, sinceSync;
    private long pageStart;
    long samples; // sound taken in so far, 48 a millisecond

    Ogg(File f, int serial) throws IOException {
        out = new FileOutputStream(f);
        this.serial = serial;
        ByteBuffer h = ByteBuffer.allocate(19).order(ByteOrder.LITTLE_ENDIAN);
        h.put("OpusHead".getBytes(StandardCharsets.US_ASCII)).put((byte) 1).put((byte) 1).putShort((short) SKIP).putInt(RATE).putShort((short) 0).put((byte) 0);
        add(h.array(), 19);
        page(2);
        byte[] who = "Campaign Manager".getBytes(StandardCharsets.US_ASCII);
        ByteBuffer t = ByteBuffer.allocate(16 + who.length).order(ByteOrder.LITTLE_ENDIAN);
        t.put("OpusTags".getBytes(StandardCharsets.US_ASCII)).putInt(who.length).put(who).putInt(0);
        add(t.array(), t.capacity());
        page(0);
    }

    void packet(byte[] p, int len) throws IOException {
        if (nLaces + len / 255 + 1 > 255) flush();
        add(p, len);
        samples += length(p, len);
        if (samples - pageStart >= RATE) flush();
    }

    private void add(byte[] p, int len) {
        System.arraycopy(p, 0, body, nBody, len);
        nBody += len;
        for (int n = len; ; n -= 255) {
            laces[nLaces++] = (byte) Math.min(n, 255);
            if (n < 255) break;
        }
    }

    private void flush() throws IOException {
        if (nLaces > 0) page(0);
        if (++sinceSync >= 4) { out.getFD().sync(); sinceSync = 0; }
    }

    private void page(int flags) throws IOException {
        ByteBuffer b = ByteBuffer.allocate(27 + nLaces + nBody).order(ByteOrder.LITTLE_ENDIAN);
        b.put("OggS".getBytes(StandardCharsets.US_ASCII)).put((byte) 0).put((byte) flags).putLong(samples).putInt(serial).putInt(pages++).putInt(0).put((byte) nLaces).put(laces, 0, nLaces).put(body, 0, nBody);
        b.putInt(22, crc(b.array(), 0, b.capacity()));
        out.write(b.array());
        nLaces = nBody = 0;
        pageStart = samples;
    }

    @Override public void close() throws IOException {
        try { page(4); out.getFD().sync(); } finally { out.close(); }
    }

    private static int crc(byte[] b, int from, int to) {
        int c = 0;
        for (int i = from; i < to; i++) c = (c << 8) ^ CRC[((c >>> 24) ^ b[i]) & 255];
        return c;
    }

    /** How many samples an Opus packet holds, read from its first bytes (RFC 6716, section 3.1). */
    static int length(byte[] p, int len) {
        if (len < 1) return 0;
        int c = (p[0] & 255) >> 3, one = c < 12 ? new int[] {480, 960, 1920, 2880}[c & 3] : c < 16 ? ((c & 1) == 0 ? 480 : 960) : 120 << (c & 3), k = p[0] & 3;
        return one * (k == 0 ? 1 : k < 3 ? 2 : len > 1 ? p[1] & 63 : 0);
    }

    /** Cuts a half-written last page off and returns the length in milliseconds. */
    static long mend(File f) throws IOException {
        try (RandomAccessFile r = new RandomAccessFile(f, "rw")) {
            long at = 0, size = r.length(), last = 0;
            byte[] h = new byte[27], l = new byte[255];
            while (at + 27 <= size) {
                r.seek(at);
                r.readFully(h);
                int n = h[26] & 255, body = 0;
                if (h[0] != 'O' || h[1] != 'g' || h[2] != 'g' || h[3] != 'S' || at + 27 + n > size) break;
                r.readFully(l, 0, n);
                for (int i = 0; i < n; i++) body += l[i] & 255;
                if (at + 27 + n + body > size) break;
                byte[] all = new byte[27 + n + body];
                r.seek(at);
                r.readFully(all);
                ByteBuffer b = ByteBuffer.wrap(all).order(ByteOrder.LITTLE_ENDIAN);
                int want = b.getInt(22);
                b.putInt(22, 0);
                if (crc(all, 0, all.length) != want) break;
                last = b.getLong(6);
                at += all.length;
            }
            if (at < size) r.setLength(at);
            return last * 1000 / RATE;
        }
    }
}
