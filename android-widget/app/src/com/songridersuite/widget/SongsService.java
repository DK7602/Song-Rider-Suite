package com.songridersuite.widget;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** The rows of the widget's song list (Chord Rider or Song Rider songs, newest first). */
public class SongsService extends RemoteViewsService {
    @Override
    public RemoteViewsFactory onGetViewFactory(Intent intent) {
        return new Rows(getApplicationContext(), intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, 0));
    }

    static final class Rows implements RemoteViewsFactory {
        private final Context c;
        private final int widgetId;
        private final List<JSONObject> rows = new ArrayList<>();
        private String tab = "crp", currentId = null;
        private Suite.Palette pal;

        Rows(Context c, int widgetId) {
            this.c = c;
            this.widgetId = widgetId;
        }

        @Override public void onCreate() {}

        @Override
        public void onDataSetChanged() {
            rows.clear();
            JSONObject feed = Feed.get(c);
            tab = Widgets.tab(c, widgetId);
            pal = new Suite.Palette(c, Suite.skin(c));
            JSONObject part = Feed.part(feed, tab);
            JSONObject cur = part == null ? null : part.optJSONObject("current");
            currentId = cur == null || cur.isNull("id") ? null : cur.optString("id", null);
            JSONArray list = Feed.list(feed, tab);
            for (int i = 0; i < list.length(); i++) {
                JSONObject o = list.optJSONObject(i);
                if (o != null && !o.optString("id", "").isEmpty()) rows.add(o);
            }
        }

        @Override public void onDestroy() { rows.clear(); }

        @Override public int getCount() { return rows.size(); }

        @Override
        public RemoteViews getViewAt(int position) {
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.song_item);
            if (position < 0 || position >= rows.size()) return v;
            JSONObject o = rows.get(position);
            String id = o.optString("id"), name = o.optString("name", "Untitled");
            boolean current = id.equals(currentId);
            v.setTextViewText(R.id.itemName, current ? "▶ " + name : name);
            v.setTextColor(R.id.itemName, current ? pal.accent : pal.text);
            v.setTextViewText(R.id.itemDetail, o.optString("detail", ""));
            v.setTextColor(R.id.itemDetail, pal.muted);
            v.setTextViewText(R.id.itemWhen, Feed.shortAgo(o.optLong("updatedAt", 0)));
            v.setTextColor(R.id.itemWhen, pal.muted);
            v.setContentDescription(R.id.item, "Open " + name);
            v.setOnClickFillInIntent(R.id.item, new Intent()
                .putExtra(OpenActivity.EXTRA_PAGE, tab)
                .putExtra(OpenActivity.EXTRA_PROJECT, id));
            return v;
        }

        @Override public RemoteViews getLoadingView() { return null; }
        @Override public int getViewTypeCount() { return 1; }
        @Override public long getItemId(int position) { return position < rows.size() ? rows.get(position).optString("id").hashCode() : position; }
        @Override public boolean hasStableIds() { return true; }
    }
}
