package com.songridersuite.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.ArrayMap;
import android.util.SizeF;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONObject;
import org.json.JSONException;

import java.util.List;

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
        JSONObject song = shown(c, widgetId, feed);
        String app = song == null ? Feed.app(feed) : song.optString("app", Feed.app(feed));
        if (song != null) {
            v.setTextViewText(R.id.songName, song.optString("name", "Untitled"));
            String detail = song.optString("detail", "");
            String playing = !PlayerService.isThis(song) ? "" : PlayerService.PLAYING.equals(PlayerService.state) ? "Playing · "
                : PlayerService.PAUSED.equals(PlayerService.state) ? "Paused · " : "Loading · ";
            v.setTextViewText(R.id.songDetail, playing + Suite.pageName(app) + (song.optBoolean("archived") ? " · Archive" : "") + (detail.isEmpty() ? "" : " · " + detail));
        } else if (feed == null) {
            v.setTextViewText(R.id.songName, "Song Rider Suite");
            v.setTextViewText(R.id.songDetail, notLinkedWords(c));
        } else {
            v.setTextViewText(R.id.songName, "No song open");
            v.setTextViewText(R.id.songDetail, Suite.pageName(app));
        }
        v.setTextColor(R.id.songName, pal.text);
        v.setTextColor(R.id.songDetail, pal.muted);
        String project = song == null || song.isNull("id") ? null : song.optString("id", null);
        if (project != null && project.isEmpty()) project = null;
        v.setOnClickPendingIntent(R.id.songInfo, open(c, app, null, project));
        // ‹ › step through every song (or, with Archive on, that archive); Play, Record and the name use the song shown.
        int count = arrowSongs(c, widgetId, feed).size();
        int arrows = count > 1 || (count == 1 && archiveOn(c, widgetId)) ? View.VISIBLE : View.GONE;
        v.setViewVisibility(R.id.btnPrev, arrows);
        v.setViewVisibility(R.id.btnNext, arrows);
        v.setInt(R.id.btnPrev, "setColorFilter", pal.text);
        v.setInt(R.id.btnNext, "setColorFilter", pal.text);
        v.setOnClickPendingIntent(R.id.btnPrev, broadcast(c, provider, SuiteWidget.ACTION_STEP, widgetId, "prev"));
        v.setOnClickPendingIntent(R.id.btnNext, broadcast(c, provider, SuiteWidget.ACTION_STEP, widgetId, "next"));
        Feed.Sync s = Feed.sync(c, feed);
        v.setInt(R.id.dot, "setColorFilter", s.color);
        v.setContentDescription(R.id.dotBox, "Cloud: " + s.label + ". Tap to check again.");
        v.setOnClickPendingIntent(R.id.dotBox, broadcast(c, provider, SuiteWidget.ACTION_REFRESH, widgetId, null));
        boolean pauseNow = PlayerService.isThis(song) && PlayerService.PLAYING.equals(PlayerService.state);
        v.setImageViewResource(R.id.btnPlayIcon, pauseNow ? R.drawable.ic_pause : R.drawable.ic_play);
        v.setContentDescription(R.id.btnPlay, pauseNow ? "Pause" : "Play the song");
        control(v, R.id.btnPlayBg, R.id.btnPlayRing, R.id.btnPlayIcon, pal.accent, 46, pal.accent, pal.accent);
        control(v, R.id.btnStopBg, R.id.btnStopRing, R.id.btnStopIcon, pal.accent, 46, pal.accent, pal.accent);
        control(v, R.id.btnRecBg, R.id.btnRecRing, R.id.btnRecIcon, 0xFFC62828, 255, 0xFFFFD7D7, 0xFFFFFFFF);
        v.setOnClickPendingIntent(R.id.btnPlay, playTap(c, song, app, project));
        v.setOnClickPendingIntent(R.id.btnStop, PlayerService.active() ? PlayerService.command(c, PlayerService.ACTION_STOP) : open(c, actionPage(feed, "stop"), "stop", null));
        v.setOnClickPendingIntent(R.id.btnRec, open(c, app.equals("crp") ? "bd" : app, "record", project));
    }

    /** Play: a song with an audio copy plays right here (Pause while it does); any other song opens the suite to play. */
    static PendingIntent playTap(Context c, JSONObject song, String app, String project) {
        if (PlayerService.isThis(song)) {
            if (PlayerService.PLAYING.equals(PlayerService.state)) return PlayerService.command(c, PlayerService.ACTION_PAUSE);
            if (PlayerService.PAUSED.equals(PlayerService.state)) return PlayerService.command(c, PlayerService.ACTION_RESUME);
        }
        if (PlayerService.playable(song)) return PlayerService.play(c, song, app);
        return open(c, app, "play", project);
    }

    // ---- ‹ › picking a song --------------------------------------------------------------------------------

    /** "crp|<id>" or "srp|<id>". */
    static String key(JSONObject song) {
        return Feed.partOf(song.optString("app")) + "|" + song.optString("id", "");
    }

    /** The song open in the suite, as a key. A pick is kept only while this stays the same. */
    static String currentKey(JSONObject feed) {
        JSONObject cur = Feed.current(feed);
        return Feed.partOf(Feed.app(feed)) + "|" + (cur == null || cur.isNull("id") ? "" : cur.optString("id", ""));
    }

    /** The songs ‹ › step through: every active song (Chord Rider and Song Rider), or, with Archive on, the
     *  archive of the module that's lit (the list the tall widget shows). */
    static List<JSONObject> arrowSongs(Context c, int widgetId, JSONObject feed) {
        return archiveOn(c, widgetId) ? Feed.archivedSongs(feed, tab(c, widgetId)) : Feed.allSongs(feed);
    }

    /** Forgets the song picked with ‹ › (the bar shows the song open in the suite again). */
    static void clearPick(Context c, int widgetId) {
        Suite.prefs(c).edit().remove("pick_" + widgetId).remove("pickBase_" + widgetId).apply();
    }

    /** The song the song bar shows: one picked with ‹ › until the suite opens another song, else the song open. */
    static JSONObject shown(Context c, int widgetId, JSONObject feed) {
        SharedPreferences p = Suite.prefs(c);
        String pick = p.getString("pick_" + widgetId, null);
        if (pick != null && currentKey(feed).equals(p.getString("pickBase_" + widgetId, ""))) {
            for (JSONObject s : arrowSongs(c, widgetId, feed)) if (pick.equals(key(s))) return s;
        }
        JSONObject cur = Feed.current(feed);
        if (cur == null) return null;
        try {
            return new JSONObject(cur.toString()).put("app", Feed.app(feed));
        } catch (JSONException e) {
            return null;
        }
    }

    /** ‹ (next = false) or › : the previous or next song, newest first, wrapping round. */
    static void step(Context c, int widgetId, boolean next) {
        JSONObject feed = Feed.get(c);
        List<JSONObject> songs = arrowSongs(c, widgetId, feed);
        if (songs.isEmpty()) return;
        JSONObject now = shown(c, widgetId, feed);
        String nowKey = now == null ? "" : key(now);
        int n = songs.size(), i = -1;
        for (int j = 0; j < n; j++) if (key(songs.get(j)).equals(nowKey)) { i = j; break; }
        i = i < 0 ? (next ? 0 : n - 1) : (i + (next ? 1 : n - 1)) % n;
        String k = key(songs.get(i)), base = currentKey(feed);
        SharedPreferences.Editor e = Suite.prefs(c).edit();
        if (k.equals(base)) e.remove("pick_" + widgetId).remove("pickBase_" + widgetId);
        else e.putString("pick_" + widgetId, k).putString("pickBase_" + widgetId, base);
        e.apply();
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
        boolean archive = archiveOn(c, widgetId);
        // The module tab stays lit; Archive lights up on top of it to show that module's archive.
        int[][] tabs = {{R.id.tabCrp, R.id.tabCrpBg, R.id.tabCrpText}, {R.id.tabSrp, R.id.tabSrpBg, R.id.tabSrpText}, {R.id.tabArc, R.id.tabArcBg, R.id.tabArcText}};
        String[] names = {"crp", "srp", "arc"};
        for (int i = 0; i < tabs.length; i++) {
            boolean on = names[i].equals("arc") ? archive : names[i].equals(tab);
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
        String module = tab.equals("srp") ? "Song Rider" : "Chord Rider";
        v.setContentDescription(R.id.tabArc, archive ? "Archive on, showing archived " + module + " songs. Tap to show " + module + " songs." : "Show archived " + module + " songs");
        v.setTextViewText(R.id.empty, feed == null ? notLinkedWords(c) + "."
            : archive ? "No archived " + module + " songs. Songs you move to the Archive in " + module + " show here."
            : "No " + module + " songs yet.");
        v.setTextColor(R.id.empty, pal.muted);
        v.setOnClickPendingIntent(R.id.empty, open(c, tab, null, null));
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
        Intent template = new Intent(c, OpenActivity.class).setData(Uri.parse("songridersuite://song/" + widgetId))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setPendingIntentTemplate(R.id.list, PendingIntent.getActivity(c, widgetId, template, flags));
        return v;
    }

    /** The list's module tab: crp or srp. */
    static String tab(Context c, int widgetId) {
        String t = Suite.prefs(c).getString("tab_" + widgetId, null);
        if (t == null) t = Feed.app(Feed.get(c)).equals("srp") ? "srp" : "crp";
        return cleanTab(t);
    }

    static String cleanTab(String t) {
        return "srp".equals(t) ? "srp" : "crp";
    }

    /** The Archive switch: the list shows the module's archived songs instead of its songs. */
    static boolean archiveOn(Context c, int widgetId) {
        return Suite.prefs(c).getBoolean("arc_" + widgetId, false);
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
        // Play and Stop work like the song bar's: the song open in the suite plays right here when it has an audio copy.
        JSONObject cur = null;
        try { JSONObject x = Feed.current(feed); if (x != null) cur = new JSONObject(x.toString()).put("app", Feed.app(feed)); } catch (JSONException ignored) {}
        boolean pauseNow = choice.equals("play") && PlayerService.isThis(cur) && PlayerService.PLAYING.equals(PlayerService.state);
        v.setImageViewResource(R.id.oneCtlIcon, rec ? R.drawable.ic_mic : choice.equals("play") ? (pauseNow ? R.drawable.ic_pause : R.drawable.ic_play) : R.drawable.ic_stop);
        if (rec) control(v, R.id.oneCtlBg, R.id.oneCtlRing, R.id.oneCtlIcon, 0xFFC62828, 255, 0xFFFFD7D7, 0xFFFFFFFF);
        else control(v, R.id.oneCtlBg, R.id.oneCtlRing, R.id.oneCtlIcon, pal.accent, 255, pal.onAccent, pal.onAccent);
        if (pauseNow) v.setTextViewText(R.id.oneLabel, "Pause");
        String project = cur == null || cur.isNull("id") ? null : cur.optString("id", null);
        if (choice.equals("play")) v.setOnClickPendingIntent(R.id.one, playTap(c, cur, actionPage(feed, "play"), project));
        else if (choice.equals("stop") && PlayerService.active()) v.setOnClickPendingIntent(R.id.one, PlayerService.command(c, PlayerService.ACTION_STOP));
        else v.setOnClickPendingIntent(R.id.one, open(c, actionPage(feed, choice), choice, null));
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
