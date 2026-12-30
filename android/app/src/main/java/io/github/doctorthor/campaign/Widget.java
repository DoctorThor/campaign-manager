package io.github.doctorthor.campaign;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.os.SystemClock;
import android.text.format.DateFormat;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONException;
import org.json.JSONObject;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.Locale;

/**
 * The home screen widget: the latest session with buttons to record, to add to its notes and to add to the world, and the recorder's own buttons while it runs.
 * The screens say what to show whenever it changes (js/app.js), since only they can read the campaign.
 */
public class Widget extends AppWidgetProvider {
    static final String FROM = "io.github.doctorthor.campaign.FromWidget"; // MainActivity under a name other apps cannot open
    static final int ROW = 130, DATE = 160, TALL = 205, NARROW = 170, WIDE = 240, ROOMY = 270, WIDER = 290, WIDEST = 330; // in dp

    /** Takes in what the screens want shown: the campaign, and the id, name and date of a session. */
    static void tell(Context c, String json) { c.getSharedPreferences("widget", 0).edit().putString("show", json).apply(); refresh(c); }

    static synchronized void refresh(Context c) {
        drawAll(c, Widget.class, Widget::views);
    }
    interface Look { RemoteViews at(Context c, int w, int h); }
    /** Draws every copy of a widget on the home screen, each at its own size. */
    static void drawAll(Context c, Class<?> which, Look look) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        if (m == null) return; // a device without widgets
        for (int id : m.getAppWidgetIds(new ComponentName(c, which))) draw(c, m, id, look);
    }
    private static void draw(Context c, AppWidgetManager m, int id, Look look) {
        Bundle o = m.getAppWidgetOptions(id); // the launcher gives upright as narrow and tall, sideways as wide and low
        int w = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH), h = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
        int sw = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH), sh = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT);
        if (w <= 0 || h <= 0) { w = 300; h = 170; }
        if (sw <= 0 || sh <= 0) { sw = w; sh = h; }
        m.updateAppWidget(id, new RemoteViews(look.at(c, sw, sh), look.at(c, w, h)));
    }

    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { refresh(c); }
    @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { refresh(c); }
    @Override public void onReceive(Context c, Intent i) {
        String a = String.valueOf(i.getAction());
        if (!a.startsWith("rec.")) { super.onReceive(c, i); return; }
        RecService r = RecService.live;
        if (r != null) switch (a) {
            case "rec.mark": r.mark(); break;
            case "rec.pause": r.pause(!RecService.paused); break;
            case "rec.stop": r.end(); break;
        }
        refresh(c); // also puts right a widget left behind by a recording that was cut off
    }

    // ---- drawing

    static RemoteViews views(Context c, int w, int h) {
        JSONObject o;
        try { o = new JSONObject(c.getSharedPreferences("widget", 0).getString("show", "{}")); } catch (JSONException e) { o = new JSONObject(); }
        boolean on = RecService.on, row = h < ROW, wide = w >= WIDE;
        String camp = o.optString("camp"), id = o.optString("id"), name = o.optString("name"), when = when(c, o.optString("date"));
        RemoteViews v = new RemoteViews(c.getPackageName(), row ? R.layout.widget_row : R.layout.widget_box);

        String top, title;
        if (on) {
            if (!RecService.sess.equals(id)) { id = RecService.sess; name = "Session"; }
            top = !RecService.warn.isEmpty() ? RecService.warn : RecService.paused ? "Paused" : "Recording";
            title = name;
        } else if (camp.isEmpty()) { top = "Campaign Manager"; title = "Open to begin"; }
        else if (id.isEmpty()) { top = camp; title = "No sessions yet"; }
        else { top = h < DATE ? when : camp; title = name; }
        v.setTextViewText(R.id.top, top);
        v.setTextColor(R.id.top, c.getColor(on ? R.color.w_red : R.color.w_mut));
        v.setTextViewText(R.id.title, title);
        show(v, R.id.title, !(on && h < DATE)); // a low one has room for the clock only
        v.setTextViewText(R.id.date, when);
        show(v, R.id.date, !on && h >= DATE && !id.isEmpty() && !camp.isEmpty());

        show(v, R.id.clock, on && !RecService.paused);
        show(v, R.id.held, on && RecService.paused);
        long ms = RecService.ms, s = ms / 1000;
        v.setChronometer(R.id.clock, SystemClock.elapsedRealtime() - ms, null, on && !RecService.paused);
        v.setTextViewText(R.id.held, s >= 3600 ? String.format(Locale.ROOT, "%d:%02d:%02d", s / 3600, s / 60 % 60, s % 60) : String.format(Locale.ROOT, "%02d:%02d", s / 60, s % 60));

        boolean begun = !camp.isEmpty();
        show(v, R.id.record, !on && begun);
        show(v, R.id.note, begun && (!row || w >= (on ? WIDEST : WIDE)));
        show(v, R.id.world, !on && begun && w >= (row ? WIDEST : NARROW)); // while recording, the note box leads there
        show(v, R.id.mark, on);
        show(v, R.id.pause, on && wide);
        show(v, R.id.stop, on && w >= NARROW);
        v.setImageViewResource(R.id.pause_i, RecService.paused ? R.drawable.w_play : R.drawable.w_pause);
        v.setContentDescription(R.id.pause, RecService.paused ? "Resume" : "Pause");
        if (!row) {
            show(v, R.id.record_t, w >= ROOMY);
            show(v, R.id.mark_t, w >= WIDER);
            show(v, R.id.note_t, w >= (on ? WIDER : WIDEST));
            show(v, R.id.world_t, w >= WIDEST);
            show(v, R.id.more, h >= TALL && begun);
            for (int t : new int[] {R.id.search_t, R.id.party_t, R.id.fights_t}) show(v, t, wide);
            v.setOnClickPendingIntent(R.id.search, open(c, "search"));
            v.setOnClickPendingIntent(R.id.party, open(c, "pcs"));
            v.setOnClickPendingIntent(R.id.fights, open(c, "encs"));
        }

        PendingIntent page = open(c, id.isEmpty() ? begun ? "sessions" : "home" : "d-" + id);
        v.setOnClickPendingIntent(android.R.id.background, page);
        v.setOnClickPendingIntent(R.id.note, open(c, "note"));
        v.setOnClickPendingIntent(R.id.world, open(c, "worldNote"));
        v.setOnClickPendingIntent(R.id.record, open(c, "record"));
        v.setOnClickPendingIntent(R.id.mark, press(c, "rec.mark"));
        v.setOnClickPendingIntent(R.id.pause, press(c, "rec.pause"));
        v.setOnClickPendingIntent(R.id.stop, press(c, "rec.stop"));
        return v;
    }
    static void show(RemoteViews v, int id, boolean on) { v.setViewVisibility(id, on ? View.VISIBLE : View.GONE); }

    /** A tap that opens the app at a page, or has it start recording, a note, an event or a search. */
    static PendingIntent open(Context c, String what) {
        Intent i = new Intent(what).setClassName(c, FROM).putExtra("go", what).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
    private static PendingIntent press(Context c, String what) { return PendingIntent.getBroadcast(c, 0, new Intent(c, Widget.class).setAction(what).addFlags(Intent.FLAG_RECEIVER_FOREGROUND), PendingIntent.FLAG_IMMUTABLE); }

    private static String when(Context c, String date) {
        LocalDate d, now = LocalDate.now();
        try { d = LocalDate.parse(date); } catch (DateTimeParseException e) { return "Latest session"; }
        if (d.equals(now)) return "Today";
        if (d.equals(now.plusDays(1))) return "Tomorrow";
        Locale l = c.getResources().getConfiguration().getLocales().get(0);
        String day = d.format(DateTimeFormatter.ofPattern(DateFormat.getBestDateTimePattern(l, d.getYear() == now.getYear() ? "dMMM" : "dMMMy"), l));
        return (d.isAfter(now) ? "Next session, " : "Last session, ") + day;
    }
}
