package io.github.doctorthor.campaign;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.SecureRandom;

/** What has been recorded and not yet taken in by the screens. Each part is ID.ogg beside ID.json; marked moments are lines in marks.log. */
final class Tape {
    static final Object LOCK = new Object();
    static volatile String open; // the part being written now

    static File dir(Context c) {
        File d = new File(c.getFilesDir(), "rec");
        d.mkdirs();
        return d;
    }

    static String id() { // the same shape as the ids the screens make
        byte[] b = new byte[12];
        new SecureRandom().nextBytes(b);
        StringBuilder s = new StringBuilder();
        for (byte x : b) s.append("abcdefghijklmnopqrstuvwxyz234567".charAt(x & 31));
        return s.toString();
    }

    static File sound(Context c, String id) { return id.matches("[a-z0-9]{4,40}") ? new File(dir(c), id + ".ogg") : null; }

    static void note(Context c, String id, JSONObject o) throws IOException {
        File f = new File(dir(c), id + ".json"), t = new File(dir(c), id + ".tmp");
        try (FileOutputStream s = new FileOutputStream(t)) { s.write(o.toString().getBytes(StandardCharsets.UTF_8)); s.getFD().sync(); }
        if (!t.renameTo(f)) throw new IOException("rename");
    }

    static String pending(Context c) throws JSONException {
        JSONArray parts = new JSONArray(), marks = new JSONArray();
        File[] l = dir(c).listFiles((d, n) -> n.endsWith(".json"));
        if (l != null) for (File f : l) {
            String id = f.getName().replace(".json", "");
            if (id.equals(open)) continue;
            try {
                JSONObject o = new JSONObject(read(f));
                long ms = Ogg.mend(new File(dir(c), id + ".ogg"));
                if (ms > 0) parts.put(o.put("id", id).put("dur", ms)); else drop(c, id);
            } catch (IOException | JSONException e) { // no sound was ever written, or nothing says where it belongs
                if (!new File(dir(c), id + ".ogg").exists()) f.delete();
            }
        }
        synchronized (LOCK) {
            File f = new File(dir(c), "marks.log");
            if (f.exists()) try { for (String s : read(f).split("\n")) if (!s.isEmpty()) try { marks.put(new JSONObject(s)); } catch (JSONException e) { /* cut off mid-line */ } } catch (IOException e) { /* read again next time */ }
        }
        return new JSONObject().put("parts", parts).put("marks", marks).toString();
    }

    static void drop(Context c, String id) {
        File f = sound(c, id);
        if (f == null || id.equals(open)) return;
        f.delete();
        new File(dir(c), id + ".json").delete();
    }

    static void mark(Context c, String sess, long ms) throws IOException, JSONException {
        synchronized (LOCK) {
            try (FileOutputStream o = new FileOutputStream(new File(dir(c), "marks.log"), true)) {
                o.write((new JSONObject().put("id", id()).put("sess", sess).put("t", ms) + "\n").getBytes(StandardCharsets.UTF_8));
                o.getFD().sync();
            }
        }
    }

    static void dropMarks(Context c, JSONArray ids) throws IOException {
        synchronized (LOCK) {
            File f = new File(dir(c), "marks.log");
            if (!f.exists()) return;
            StringBuilder left = new StringBuilder();
            for (String s : read(f).split("\n")) {
                boolean gone = s.isEmpty();
                for (int i = 0; i < ids.length() && !gone; i++) gone = s.contains("\"id\":\"" + ids.optString(i) + "\"");
                if (!gone) left.append(s).append('\n');
            }
            if (left.length() == 0) f.delete(); else Files.write(f.toPath(), left.toString().getBytes(StandardCharsets.UTF_8));
        }
    }

    private static String read(File f) throws IOException { return new String(Files.readAllBytes(f.toPath()), StandardCharsets.UTF_8); }
}
