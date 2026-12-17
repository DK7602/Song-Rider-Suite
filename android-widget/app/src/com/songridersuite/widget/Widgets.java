package com.songridersuite.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.ArrayMap;
import android.util.SizeF;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONObject;

import java.util.Map;

/** Builds every Song Rider Suite widget, and the taps that open the suite. */
final class Widgets {
    private Widgets() {}

    static final String[] PIECES = {"crp", "bd", "srp", "tm", "sr"};
    static final int[] PIECE_IDS = {R.id.crp, R.id.bd, R.id.srp, R.id.tm, R.id.sr};

    /** Heights (dp) at which the main widget adds the song bar, then the song list. */
    static final float SONG_BAR_AT = 145f, LIST_AT = 235f;

    // ---- taps ------------------------------------------------------------------------------------------------

    /** An intent that opens the suite: a page, optionally with play / stop / record and a song. */
    static Intent openIntent(Context c, String page, String action, String project, boolean isNew) {
        String key = page + "/" + (action == null ? "" : action) + "/" + (project == null ? "" : project) + (isNew ? "/new" : "");
        return new Intent(c, OpenActivity.class)
            .setData(Uri.parse("songridersuite://do/" + Uri.encode(key)))
            .putExtra(OpenActivity.EXTRA_PAGE, page)
            .putExtra(OpenActivity.EXTRA_ACTION, action)
            .putExtra(OpenActivity.EXTRA_PROJECT, project)
            .putExtra(OpenActivity.EXTRA_NEW, isNew)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    }

    static PendingIntent open(Context c, String page, String action, String project) {
        return PendingIntent.getActivity(c, 0, openIntent(c, page, action, project, false),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** The page for play / stop / record: the module last in view (takes are recorded in Baby DAW or Song Rider). */
    static String actionPage(JSONObject feed, String action) {
        String app = Feed.app(feed);
        if ("record".equals(action) && app.equals("crp")) return "bd";
        return app;
    }

    static PendingIntent broadcast(Context c, Class<?> provider, String action, int widgetId, String extra) {
        Intent i = new Intent(c, provider).setAction(action)
            .setData(Uri.parse("songridersuite://widget/" + widgetId + "/" + action + "/" + (extra == null ? "" : extra)))
            .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
            .putExtra("value", extra);
        return PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    // ---- shared pieces ---------------------------------------------------------------------------------------

    /** Background art and the five buttons (whichever the layout has). */
    static void art(Context c, RemoteViews v, String skin, boolean bars) {
        v.setImageViewResource(R.id.bg, Suite.drawable(c, "bg", skin));
        for (int i = 0; i < PIECES.length; i++) {
            if (!bars && i > 2) break;
            v.setImageViewResource(PIECE_IDS[i], Suite.drawable(c, PIECES[i], skin));
            v.setContentDescription(PIECE_IDS[i], "Open " + Suite.PAGE_NAMES[i]);
            v.setOnClickPendingIntent(PIECE_IDS[i], open(c, PIECES[i], null, null));
        }
    }

    /** A translucent panel (song bar, list, tabs) in the skin's panel colour. */
    static void panel(RemoteViews v, int id, int color, int alpha) {
        v.setInt(id, "setColorFilter", Suite.opaque(color));
        v.setInt(id, "setImageAlpha", alpha);
    }

    /** A round control: tinted disc, ring and icon. */
    static void control(RemoteViews v, int bg, int ring, int icon, int discColor, int discAlpha, int lineColor, int iconColor) {
        panel(v, bg, discColor, discAlpha);
        v.setInt(ring, "setColorFilter", lineColor);
        v.setInt(icon, "setColorFilter", iconColor);
    }

    /** The song bar: the song in view, the cloud-save dot, Play, Stop and Record a take. */
    static void songBar(Context c, RemoteViews v, Suite.Palette pal, JSONObject feed, Class<?> provider, int widgetId) {
        panel(v, R.id.songBarBg, pal.panel, 224);
        JSONObject cur = Feed.current(feed);
        String app = Feed.app(feed);
        if (cur != null) {
            v.setTextViewText(R.id.songName, cur.optString("name", "Untitled"));
            String detail = cur.optString("detail", "");
            v.setTextViewText(R.id.songDetail, Suite.pageName(app) + (detail.isEmpty() ? "" : " · " + detail));
        } else if (feed == null) {
            v.setTextViewText(R.id.songName, "Song Rider Suite");
            v.setTextViewText(R.id.songDetail, notLinkedWords(c));
        } else {
            v.setTextViewText(R.id.songName, "No song open");
            v.setTextViewText(R.id.songDetail, Suite.pageName(app));
        }
        v.setTextColor(R.id.songName, pal.text);
        v.setTextColor(R.id.songDetail, pal.muted);
        String project = cur == null || cur.isNull("id") ? null : cur.optString("id", null);
        v.setOnClickPendingIntent(R.id.songInfo, open(c, app, null, project));
        Feed.Sync s = Feed.sync(c, feed);
        v.setInt(R.id.dot, "setColorFilter", s.color);
        v.setContentDescription(R.id.dotBox, "Cloud: " + s.label + ". Tap to check again.");
        v.setOnClickPendingIntent(R.id.dotBox, broadcast(c, provider, SuiteWidget.ACTION_REFRESH, widgetId, null));
        control(v, R.id.btnPlayBg, R.id.btnPlayRing, R.id.btnPlayIcon, pal.accent, 46, pal.accent, pal.accent);
        control(v, R.id.btnStopBg, R.id.btnStopRing, R.id.btnStopIcon, pal.accent, 46, pal.accent, pal.accent);
        control(v, R.id.btnRecBg, R.id.btnRecRing, R.id.btnRecIcon, 0xFFC62828, 255, 0xFFFFD7D7, 0xFFFFFFFF);
        v.setOnClickPendingIntent(R.id.btnPlay, open(c, actionPage(feed, "play"), "play", null));
        v.setOnClickPendingIntent(R.id.btnStop, open(c, actionPage(feed, "stop"), "stop", null));
        v.setOnClickPendingIntent(R.id.btnRec, open(c, actionPage(feed, "record"), "record", null));
    }

    static String notLinkedWords(Context c) {
        if (Suite.site(c).equals(Suite.MAIN_SITE) || "old-site".equals(Suite.prefs(c).getString(Feed.PREF_ERROR, "")))
            return "Songs show with the Claude version of the suite";
        return "Tap a button once to show your songs here";
    }

    // ---- the main widget -------------------------------------------------------------------------------------

    static RemoteViews suite(Context c, int widgetId, Bundle options) {
        if (Build.VERSION.SDK_INT >= 31) {
            Map<SizeF, RemoteViews> sizes = new ArrayMap<>();
            sizes.put(new SizeF(40f, 0f), suiteLayout(c, widgetId, R.layout.widget));
            sizes.put(new SizeF(40f, SONG_BAR_AT), suiteLayout(c, widgetId, R.layout.widget_song));
            sizes.put(new SizeF(40f, LIST_AT), suiteLayout(c, widgetId, R.layout.widget_list));
            return new RemoteViews(sizes);
        }
        // Before Android 12 the phone does not pick a layout by size: use the height in portrait.
        int h = options == null ? 0 : options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
        return suiteLayout(c, widgetId, h >= LIST_AT ? R.layout.widget_list : h >= SONG_BAR_AT ? R.layout.widget_song : R.layout.widget);
    }

    static RemoteViews suiteLayout(Context c, int widgetId, int layout) {
        String skin = Suite.skin(c);
        Suite.Palette pal = new Suite.Palette(c, skin);
        JSONObject feed = Feed.get(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), layout);
        art(c, v, skin, true);
        if (layout == R.layout.widget) return v;
        songBar(c, v, pal, feed, SuiteWidget.class, widgetId);
        if (layout == R.layout.widget_song) return v;

        String tab = tab(c, widgetId);
        int[][] tabs = {{R.id.tabCrp, R.id.tabCrpBg, R.id.tabCrpText}, {R.id.tabSrp, R.id.tabSrpBg, R.id.tabSrpText}};
        String[] names = {"crp", "srp"};
        for (int i = 0; i < 2; i++) {
            boolean on = names[i].equals(tab);
            panel(v, tabs[i][1], on ? pal.accent : pal.panel, on ? 255 : 200);
            v.setTextColor(tabs[i][2], on ? pal.onAccent : pal.text);
            v.setOnClickPendingIntent(tabs[i][0], broadcast(c, SuiteWidget.class, SuiteWidget.ACTION_TAB, widgetId, names[i]));
        }
        Feed.Sync s = Feed.sync(c, feed);
        v.setTextViewText(R.id.syncText, feed == null ? "" : s.label);
        v.setTextColor(R.id.syncText, pal.text);
        v.setInt(R.id.btnRefresh, "setColorFilter", pal.text);
        v.setOnClickPendingIntent(R.id.btnRefresh, broadcast(c, SuiteWidget.class, SuiteWidget.ACTION_REFRESH, widgetId, null));

        panel(v, R.id.listBg, pal.panel, 214);
        Intent svc = new Intent(c, SongsService.class)
            .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
            .setData(Uri.parse("songridersuite://songs/" + widgetId));
        v.setRemoteAdapter(R.id.list, svc);
        v.setEmptyView(R.id.list, R.id.empty);
        v.setTextViewText(R.id.empty, feed == null ? notLinkedWords(c) + "." : (tab.equals("srp") ? "No Song Rider songs yet." : "No Chord Rider songs yet."));
        v.setTextColor(R.id.empty, pal.muted);
        v.setOnClickPendingIntent(R.id.empty, open(c, tab, null, null));
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
        Intent template = new Intent(c, OpenActivity.class).setData(Uri.parse("songridersuite://song/" + widgetId))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setPendingIntentTemplate(R.id.list, PendingIntent.getActivity(c, widgetId, template, flags));
        return v;
    }

    static String tab(Context c, int widgetId) {
        String t = Suite.prefs(c).getString("tab_" + widgetId, null);
        if (t == null) t = Feed.app(Feed.get(c)).equals("srp") ? "srp" : "crp";
        return t;
    }

    // ---- the mini widget and the one-button widget -----------------------------------------------------------

    static RemoteViews mini(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_mini);
        art(c, v, Suite.skin(c), false);
        return v;
    }

    /** One-button choices: id, label. */
    static final String[][] BUTTONS = {
        {"crp", "Chord Rider"}, {"bd", "Baby DAW"}, {"srp", "Song Rider"}, {"tm", "Track Master"}, {"sr", "Scale Rider"},
        {"record", "Record a take"}, {"play", "Play"}, {"stop", "Stop"},
    };

    static RemoteViews button(Context c, int widgetId) {
        String skin = Suite.skin(c), choice = Suite.prefs(c).getString("btn_" + widgetId, "srp");
        Suite.Palette pal = new Suite.Palette(c, skin);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_button);
        v.setImageViewResource(R.id.bg, Suite.drawable(c, "bg", skin));
        boolean module = false;
        for (String p : PIECES) if (p.equals(choice)) module = true;
        String label = choice;
        for (String[] b : BUTTONS) if (b[0].equals(choice)) label = b[1];
        v.setContentDescription(R.id.one, label);
        if (module) {
            v.setViewVisibility(R.id.oneArt, View.VISIBLE);
            v.setViewVisibility(R.id.oneCtl, View.GONE);
            v.setViewVisibility(R.id.oneLabel, View.GONE);
            v.setImageViewResource(R.id.oneArt, Suite.drawable(c, choice, skin));
            v.setOnClickPendingIntent(R.id.one, open(c, choice, null, null));
            return v;
        }
        JSONObject feed = Feed.get(c);
        v.setViewVisibility(R.id.oneArt, View.GONE);
        v.setViewVisibility(R.id.oneCtl, View.VISIBLE);
        v.setViewVisibility(R.id.oneLabel, View.VISIBLE);
        v.setTextViewText(R.id.oneLabel, choice.equals("record") ? "Record" : label); // "Record a take" is cut off on a 1x1
        v.setTextColor(R.id.oneLabel, pal.text);
        boolean rec = choice.equals("record");
        v.setImageViewResource(R.id.oneCtlIcon, rec ? R.drawable.ic_mic : choice.equals("play") ? R.drawable.ic_play : R.drawable.ic_stop);
        if (rec) control(v, R.id.oneCtlBg, R.id.oneCtlRing, R.id.oneCtlIcon, 0xFFC62828, 255, 0xFFFFD7D7, 0xFFFFFFFF);
        else control(v, R.id.oneCtlBg, R.id.oneCtlRing, R.id.oneCtlIcon, pal.accent, 255, pal.onAccent, pal.onAccent);
        v.setOnClickPendingIntent(R.id.one, open(c, actionPage(feed, choice), choice, null));
        return v;
    }

    // ---- redraw everything -----------------------------------------------------------------------------------

    static void updateAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (int id : m.getAppWidgetIds(new ComponentName(c, SuiteWidget.class))) {
            m.updateAppWidget(id, suite(c, id, m.getAppWidgetOptions(id)));
            m.notifyAppWidgetViewDataChanged(id, R.id.list);
        }
        for (int id : m.getAppWidgetIds(new ComponentName(c, MiniWidget.class))) m.updateAppWidget(id, mini(c));
        for (int id : m.getAppWidgetIds(new ComponentName(c, ButtonWidget.class))) m.updateAppWidget(id, button(c, id));
    }

    static boolean any(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (Class<?> k : new Class<?>[]{SuiteWidget.class, MiniWidget.class, ButtonWidget.class})
            if (m.getAppWidgetIds(new ComponentName(c, k)).length > 0) return true;
        return false;
    }
}
