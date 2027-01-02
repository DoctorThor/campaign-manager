package io.github.doctorthor.campaign;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ComponentName;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Color;
import android.graphics.Insets;
import android.media.AudioDeviceInfo;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.inputmethod.InputMethodManager;
import android.webkit.JavascriptInterface;
import android.webkit.MimeTypeMap;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;
import android.window.OnBackInvokedDispatcher;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicReference;

/** Shows the app's screens, which are packed inside it, and does for them what a web page cannot. */
public class MainActivity extends Activity {
    // A name Google reserves for files inside apps. Everything written in the app is stored under it, so it must never change.
    static final String HOST = "appassets.androidplatform.net", HOME = "https://" + HOST + "/index.html";
    static final int NEEDS_WEBVIEW = 123; // the first with every feature the screens use
    static final Map<String, String> TYPES = Map.of("html", "text/html", "css", "text/css", "js", "text/javascript", "json", "application/json", "svg", "image/svg+xml", "png", "image/png", "woff2", "font/woff2", "wasm", "application/wasm");

    private WebView web;
    private View above, below;
    private final ExecutorService jobs = Executors.newSingleThreadExecutor(), net = Executors.newSingleThreadExecutor();
    private ConnectivityManager.NetworkCallback watch;
    private ValueCallback<Uri[]> choosing;
    private Uri shot;
    private Runnable afterAsk;
    private final AtomicReference<String> asked = new AtomicReference<>(""); // what a tap on the widget wants, until the screens take it
    static volatile MainActivity shown; // while it is on screen
    static String releases = "https://github.com/DoctorThor/campaign-manager/releases/download/";
    private String ddb = "https://character-service.dndbeyond.com/character/v5/character/";

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (BuildConfig.DEBUG && getIntent().getStringExtra("ddb") != null) ddb = getIntent().getStringExtra("ddb");
        if (BuildConfig.DEBUG && getIntent().getStringExtra("releases") != null) releases = getIntent().getStringExtra("releases");
        if (b == null && (getIntent().getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0) ask(getIntent()); // coming back from the recent apps is not a new tap
        Widget.refresh(this);
        CalWidget.refresh(this);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        above = new View(this);
        below = new View(this);
        web = new WebView(this);
        box.addView(above, new LinearLayout.LayoutParams(-1, 0));
        box.addView(web, new LinearLayout.LayoutParams(-1, 0, 1));
        box.addView(below, new LinearLayout.LayoutParams(-1, 0));
        setContentView(box);
        bars(getColor(R.color.night), getColor(R.color.night));
        if (Build.VERSION.SDK_INT >= 30) { // draw behind the system bars, and make room for them and for the keyboard
            getWindow().setDecorFitsSystemWindows(false);
            box.setOnApplyWindowInsetsListener((v, w) -> {
                Insets i = w.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                height(above, i.top);
                height(below, i.bottom);
                box.setPadding(i.left, 0, i.right, 0);
                return WindowInsets.CONSUMED;
            });
        }
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        screens();
    }
    private static void height(View v, int h) { if (v.getLayoutParams().height != h) { v.getLayoutParams().height = h; v.requestLayout(); } }

    @SuppressLint("SetJavaScriptEnabled")
    private void screens() {
        if (BuildConfig.DEBUG) WebView.setWebContentsDebuggingEnabled(true);
        web.setBackgroundColor(getColor(R.color.night));
        WebSettings s = web.getSettings();
        PackageInfo p = WebView.getCurrentWebViewPackage();
        int v = 0;
        try { v = Integer.parseInt(p.versionName.split("\\.")[0]); } catch (RuntimeException e) { /* an unusual build: let it try */ }
        web.setWebViewClient(new Client());
        if (v > 0 && v < NEEDS_WEBVIEW) {
            web.loadData("<meta name=viewport content='width=device-width'><body style='background:%230b2029;color:%23e6f1f5;font:18px/1.5 sans-serif;padding:24px'><h1>One update needed</h1><p>Campaign Manager needs a newer Android System WebView, the part of Android that draws its screens.</p><p><a style='color:%2362bfe8' href='https://play.google.com/store/apps/details?id=" + p.packageName + "'>Update it in the Play Store</a>, then open Campaign Manager again.</p>", "text/html", "utf-8");
            return;
        }
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setUseWideViewPort(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        web.addJavascriptInterface(new Bridge(), "Native");
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView w, ValueCallback<Uri[]> cb, FileChooserParams f) { choose(cb, f); return true; }
        });
        ConnectivityManager m = getSystemService(ConnectivityManager.class);
        NetworkCapabilities c = m.getNetworkCapabilities(m.getActiveNetwork());
        web.setNetworkAvailable(c != null);
        watch = new ConnectivityManager.NetworkCallback() {
            @Override public void onAvailable(Network n) { runOnUiThread(() -> { if (web != null) web.setNetworkAvailable(true); }); }
            @Override public void onLost(Network n) { runOnUiThread(() -> { if (web != null) web.setNetworkAvailable(false); }); }
        };
        m.registerDefaultNetworkCallback(watch);
        web.loadUrl(HOME);
    }

    @Override protected void onStart() { super.onStart(); shown = this; Update.wait(this); }
    @Override protected void onStop() { if (shown == this) shown = null; if (choosing == null && !isChangingConfigurations()) Update.soon(this); super.onStop(); }

    @Override protected void onDestroy() {
        if (watch != null) getSystemService(ConnectivityManager.class).unregisterNetworkCallback(watch);
        ((LinearLayout) web.getParent()).removeView(web);
        web.destroy();
        web = null;
        jobs.shutdown();
        net.shutdown();
        super.onDestroy();
    }

    // ---- taps on the widget

    private void ask(Intent i) { if (i.getComponent() != null && Widget.FROM.equals(i.getComponent().getClassName()) && i.getStringExtra("go") != null) asked.set(i.getStringExtra("go")); }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); ask(i); if (web != null) web.evaluateJavascript("self.asked && asked()", null); }

    private void keyboard(int tries) { // a page may not raise it itself without a touch, and the window may still be opening
        if (web == null || tries <= 0) return;
        boolean asked = web.hasWindowFocus() && web.requestFocus() && getSystemService(InputMethodManager.class).showSoftInput(web, 0);
        if (asked && Build.VERSION.SDK_INT < 30) return;
        web.postDelayed(() -> { if (!keyboardUp()) keyboard(tries - (asked ? 4 : 1)); }, asked ? 700 : 150); // Android can say yes and still drop it while the window settles
    }
    private boolean keyboardUp() {
        if (Build.VERSION.SDK_INT < 30 || web == null) return false;
        WindowInsets w = web.getRootWindowInsets();
        return w != null && w.isVisible(WindowInsets.Type.ime());
    }

    // ---- going back: close a dialog, then the previous page, then leave

    @SuppressLint("GestureBackNavigation") // newer versions are answered in onCreate
    @Override public void onBackPressed() { back(); } // Android 12 and older
    private void back() {
        web.evaluateJavascript("self.goingBack ? goingBack() : 'leave'", r -> {
            if ("\"leave\"".equals(r)) moveTaskToBack(true);
            else if ("\"back\"".equals(r)) { if (web.canGoBack()) web.goBack(); else web.evaluateJavascript("location.hash = 'home'", null); }
        });
    }

    // ---- serving the screens

    private final class Client extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest q) {
            Uri u = q.getUrl();
            if (!HOST.equals(u.getHost())) return null;
            String p = String.valueOf(u.getPath()).substring(1);
            try {
                if (p.matches("rec/[a-z0-9]{4,40}")) return give("audio/ogg", new FileInputStream(Tape.sound(MainActivity.this, p.substring(4))));
                if (p.matches("(index|side)\\.html|style\\.css|(js|data|fonts|icons|ocr)/[\\w.-]+")) return give(TYPES.getOrDefault(p.substring(p.lastIndexOf('.') + 1), "application/octet-stream"), getAssets().open(p));
            } catch (IOException e) { /* not found */ }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", Map.of(), new ByteArrayInputStream(new byte[0]));
        }
        private WebResourceResponse give(String type, InputStream in) { return new WebResourceResponse(type, type.startsWith("text") || type.endsWith("json") ? "utf-8" : null, 200, "OK", Map.of("Cache-Control", "no-store"), in); }

        @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest q) {
            Uri u = q.getUrl();
            if (HOST.equals(u.getHost()) && "https".equals(u.getScheme())) return false;
            outside(u);
            return true;
        }
        @Override public boolean onRenderProcessGone(WebView w, RenderProcessGoneDetail d) { recreate(); return true; } // Android took the memory back. Recording is not affected
    }
    private void outside(Uri u) { if ("https".equals(u.getScheme())) try { startActivity(new Intent(Intent.ACTION_VIEW, u).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (ActivityNotFoundException e) { /* no browser */ } }

    private void bars(int top, int bottom) {
        above.setBackgroundColor(top);
        below.setBackgroundColor(bottom);
        ((View) above.getParent()).setBackgroundColor(top);
        if (Build.VERSION.SDK_INT < 30) { getWindow().setStatusBarColor(top); getWindow().setNavigationBarColor(bottom); return; }
        int st = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS, nv = WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
        WindowInsetsController c = getWindow().getInsetsController();
        if (c != null) c.setSystemBarsAppearance((Color.luminance(top) > .4 ? st : 0) | (Color.luminance(bottom) > .4 ? nv : 0), st | nv);
    }

    // ---- choosing files

    private void choose(ValueCallback<Uri[]> cb, WebChromeClient.FileChooserParams f) {
        if (choosing != null) choosing.onReceiveValue(null);
        choosing = cb;
        if (f.isCaptureEnabled()) { // a photo of a book page, taken with the camera app of the phone
            shot = Shot.next(this); Intent i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, shot).addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION); i.setClipData(ClipData.newRawUri("", shot));
            try { startActivityForResult(i, 3); return; } catch (ActivityNotFoundException | SecurityException e) { shot = null; } // no camera: choose a picture instead
        }
        Set<String> types = new LinkedHashSet<>();
        for (String a : f.getAcceptTypes()) for (String t : a.split(",")) {
            t = t.trim();
            if (t.startsWith(".")) t = MimeTypeMap.getSingleton().getMimeTypeFromExtension(t.substring(1));
            types.add(t == null || t.isEmpty() ? "*/*" : t);
        }
        Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_ALLOW_MULTIPLE, f.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE);
        if (types.size() == 1 || types.contains("*/*")) i.setType(types.size() == 1 ? types.iterator().next() : "*/*"); else i.setType("*/*").putExtra(Intent.EXTRA_MIME_TYPES, types.toArray(new String[0]));
        try { startActivityForResult(i, 2); } catch (ActivityNotFoundException e) { choosing.onReceiveValue(null); choosing = null; }
    }
    @Override protected void onActivityResult(int code, int result, Intent d) {
        if (code == 3 && choosing != null) { choosing.onReceiveValue(result == RESULT_OK && shot != null && Shot.taken(this, shot) ? new Uri[] { shot } : null); choosing = null; shot = null; return; }
        if (code != 2 || choosing == null) return;
        List<Uri> l = new ArrayList<>();
        if (result == RESULT_OK && d != null) {
            ClipData c = d.getClipData();
            if (c != null) for (int i = 0; i < c.getItemCount(); i++) l.add(c.getItemAt(i).getUri());
            else if (d.getData() != null) l.add(d.getData());
        }
        l.removeIf(u -> !"content".equals(u.getScheme()));
        choosing.onReceiveValue(l.isEmpty() ? null : l.toArray(new Uri[0]));
        choosing = null;
    }

    // ---- what the screens can ask for (js/host.js)

    private final class Bridge {
        @JavascriptInterface public String state() { return RecService.state(); }
        @JavascriptInterface public String asked() { return asked.getAndSet(""); }
        @JavascriptInterface public String version() { return BuildConfig.VERSION_NAME; }
        @JavascriptInterface public void call(int id, String op, String arg) {
            (op.equals("ddb") || op.equals("deliver") || op.equals("getUpdate") ? net : jobs).execute(() -> {
                try {
                    if (op.equals("recStart")) runOnUiThread(() -> start(id, arg)); else reply(id, true, run(op, arg));
                } catch (Exception e) { reply(id, false, String.valueOf(e.getMessage())); }
            });
        }
    }
    private void reply(int id, boolean ok, String v) { runOnUiThread(() -> { if (web != null) web.evaluateJavascript("nativeReply(" + id + "," + ok + "," + (v == null ? "null" : JSONObject.quote(v)) + ")", null); }); }

    private String run(String op, String arg) throws Exception {
        RecService r = RecService.live;
        switch (op) {
            case "recPause": if (r != null) runOnUiThread(() -> r.pause(Boolean.parseBoolean(arg))); return null;
            case "recStop": if (r != null) r.finish(); return null;
            case "pending": return Tape.pending(this);
            case "drop": Tape.drop(this, arg); return null;
            case "dropMarks": Tape.dropMarks(this, new JSONArray(arg)); return null;
            case "mics": {
                JSONArray l = new JSONArray();
                for (AudioDeviceInfo d : RecService.mics(this)) l.put(new JSONObject().put("deviceId", RecService.key(d)).put("label", RecService.name(d)));
                return l.toString();
            }
            case "secretSet": Vault.set(this, new JSONArray(arg).isNull(0) ? null : new JSONArray(arg).getString(0)); return null;
            case "secretGet": return Vault.get(this);
            case "ddb": return character(arg);
            case "bars": { String[] c = arg.split(" "); runOnUiThread(() -> { if (web != null) bars(Color.parseColor(c[0]), Color.parseColor(c[1])); }); return null; }
            case "widget": Widget.tell(this, arg); return null;
            case "calWidget": CalWidget.tell(this, arg); return null;
            case "pinWidget": {
                AppWidgetManager m = AppWidgetManager.getInstance(this);
                if (m == null || !m.isRequestPinAppWidgetSupported() || !m.requestPinAppWidget(new ComponentName(this, arg.equals("calendar") ? CalWidget.class : Widget.class), null, null)) throw new IOException("unsupported");
                return null;
            }
            case "keyboard": runOnUiThread(() -> keyboard(12)); return null;
            case "outside": runOnUiThread(() -> outside(Uri.parse(arg))); return null;
            case "settings": runOnUiThread(() -> startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())))); return null;
            case "updates": return new JSONObject().put("can", getPackageManager().canRequestPackageInstalls()).put("quiet", Update.quiet(this)).toString();
            case "allowUpdates": runOnUiThread(() -> startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())))); return null;
            case "getUpdate": Update.get(this, arg); return null;
            case "installUpdate": if (!Update.install(this)) throw new IOException("not installed"); return null;
            case "fileStart": Files.deleteIfExists(draft().toPath()); return null;
            case "fileAdd": try (FileOutputStream o = new FileOutputStream(draft(), true)) { o.write(Base64.decode(arg, Base64.DEFAULT)); } return null;
            case "deliver": { JSONObject o = new JSONObject(arg); return Base64.encodeToString(deliver(o.getString("to"), o.getString("id"), o.optString("hello")), Base64.NO_WRAP); }
            case "fileEnd": keep(new JSONObject(arg)); return null;
            default: throw new IllegalArgumentException("refused");
        }
    }

    private void start(int id, String arg) {
        List<String> need = new ArrayList<>();
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) need.add(Manifest.permission.RECORD_AUDIO);
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) need.add(Manifest.permission.POST_NOTIFICATIONS);
        Runnable go = () -> {
            if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) { reply(id, false, "denied"); return; }
            try {
                JSONObject o = new JSONObject(arg);
                RecService.started = why -> reply(id, why == null, why);
                startForegroundService(new Intent(this, RecService.class).setAction("start").putExtra("sess", o.getString("sess")).putExtra("base", o.getLong("base")).putExtra("bits", o.optInt("bits", 32000)).putExtra("mic", o.optString("mic")).putExtra("clean", o.optBoolean("clean")));
            } catch (Exception e) { reply(id, false, "failed"); }
        };
        if (need.isEmpty()) go.run(); else { afterAsk = go; requestPermissions(need.toArray(new String[0]), 1); }
    }
    @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) { Runnable f = afterAsk; afterAsk = null; if (f != null) f.run(); }

    /** Reads one shared D&D Beyond character. It only reads, and sends nothing about you. */
    private String character(String id) throws Exception {
        if (!id.matches("\\d{1,12}")) throw new IllegalArgumentException("refused");
        String why;
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(ddb + id).openConnection();
            c.setConnectTimeout(15000);
            c.setReadTimeout(20000);
            c.setRequestProperty("Accept", "application/json");
            int s = c.getResponseCode();
            if (s == 200) {
                ByteArrayOutputStream o = new ByteArrayOutputStream();
                try (InputStream in = c.getInputStream()) { byte[] b = new byte[16384]; for (int n; (n = in.read(b)) > 0; ) { o.write(b, 0, n); if (o.size() > 20_000_000) throw new IOException("too large"); } }
                return o.toString(StandardCharsets.UTF_8.name());
            }
            why = s == 401 || s == 403 ? "private" : s == 404 ? "missing" : s == 429 ? "busy" : "changed";
        } catch (IOException e) { why = "offline"; } finally { if (c != null) c.disconnect(); }
        return new JSONObject().put("why", why).toString();
    }

    /** Takes a sealed recording to the computer that keeps them (desktop/post.mjs), which must be on this home network. Only sealed bytes travel, behind a sealed greeting that the computer opens first. */
    private byte[] deliver(String to, String id, String hello) throws IOException {
        if (!to.matches("(10\\.|192\\.168\\.|172\\.(1[6-9]|2\\d|3[01])\\.)[\\d.]{3,11}:\\d{2,5}") || !id.matches("[a-z0-9]{4,40}") || !hello.matches("[A-Za-z0-9+/]{40,200}={0,2}")) throw new IOException("refused");
        String[] a = to.split(":");
        try (Socket s = new Socket()) {
            s.connect(new InetSocketAddress(a[0], Integer.parseInt(a[1])), 4000);
            s.setSoTimeout(100000);
            OutputStream out = s.getOutputStream();
            out.write(("POST /rec/" + id + " HTTP/1.1\r\nHost: " + to + "\r\nContent-Length: " + draft().length() + "\r\nX-Hello: " + hello + "\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
            Files.copy(draft().toPath(), out);
            out.flush();
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            InputStream in = s.getInputStream();
            byte[] b = new byte[4096];
            for (int n; (n = in.read(b)) > 0 && o.size() < 20000; ) o.write(b, 0, n);
            String all = o.toString(StandardCharsets.ISO_8859_1.name());
            int end = all.indexOf("\r\n\r\n");
            if (!all.startsWith("HTTP/1.1 200 ") || end < 0) throw new IOException("refused");
            return all.substring(end + 4).getBytes(StandardCharsets.ISO_8859_1);
        } finally { draft().delete(); }
    }

    // ---- saving files where other apps can see them

    private File draft() { return new File(getCacheDir(), "saving"); }
    private void keep(JSONObject o) throws Exception {
        boolean backup = o.optBoolean("backup");
        String name = o.getString("name").replaceAll("[\\\\/:*?\"<>|]", " "), dir = backup ? "Documents/Campaign Manager/Backups/" : "Download/Campaign Manager/";
        Uri all = backup ? MediaStore.Files.getContentUri("external") : MediaStore.Downloads.EXTERNAL_CONTENT_URI, to = null;
        if (backup) to = find(all, dir, name);
        boolean made = to == null;
        if (made) {
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            v.put(MediaStore.MediaColumns.MIME_TYPE, o.getString("type"));
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, dir);
            v.put(MediaStore.MediaColumns.IS_PENDING, 1);
            to = getContentResolver().insert(all, v);
            if (to == null) throw new IOException("not saved");
        }
        try (OutputStream s = getContentResolver().openOutputStream(to, "wt")) { Files.copy(draft().toPath(), s); }
        catch (IOException e) { if (made) getContentResolver().delete(to, null, null); throw e; }
        if (made) { ContentValues v = new ContentValues(); v.put(MediaStore.MediaColumns.IS_PENDING, 0); getContentResolver().update(to, v, null, null); }
        draft().delete();
        if (backup) try (Cursor c = look(all, dir, null)) { // the last 14 days are kept
            for (int n = 0; c != null && c.moveToNext(); ) if (c.getString(1).matches("Campaign backup \\d{4}-\\d\\d-\\d\\d\\.zip") && ++n > 14) getContentResolver().delete(ContentUris.withAppendedId(all, c.getLong(0)), null, null);
        }
    }
    private Cursor look(Uri all, String dir, String name) {
        String w = MediaStore.MediaColumns.RELATIVE_PATH + "=?" + (name == null ? "" : " AND " + MediaStore.MediaColumns.DISPLAY_NAME + "=?");
        return getContentResolver().query(all, new String[] {MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME}, w, name == null ? new String[] {dir} : new String[] {dir, name}, MediaStore.MediaColumns.DISPLAY_NAME + " DESC");
    }
    private Uri find(Uri all, String dir, String name) { try (Cursor c = look(all, dir, name)) { return c != null && c.moveToFirst() ? ContentUris.withAppendedId(all, c.getLong(0)) : null; } }
}
