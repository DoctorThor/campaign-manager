package io.github.doctorthor.campaign;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Bundle;
import android.text.SpannableString;
import android.text.style.ForegroundColorSpan;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

import static io.github.doctorthor.campaign.Widget.open;
import static io.github.doctorthor.campaign.Widget.show;

/**
 * The calendar on the home screen: a month of the campaign's own calendar, what happens on a chosen day, and a button to add an event there.
 * The screens work out the months around the campaign's current day whenever something changes (js/glance.js). Days go by their number.
 */
public class CalWidget extends AppWidgetProvider {
    static final int LOW = 300, NARROW = 300, CHIPS = 42, LINE = 40; // in dp

    static void tell(Context c, String json) { store(c).edit().putString("cal", json).apply(); refresh(c); }
    private static SharedPreferences store(Context c) { return c.getSharedPreferences("widget", 0); }
    static synchronized void refresh(Context c) { Widget.drawAll(c, CalWidget.class, CalWidget::views); }

    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { refresh(c); }
    @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { refresh(c); }
    @Override public void onReceive(Context c, Intent i) {
        String a = String.valueOf(i.getAction());
        if (!a.startsWith("cal.")) { super.onReceive(c, i); return; }
        try { // a day was tapped, or an arrow that leads to one
            store(c).edit().putLong("day", Long.parseLong(a.substring(4))).putString("dayOf", of(new JSONObject(store(c).getString("cal", "{}")))).apply();
        } catch (JSONException | NumberFormatException e) { return; }
        refresh(c);
    }
    /** The chosen day is forgotten when the campaign moves on to another day, or another campaign is opened. */
    private static String of(JSONObject o) { return o.optString("id") + " " + o.optLong("today"); }
    private static PendingIntent day(Context c, long n) {
        return PendingIntent.getBroadcast(c, 0, new Intent(c, CalWidget.class).setAction("cal." + n).addFlags(Intent.FLAG_RECEIVER_FOREGROUND), PendingIntent.FLAG_IMMUTABLE);
    }

    // ---- what there is to show

    private static final class Month {
        final long a, z; final String name, year, tone; final int pad, n; final JSONArray first, last, moon, ev;
        Month(JSONObject o) throws JSONException {
            a = o.getLong("a"); z = o.getLong("z"); name = o.getString("t"); year = o.getString("y"); tone = o.getString("tone"); pad = o.getInt("pad"); n = o.getInt("n");
            first = o.getJSONArray("first"); last = o.getJSONArray("last"); moon = o.getJSONArray("moon"); ev = o.getJSONArray("ev");
        }
        long one() { return a + first.length(); } // the first day of the month itself, after any festivals before it
        boolean fest(long d) { return d < one() || d >= one() + n; }
        String label(long d) { return d < one() ? first.optString((int) (d - a)) : fest(d) ? last.optString((int) (d - one() - n)) : d - one() + 1 + " " + name; }
        List<Event> on(long d) throws JSONException {
            List<Event> l = new ArrayList<>();
            for (int i = 0; i < ev.length(); i++) { Event e = new Event(ev.getJSONArray(i)); if (d >= e.from && d < e.from + e.len) l.add(e); }
            return l;
        }
    }
    private static final class Event {
        final String title, id; final long from, len; final boolean played;
        Event(JSONArray e) throws JSONException { title = e.getString(0); id = e.getString(1); from = e.getLong(2); len = e.getLong(3); played = e.getInt(4) == 1; }
        int look(long d) { return played ? R.drawable.w_ev_play : from < d ? R.drawable.w_ev_on : R.drawable.w_ev; }
    }
    private static String away(long n) { return n == 0 ? "Today" : n == 1 ? "Tomorrow" : n == -1 ? "Yesterday" : n > 0 ? "In " + n + " days" : -n + " days ago"; }
    private static int color(char t) {
        switch (t) {
            case 'g': return 0xff63c174;
            case 'o': return 0xfff0c04a;
            case 'r': return 0xffef8f58;
            case 'b': return 0xff7dbdf2;
            case 'v': return 0xffb79af0;
            case 'y': return 0xffc9d8df;
            default: return Color.TRANSPARENT;
        }
    }

    // ---- drawing

    static RemoteViews views(Context c, int w, int h) {
        try {
            JSONObject o = new JSONObject(store(c).getString("cal", "{}"));
            if (o.has("list")) return month(c, o, w, h);
            String camp = o.optString("camp");
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.cal_none);
            v.setTextViewText(R.id.top, camp.isEmpty() ? "Campaign Manager" : camp);
            v.setTextViewText(R.id.title, camp.isEmpty() ? "Open to begin" : "No calendar yet");
            v.setTextViewText(R.id.begin, camp.isEmpty() ? "Open" : "Set up a calendar");
            for (int id : new int[] {android.R.id.background, R.id.begin}) v.setOnClickPendingIntent(id, open(c, camp.isEmpty() ? "home" : "calendar"));
            return v;
        } catch (JSONException e) { return new RemoteViews(c.getPackageName(), R.layout.cal_none); }
    }

    private static RemoteViews month(Context c, JSONObject o, int w, int h) throws JSONException {
        List<Month> all = new ArrayList<>();
        for (int i = 0; i < o.getJSONArray("list").length(); i++) all.add(new Month(o.getJSONArray("list").getJSONObject(i)));
        long today = o.getLong("today"), first = all.get(0).a, end = all.get(all.size() - 1).z, sel = of(o).equals(store(c).getString("dayOf", "")) ? store(c).getLong("day", today) : today;
        if (sel < first || sel >= end) sel = today;
        int at = 0;
        while (sel >= all.get(at).z) at++;
        Month m = all.get(at);
        JSONArray week = o.getJSONArray("week");
        int W = week.length();
        boolean low = h < LOW;
        float font = Math.max(1, c.getResources().getConfiguration().fontScale);

        // the weeks, with a row before and after for festivals. 0 is an empty place, and so is a day the month does not have
        List<long[]> rows = new ArrayList<>();
        rowsOf(rows, m.a, m.first.length());
        for (int i = -m.pad; i < m.n; i += W) { long[] r = new long[W]; for (int k = 0; k < W; k++) r[k] = i + k >= 0 && i + k < m.n ? m.one() + i + k : Long.MIN_VALUE; rows.add(r); }
        rowsOf(rows, m.one() + m.n, m.last.length());

        // what fits: the days first, then a list of what is on the chosen day and what comes after it
        List<Event> here = m.on(sel), list = new ArrayList<>(here);
        for (int i = at; i < all.size() && list.size() < 6; i++) { // an event that runs into the next month is in both, so it counts where it starts
            List<Event> l = new ArrayList<>();
            for (int k = 0; k < all.get(i).ev.length(); k++) { Event e = new Event(all.get(i).ev.getJSONArray(k)); if (e.from > sel && e.from >= all.get(i).a) l.add(e); }
            l.sort((x, y) -> Long.compare(x.from, y.from));
            list.addAll(l);
        }
        float room = h - 16 - 44 - 16 * font - (low ? 0 : 52);
        int lines = low ? 0 : Math.max(0, Math.min(Math.min(4, list.size()), (int) ((room - 4 - rows.size() * 46) / LINE)));
        if (lines > 0) room -= lines * LINE + 4;
        int fit = Math.max(1, (int) (room / 22));
        if (rows.size() > fit) { // a long month on a low widget: the weeks around the chosen day
            int k = 0;
            while (!has(rows.get(k), sel)) k++;
            int from = Math.max(0, Math.min(k - fit / 2, rows.size() - fit));
            rows = rows.subList(from, from + fit);
        }
        float tall = room / rows.size() - 1;

        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.cal_box);
        SpannableString name = new SpannableString(w < NARROW ? m.name : m.name + " " + m.year);
        name.setSpan(new ForegroundColorSpan(c.getColor(R.color.w_mut)), m.name.length(), name.length(), 0);
        v.setTextViewText(R.id.month, name);
        v.setTextViewTextSize(R.id.month, android.util.TypedValue.COMPLEX_UNIT_SP, w < NARROW ? 15 : 19);
        v.setOnClickPendingIntent(R.id.month, open(c, "cal " + sel));
        v.setOnClickPendingIntent(R.id.prev, at == 0 ? open(c, "cal " + (m.a - 1)) : day(c, start(all.get(at - 1), today))); // past what is kept here, the app takes over
        v.setOnClickPendingIntent(R.id.next, at == all.size() - 1 ? open(c, "cal " + m.z) : day(c, start(all.get(at + 1), today)));
        show(v, R.id.plus, low);
        show(v, R.id.foot, !low);
        for (int id : new int[] {R.id.plus, R.id.add}) v.setOnClickPendingIntent(id, open(c, "evt " + sel));

        v.removeAllViews(R.id.week); // a home screen may draw over what was there
        float wide = (w - 21f) / W;
        for (int i = 0; i < W; i++) {
            String s = week.getString(i);
            int keep = wide >= 62 ? 99 : wide >= 26 ? 3 : wide >= 18 ? 2 : 1;
            RemoteViews d = new RemoteViews(c.getPackageName(), R.layout.cal_wd);
            if (s.matches("\\d{1,2}\\D{2}")) { if (keep < 3) s = s.replaceAll("\\D", ""); keep = 4; } // 10th, or just 10
            d.setTextViewText(R.id.wd, s.codePointCount(0, s.length()) > keep ? s.substring(0, s.offsetByCodePoints(0, keep)) : s);
            d.setContentDescription(R.id.wd, week.getString(i));
            v.addView(R.id.week, d);
        }
        v.removeAllViews(R.id.grid);
        for (long[] r : rows) {
            RemoteViews line = new RemoteViews(c.getPackageName(), R.layout.cal_row);
            for (long d : r) line.addView(R.id.row, d == Long.MIN_VALUE ? new RemoteViews(c.getPackageName(), R.layout.cal_gap) : cell(c, m, d, today, sel, (w - 21f) / r.length, tall, font));
            v.addView(R.id.grid, line);
        }
        if (low) return v;

        int wd = m.fest(sel) ? -1 : (int) ((sel - m.one() + m.pad) % W);
        String named = wd < 0 || Character.isDigit(week.getString(wd).charAt(0)) ? "" : week.getString(wd) + ", ", gone = away(sel - today);
        StringBuilder sub = new StringBuilder(named.isEmpty() ? gone : named + gone.toLowerCase(java.util.Locale.ROOT));
        if (lines == 0 && !here.isEmpty()) { sub.setLength(0); for (Event e : here) sub.append(sub.length() > 0 ? ", " : "").append(e.title); }
        v.setTextViewText(R.id.day, m.label(sel));
        v.setTextViewText(R.id.sub, sub);
        v.setOnClickPendingIntent(R.id.about, open(c, here.size() == 1 && lines == 0 ? "d-" + here.get(0).id : "cal " + sel));
        show(v, R.id.today, sel != today);
        v.setOnClickPendingIntent(R.id.today, day(c, today));
        show(v, R.id.add_t, w >= NARROW || sel == today);
        show(v, R.id.list, lines > 0);
        v.removeAllViews(R.id.list);
        for (Event e : list.subList(0, lines)) {
            RemoteViews i = new RemoteViews(c.getPackageName(), R.layout.cal_item);
            boolean now = here.contains(e);
            i.setImageViewResource(R.id.bar, e.look(now ? sel : e.from));
            i.setTextViewText(R.id.what, e.title);
            String far = away(e.from - today), when = now ? e.played ? "Played" : e.len > 1 ? "Day " + (sel - e.from + 1) + " of " + e.len : "" : w < NARROW ? far : label(all, e.from) + (e.from < today ? "" : ", " + far.toLowerCase(java.util.Locale.ROOT));
            i.setTextViewText(R.id.when, when);
            show(i, R.id.when, !when.isEmpty());
            i.setOnClickPendingIntent(R.id.item, open(c, "d-" + e.id));
            v.addView(R.id.list, i);
        }
        return v;
    }
    private static void rowsOf(List<long[]> rows, long from, int n) { for (int i = 0; i < n; i += 5) { long[] r = new long[Math.min(5, n - i)]; for (int k = 0; k < r.length; k++) r[k] = from + i + k; rows.add(r); } }
    private static boolean has(long[] r, long d) { return Arrays.stream(r).anyMatch(x -> x == d); }
    private static long start(Month m, long today) { return today >= m.a && today < m.z ? today : m.one(); }
    private static String label(List<Month> all, long d) { for (Month m : all) if (d >= m.a && d < m.z) return m.label(d); return ""; }

    private static RemoteViews cell(Context c, Month m, long d, long today, long sel, float wide, float tall, float font) throws JSONException {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.cal_day);
        List<Event> l = m.on(d);
        StringBuilder say = new StringBuilder(m.label(d));
        if (d == today) say.append(", today");
        v.setInt(R.id.cell, "setBackgroundResource", d == sel ? R.drawable.w_day_sel : R.drawable.w_day);
        v.setInt(R.id.tone, "setBackgroundColor", color(m.tone.charAt((int) (d - m.a))));
        v.setTextViewText(R.id.num, m.fest(d) ? m.label(d) : String.valueOf(d - m.one() + 1));
        if (wide < 27) { v.setTextViewTextSize(R.id.num, android.util.TypedValue.COMPLEX_UNIT_SP, 10); v.setViewPadding(R.id.num, 0, 0, 0, 0); } // ten days a week on a narrow one
        boolean tight = tall < 18 * font + 10; // no room under the number, so the number itself says that something happens
        v.setInt(R.id.num, "setBackgroundResource", d == today ? R.drawable.w_today : tight && !l.isEmpty() ? l.get(0).look(d) : 0);

        int moons = 0, most = wide < 28 ? 0 : wide < 42 ? 1 : 2;
        for (int i = 0; i < m.moon.length() && moons < most; i++) {
            JSONArray x = m.moon.getJSONArray(i);
            if (x.getLong(0) != d) continue;
            int id = moons++ == 0 ? R.id.m1 : R.id.m2;
            v.setImageViewResource(id, x.getInt(2) == 1 ? R.drawable.w_full : R.drawable.w_new);
            v.setInt(id, "setColorFilter", color(x.getString(1).charAt(0)));
        }
        show(v, R.id.m1, moons > 0);
        show(v, R.id.m2, moons > 1);

        for (Event e : l) say.append(", ").append(e.title);
        int[] chip = {R.id.e1, R.id.e2, R.id.e3}, pill = {R.id.p1, R.id.p2, R.id.p3};
        int fit = wide < CHIPS ? 0 : Math.min(3, (int) ((tall - 5 - 18 * font) / (13 * font + 1)));
        for (int i = 0; i < 3; i++) {
            boolean on = i < l.size() && i < fit, more = on && i == fit - 1 && l.size() > fit; // the last line says how many are left out
            show(v, chip[i], on);
            if (!on) continue;
            v.setTextViewText(chip[i], more ? "+" + (l.size() - i) : l.get(i).title);
            v.setInt(chip[i], "setBackgroundResource", more ? 0 : l.get(i).look(d));
        }
        show(v, R.id.pills, fit < 1 && !tight && !l.isEmpty());
        if (fit < 1) for (int i = 0; i < 3; i++) {
            show(v, pill[i], i < l.size());
            if (i < l.size()) v.setInt(pill[i], "setBackgroundResource", l.get(i).look(d));
        }
        v.setContentDescription(R.id.cell, say);
        v.setOnClickPendingIntent(R.id.cell, day(c, d));
        return v;
    }
}
