package com.songridersuite.widget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;

/**
 * The main widget. Short: Chord Rider, Baby DAW and Song Rider circles over Track Master and Scale Rider bars.
 * Taller: the song in view (cloud-save dot, Play, Stop, Record a take) on top. Taller still: a scrolling list of
 * Chord Rider or Song Rider songs in between; tap one to open it.
 */
public class SuiteWidget extends AppWidgetProvider {
    static final String ACTION_REFRESH = "com.songridersuite.widget.REFRESH";
    static final String ACTION_TAB = "com.songridersuite.widget.TAB";
    static final String ACTION_STEP = "com.songridersuite.widget.STEP";

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) manager.updateAppWidget(id, Widgets.suite(context, id, manager.getAppWidgetOptions(id)));
        RefreshJob.periodic(context);
        RefreshJob.now(context);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        manager.updateAppWidget(id, Widgets.suite(context, id, options));
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        int id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        if (ACTION_REFRESH.equals(action)) {
            RefreshJob.now(context);
            return;
        }
        if (ACTION_STEP.equals(action) && id != AppWidgetManager.INVALID_APPWIDGET_ID) {
            Widgets.step(context, id, !"prev".equals(intent.getStringExtra("value")));
            AppWidgetManager m = AppWidgetManager.getInstance(context);
            m.updateAppWidget(id, Widgets.suite(context, id, m.getAppWidgetOptions(id)));
            return;
        }
        if (ACTION_TAB.equals(action) && id != AppWidgetManager.INVALID_APPWIDGET_ID) {
            // Chord Rider / Song Rider pick the module; Archive switches that module's archive on or off.
            // The ‹ › arrows follow the list: a song picked from the old list is dropped when the list they step
            // through changes (Archive on or off, or the other module's archive).
            String value = intent.getStringExtra("value");
            if ("arc".equals(value)) {
                Suite.prefs(context).edit().putBoolean("arc_" + id, !Widgets.archiveOn(context, id)).apply();
                Widgets.clearPick(context, id);
            } else {
                String tab = Widgets.cleanTab(value);
                if (Widgets.archiveOn(context, id) && !tab.equals(Widgets.tab(context, id))) Widgets.clearPick(context, id);
                Suite.prefs(context).edit().putString("tab_" + id, tab).apply();
            }
            AppWidgetManager m = AppWidgetManager.getInstance(context);
            m.updateAppWidget(id, Widgets.suite(context, id, m.getAppWidgetOptions(id)));
            m.notifyAppWidgetViewDataChanged(id, R.id.list);
            return;
        }
        super.onReceive(context, intent);
    }

    @Override
    public void onDeleted(Context context, int[] ids) {
        for (int id : ids) Suite.prefs(context).edit().remove("tab_" + id).remove("arc_" + id).remove("pick_" + id).remove("pickBase_" + id).apply();
    }

    @Override
    public void onDisabled(Context context) {
        RefreshJob.stopIfNoWidgets(context);
    }

    /** Redraws every Song Rider Suite widget (after the skin, site or songs change). */
    static void updateAll(Context context) {
        Widgets.updateAll(context);
    }
}
