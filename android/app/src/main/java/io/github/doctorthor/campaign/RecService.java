package io.github.doctorthor.campaign;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.graphics.drawable.Icon;
import android.media.AudioDeviceInfo;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioRecord;
import android.media.AudioRecordingConfiguration;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaFormat;
import android.media.MediaRecorder;
import android.media.audiofx.AutomaticGainControl;
import android.media.audiofx.NoiseSuppressor;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.Process;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.List;
import java.util.function.Consumer;

/** The session recorder. It keeps going with the screen off, in other apps, and when the app is swiped away. */
public class RecService extends Service {
    static final int RATE = Ogg.RATE, FRAME = RATE / 50;
    static final long PART = 10 * 60 * RATE; // ten minutes
    static final String MUTED = "Another app, a call or the microphone switch has silenced the recording.";

    // Read by the screens at any time, also after recording has ended
    static volatile boolean on, paused;
    static volatile String sess = "", warn = "";
    static volatile long ms;
    static volatile float level;
    static volatile int seq; // goes up when a part or a marked moment is ready to be taken in
    static volatile Consumer<String> started; // told null once sound is coming in, or why it is not
    static volatile RecService live;

    static String state() {
        try { return new JSONObject().put("on", on).put("paused", paused).put("sess", sess).put("warn", warn).put("ms", ms).put("level", level).put("seq", seq).toString(); }
        catch (JSONException e) { return "{}"; }
    }

    private volatile boolean stopping;
    private boolean failed;
    private Thread worker;
    private PowerManager.WakeLock awake;

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public int onStartCommand(Intent i, int flags, int id) {
        String a = i == null ? "" : String.valueOf(i.getAction());
        switch (a) {
            case "start": begin(i); break;
            case "pause": pause(!paused); break;
            case "mark": mark(); break;
            case "stop": stopping = true; break;
        }
        if (worker == null) stopSelf();
        return START_NOT_STICKY;
    }

    private void begin(Intent i) {
        if (worker != null) { tell("busy"); return; }
        NotificationChannel c = new NotificationChannel("rec", "Session recording", NotificationManager.IMPORTANCE_LOW);
        c.setDescription("Shows while a session is being recorded");
        getSystemService(NotificationManager.class).createNotificationChannel(c);
        paused = false; warn = ""; level = 0; sess = String.valueOf(i.getStringExtra("sess")); ms = i.getLongExtra("base", 0);
        try {
            if (Build.VERSION.SDK_INT >= 30) startForeground(1, notice(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE); else startForeground(1, notice());
        } catch (RuntimeException e) { tell("denied"); return; }
        live = this;
        on = true;
        Widget.refresh(this);
        awake = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "campaign:recording");
        awake.acquire(24 * 3600_000L);
        long base = i.getLongExtra("base", 0);
        int bits = i.getIntExtra("bits", 32000);
        String mic = i.getStringExtra("mic");
        boolean clean = i.getBooleanExtra("clean", false);
        worker = new Thread(() -> {
            Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO);
            try { record(base, bits, mic, clean); }
            catch (IOException e) { fail("space", "This device is out of storage, so recording stopped. What you had is saved."); }
            catch (RuntimeException e) { fail("failed", "The microphone stopped working, so recording stopped. What you had is saved."); }
            on = false; level = 0; live = null;
            Widget.refresh(this);
            tell(failed ? "failed" : null);
            if (awake.isHeld()) awake.release();
            stopForeground(STOP_FOREGROUND_REMOVE);
            stopSelf();
        }, "recorder");
        worker.start();
    }

    private void fail(String why, String text) { failed = true; warn = text; tell(why); }
    private static void tell(String why) { Consumer<String> f = started; started = null; if (f != null) f.accept(why); }

    void pause(boolean p) { if (!on) return; paused = p; if (p) level = 0; show(); }
    void mark() { if (on) try { Tape.mark(this, sess, ms); seq++; } catch (IOException | JSONException e) { warn = "That moment could not be saved."; } }
    void end() { stopping = true; }
    void finish() throws InterruptedException { stopping = true; Thread w = worker; if (w != null) w.join(8000); }

    // ---- sound in, Opus out

    private AudioRecord open(String mic, boolean clean) {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) throw new SecurityException();
        int min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
        @SuppressLint("MissingPermission") AudioRecord r = new AudioRecord.Builder().setAudioSource(MediaRecorder.AudioSource.MIC)
            .setAudioFormat(new AudioFormat.Builder().setSampleRate(RATE).setChannelMask(AudioFormat.CHANNEL_IN_MONO).setEncoding(AudioFormat.ENCODING_PCM_16BIT).build())
            .setBufferSizeInBytes(Math.max(min * 2, RATE * 2 * 2)).build(); // two seconds, so a busy moment loses nothing
        if (mic != null && !mic.isEmpty()) for (AudioDeviceInfo d : mics(this)) if (key(d).equals(mic)) r.setPreferredDevice(d);
        if (clean && NoiseSuppressor.isAvailable()) { NoiseSuppressor n = NoiseSuppressor.create(r.getAudioSessionId()); if (n != null) n.setEnabled(true); }
        if (AutomaticGainControl.isAvailable()) { AutomaticGainControl g = AutomaticGainControl.create(r.getAudioSessionId()); if (g != null) g.setEnabled(true); }
        r.registerAudioRecordingCallback(getMainExecutor(), new AudioManager.AudioRecordingCallback() {
            @Override public void onRecordingConfigChanged(List<AudioRecordingConfiguration> l) {
                int me = r.getAudioSessionId();
                for (AudioRecordingConfiguration c : l) if (c.getClientAudioSessionId() == me) { String was = warn; if (c.isClientSilenced()) warn = MUTED; else if (MUTED.equals(warn)) warn = ""; if (!was.equals(warn)) Widget.refresh(RecService.this); }
            }
        });
        return r;
    }

    private Ogg out;
    private String part;
    private JSONObject about;
    private long partAt; // on the session's own timeline

    private void newPart(long at) throws IOException {
        closePart();
        String id = Tape.id();
        try { about = new JSONObject().put("sess", sess).put("t0", at).put("at", System.currentTimeMillis()); } catch (JSONException e) { throw new IOException(e); }
        Tape.open = id;
        Tape.note(this, id, about);
        part = id;
        partAt = at;
        out = new Ogg(new File(Tape.dir(this), id + ".ogg"), id.hashCode());
    }

    private void closePart() throws IOException {
        if (out == null) return;
        Ogg o = out;
        out = null;
        try { o.close(); Tape.note(this, part, about.put("whole", true)); } catch (JSONException e) { throw new IOException(e); }
        finally { Tape.open = null; seq++; }
    }

    private void record(long base, int bits, String mic, boolean clean) throws IOException {
        MediaCodec enc = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_OPUS);
        MediaFormat f = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_OPUS, RATE, 1);
        f.setInteger(MediaFormat.KEY_BIT_RATE, bits);
        f.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, FRAME * 2);
        AudioRecord r = null;
        try {
            enc.configure(f, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
            enc.start();
            r = open(mic, clean);
            short[] pcm = new short[FRAME];
            long taken = 0;
            boolean running = false;
            int bad = 0;
            newPart(base);
            while (!stopping) {
                if (paused) {
                    if (running) { r.stop(); running = false; }
                    sleep(40);
                    continue;
                }
                if (!running) { r.startRecording(); running = r.getRecordingState() == AudioRecord.RECORDSTATE_RECORDING; }
                int n = running ? r.read(pcm, 0, FRAME) : -1;
                if (n <= 0) { // the sound system restarted, or the microphone went away: try again for five seconds
                    if (++bad > 10) throw new IllegalStateException("no sound");
                    r.release(); running = false; sleep(500); r = open(taken == 0 ? mic : null, clean);
                    continue;
                }
                bad = 0;
                if (taken == 0) { tell(null); Widget.refresh(this); } // the clock starts with the sound
                double sum = 0;
                for (int i = 0; i < n; i++) sum += (double) pcm[i] * pcm[i];
                level = (float) Math.min(1, Math.sqrt(sum / n) / 8192);
                feed(enc, pcm, n, taken, false);
                taken += n;
                ms = base + taken * 1000 / RATE;
                drain(enc, false);
                if (out.samples >= PART) newPart(partAt + out.samples * 1000 / RATE);
            }
            feed(enc, pcm, 0, taken, true);
            drain(enc, true);
        } finally {
            if (r != null) r.release();
            enc.release();
            closePart();
        }
    }

    private void feed(MediaCodec enc, short[] pcm, int n, long at, boolean end) throws IOException {
        int i;
        while ((i = enc.dequeueInputBuffer(20_000)) < 0) drain(enc, false);
        ByteBuffer b = enc.getInputBuffer(i);
        b.clear();
        b.order(ByteOrder.nativeOrder()).asShortBuffer().put(pcm, 0, n);
        enc.queueInputBuffer(i, 0, n * 2, at * 1_000_000 / RATE, end ? MediaCodec.BUFFER_FLAG_END_OF_STREAM : 0);
    }

    private final MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
    private byte[] packet = new byte[4096];
    private void drain(MediaCodec enc, boolean toEnd) throws IOException {
        for (int idle = 0; ; ) {
            int i = enc.dequeueOutputBuffer(info, toEnd ? 20_000 : 0);
            if (i == MediaCodec.INFO_TRY_AGAIN_LATER) { if (!toEnd || ++idle > 50) return; continue; }
            if (i < 0) continue;
            if (info.size > 0 && (info.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) == 0) {
                if (packet.length < info.size) packet = new byte[info.size];
                ByteBuffer b = enc.getOutputBuffer(i);
                b.position(info.offset);
                b.get(packet, 0, info.size);
                out.packet(packet, info.size);
            }
            enc.releaseOutputBuffer(i, false);
            if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) return;
        }
    }

    private static void sleep(long n) { try { Thread.sleep(n); } catch (InterruptedException e) { Thread.currentThread().interrupt(); } }

    // ---- microphones a recording can come from

    static AudioDeviceInfo[] mics(Context c) {
        AudioDeviceInfo[] all = c.getSystemService(AudioManager.class).getDevices(AudioManager.GET_DEVICES_INPUTS);
        return java.util.Arrays.stream(all).filter(d -> !name(d).isEmpty()).toArray(AudioDeviceInfo[]::new);
    }
    static String key(AudioDeviceInfo d) { return d.getType() + ":" + d.getProductName() + ":" + d.getAddress(); }
    static String name(AudioDeviceInfo d) {
        switch (d.getType()) {
            case AudioDeviceInfo.TYPE_BUILTIN_MIC: return "back".equals(d.getAddress()) ? "Built-in, back" : "Built-in";
            case AudioDeviceInfo.TYPE_WIRED_HEADSET: return "Wired headset";
            case AudioDeviceInfo.TYPE_USB_DEVICE: case AudioDeviceInfo.TYPE_USB_HEADSET: case AudioDeviceInfo.TYPE_USB_ACCESSORY: return "USB, " + d.getProductName();
            default: return "";
        }
    }

    // ---- the notification, which also works from the lock screen

    private PendingIntent press(String action) { return PendingIntent.getService(this, action.hashCode(), new Intent(this, RecService.class).setAction(action), PendingIntent.FLAG_IMMUTABLE); }
    private Notification notice() {
        Icon die = Icon.createWithResource(this, R.drawable.die);
        Notification.Builder b = new Notification.Builder(this, "rec").setSmallIcon(die).setColor(0xffc8281a).setOngoing(true).setOnlyAlertOnce(true).setVisibility(Notification.VISIBILITY_PUBLIC)
            .setCategory(Notification.CATEGORY_SERVICE).setContentTitle(paused ? "Session recording paused" : "Recording the session").setUsesChronometer(!paused).setShowWhen(!paused).setWhen(System.currentTimeMillis() - ms)
            .setContentIntent(PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE))
            .addAction(new Notification.Action.Builder(die, "Mark moment", press("mark")).build())
            .addAction(new Notification.Action.Builder(die, paused ? "Resume" : "Pause", press("pause")).build())
            .addAction(new Notification.Action.Builder(die, "Stop", press("stop")).build());
        if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        return b.build();
    }
    private void show() { getSystemService(NotificationManager.class).notify(1, notice()); Widget.refresh(this); }
}
