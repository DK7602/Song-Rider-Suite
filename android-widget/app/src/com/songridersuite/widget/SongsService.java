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

/** The rows of the widget's song list (Chord Rider or Song Rider songs, or the Archive of both, newest first). */
public class SongsService extends RemoteViewsService {
    @Override
    public RemoteViewsFactory onGetViewFactory(Intent intent) {
        return new Rows(getApplicationContext(), intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, 0));
    }

    static final class Rows implements RemoteViewsFactory {
        private final Context c;
        private final int widgetId;
        private final List<JSONObject> rows = new ArrayList<>();
        private String tab = "crp", currentId = null, currentSrpId = null;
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
            currentId = currentOf(feed, tab.equals("arc") ? "crp" : tab);
            currentSrpId = currentOf(feed, "srp");
            if (tab.equals("arc")) {
                rows.addAll(Feed.archived(feed));
                return;
            }
            JSONArray list = Feed.list(feed, tab);
            for (int i = 0; i < list.length(); i++) {
                JSONObject o = list.optJSONObject(i);
                if (o != null && !o.optString("id", "").isEmpty()) rows.add(o);
            }
        }

        private static String currentOf(JSONObject feed, String part) {
            JSONObject p = Feed.part(feed, part);
            JSONObject cur = p == null ? null : p.optJSONObject("current");
            return cur == null || cur.isNull("id") ? null : cur.optString("id", null);
        }

        @Override public void onDestroy() { rows.clear(); }

        @Override public int getCount() { return rows.size(); }

        @Override
        public RemoteViews getViewAt(int position) {
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.song_item);
            if (position < 0 || position >= rows.size()) return v;
            JSONObject o = rows.get(position);
            String id = o.optString("id"), name = o.optString("name", "Untitled");
            // Archive rows carry their page (crp or srp); the other tabs are one page.
            String page = tab.equals("arc") ? o.optString("app", "crp") : tab;
            boolean current = id.equals(page.equals("srp") ? currentSrpId : currentId);
            v.setTextViewText(R.id.itemName, current ? "▶ " + name : name);
            v.setTextColor(R.id.itemName, current ? pal.accent : pal.text);
            String detail = o.optString("detail", "");
            if (tab.equals("arc")) detail = Suite.pageName(page) + (detail.isEmpty() ? "" : " · " + detail);
            v.setTextViewText(R.id.itemDetail, detail);
            v.setTextColor(R.id.itemDetail, pal.muted);
            v.setTextViewText(R.id.itemWhen, Feed.shortAgo(o.optLong("updatedAt", 0)));
            v.setTextColor(R.id.itemWhen, pal.muted);
            v.setContentDescription(R.id.item, "Open " + name);
            v.setOnClickFillInIntent(R.id.item, tapOf(position));
            return v;
        }

        /** What tapping a row opens: its page (crp or srp; Archive rows carry their own) and song. */
        Intent tapOf(int position) {
            JSONObject o = rows.get(position);
            return new Intent()
                .putExtra(OpenActivity.EXTRA_PAGE, tab.equals("arc") ? o.optString("app", "crp") : tab)
                .putExtra(OpenActivity.EXTRA_PROJECT, o.optString("id"));
        }

        @Override public RemoteViews getLoadingView() { return null; }
        @Override public int getViewTypeCount() { return 1; }
        @Override public long getItemId(int position) { return position < rows.size() ? (rows.get(position).optString("app", tab) + "|" + rows.get(position).optString("id")).hashCode() : position; }
        @Override public boolean hasStableIds() { return true; }
    }
}
