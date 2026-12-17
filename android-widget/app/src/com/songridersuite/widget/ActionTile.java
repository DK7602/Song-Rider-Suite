package com.songridersuite.widget;

import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

import org.json.JSONObject;

/**
 * Quick Settings tiles (swipe down twice, tap the pencil, drag them in): Record a take, Play the song in view, and
 * Song Rider Suite (opens the song in view). Each opens the suite like the widget's buttons do.
 */
public abstract class ActionTile extends TileService {
    /** null opens the song in view; otherwise play / record. */
    abstract String action();

    @Override
    public void onStartListening() {
        Tile t = getQsTile();
        if (t == null) return;
        t.setState(Tile.STATE_INACTIVE);
        if (Build.VERSION.SDK_INT >= 29) {
            JSONObject cur = Feed.current(Feed.get(this));
            t.setSubtitle(cur == null ? null : cur.optString("name", null));
        }
        t.updateTile();
    }

    @Override
    public void onClick() {
        if (isLocked()) unlockAndRun(this::go);
        else go();
    }

    private void go() {
        JSONObject feed = Feed.get(this), cur = Feed.current(feed);
        String a = action();
        String page = a == null ? Feed.app(feed) : Widgets.actionPage(feed, a);
        String project = a == null && cur != null && !cur.isNull("id") ? cur.optString("id", null) : null;
        Intent i = Widgets.openIntent(this, page, a, project, false);
        if (Build.VERSION.SDK_INT >= 34) {
            startActivityAndCollapse(PendingIntent.getActivity(this, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        } else {
            startActivityAndCollapseCompat(i);
        }
    }

    @SuppressWarnings("deprecation")
    private void startActivityAndCollapseCompat(Intent i) {
        startActivityAndCollapse(i);
    }

    public static class Record extends ActionTile {
        @Override String action() { return "record"; }
    }

    public static class Play extends ActionTile {
        @Override String action() { return "play"; }
    }

    public static class Open extends ActionTile {
        @Override String action() { return null; }
    }
}
