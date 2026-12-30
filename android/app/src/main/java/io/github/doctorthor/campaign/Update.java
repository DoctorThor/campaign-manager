package io.github.doctorthor.campaign;

import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.os.Build;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;

/**
 * Newer versions of this app. One is downloaded while the app is open and installed after it has been left for a
 * minute, because installing closes the app. Android itself refuses a file that is not signed with this app's key.
 */
public class Update extends JobService {
    static final int JOB = 7;

    private static File file(Context c) { return new File(c.getFilesDir(), "update.apk"); }
    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("update", MODE_PRIVATE); }

    /** Whether Android lets an app update itself without asking each time. If it asked in spite of that, this version stops trying. */
    static boolean quiet(Context c) { return Build.VERSION.SDK_INT >= 31 && prefs(c).getInt("asks", 0) != BuildConfig.VERSION_CODE; }

    /** The downloaded file, if it is whole and newer than this copy. Anything else is removed. */
    private static synchronized File ready(Context c) {
        File f = file(c);
        if (!f.exists()) return null;
        PackageInfo p = c.getPackageManager().getPackageArchiveInfo(f.getPath(), 0);
        if (p != null && c.getPackageName().equals(p.packageName) && p.getLongVersionCode() > BuildConfig.VERSION_CODE) return f;
        f.delete();
        return null;
    }

    static void get(Context c, String url) throws IOException {
        if (!url.startsWith(MainActivity.releases) || url.contains("..")) throw new IOException("refused");
        if (url.equals(prefs(c).getString("url", null)) && ready(c) != null) return;
        File part = new File(c.getCacheDir(), "update.part");
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        try {
            h.setConnectTimeout(15000);
            h.setReadTimeout(30000);
            if (h.getResponseCode() != 200) throw new IOException("offline");
            long size = h.getContentLengthLong();
            try (InputStream in = h.getInputStream()) { Files.copy(in, part.toPath(), StandardCopyOption.REPLACE_EXISTING); }
            if (size >= 0 && part.length() != size) throw new IOException("offline");
            synchronized (Update.class) { Files.move(part.toPath(), file(c).toPath(), StandardCopyOption.REPLACE_EXISTING); }
        } finally { h.disconnect(); part.delete(); }
        if (ready(c) == null) throw new IOException("damaged");
        prefs(c).edit().putString("url", url).apply();
        if (MainActivity.shown == null) soon(c); // left while it was downloading
    }

    /** Hands the file to Android. The answer comes to Result, and a success closes the app. */
    static synchronized boolean install(Context c) throws IOException {
        File f = ready(c);
        if (f == null || RecService.live != null || !c.getPackageManager().canRequestPackageInstalls()) return false;
        PackageInstaller all = c.getPackageManager().getPackageInstaller();
        for (PackageInstaller.SessionInfo old : all.getMySessions()) try { all.abandonSession(old.getSessionId()); } catch (RuntimeException e) { /* already gone */ }
        PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        p.setAppPackageName(c.getPackageName());
        p.setSize(f.length());
        if (Build.VERSION.SDK_INT >= 31) p.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        int id = all.createSession(p);
        try (PackageInstaller.Session s = all.openSession(id)) {
            try (OutputStream o = s.openWrite("app", 0, f.length())) { Files.copy(f.toPath(), o); s.fsync(o); }
            Intent back = new Intent(c, Result.class).setPackage(c.getPackageName());
            s.commit(PendingIntent.getBroadcast(c, id, back, PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0)).getIntentSender()); // Android writes the answer into it
        } catch (IOException | RuntimeException e) { try { all.abandonSession(id); } catch (RuntimeException gone) { /* already gone */ } throw e; }
        return true;
    }

    // ---- once the app has been left

    static void soon(Context c) {
        if (quiet(c) && file(c).exists()) c.getSystemService(JobScheduler.class).schedule(new JobInfo.Builder(JOB, new ComponentName(c, Update.class)).setMinimumLatency(60_000).build());
    }
    static void wait(Context c) { c.getSystemService(JobScheduler.class).cancel(JOB); }

    @Override public boolean onStartJob(JobParameters p) {
        if (MainActivity.shown != null) return false;
        new Thread(() -> {
            try { install(this); } catch (IOException | RuntimeException e) { /* tried again the next time the app is left */ }
            jobFinished(p, false);
        }).start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters p) { return false; }

    public static class Result extends BroadcastReceiver {
        @Override public void onReceive(Context c, Intent i) {
            int s = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            if (s == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                if (Build.VERSION.SDK_INT >= 31) prefs(c).edit().putInt("asks", BuildConfig.VERSION_CODE).apply();
                MainActivity a = MainActivity.shown;
                Intent ask = i.getParcelableExtra(Intent.EXTRA_INTENT);
                if (a != null && ask != null) a.startActivity(ask); // only while the app is in front. Otherwise it offers the update when it is next opened
            } else if (s == PackageInstaller.STATUS_FAILURE_CONFLICT || s == PackageInstaller.STATUS_FAILURE_INVALID || s == PackageInstaller.STATUS_FAILURE_INCOMPATIBLE) file(c).delete();
        }
    }
}
