package com.songridersuite.widget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;

/** A one-button widget (1x1): a module, Record a take, Play or Stop, picked in ButtonConfigActivity. */
public class ButtonWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) manager.updateAppWidget(id, Widgets.button(context, id));
        RefreshJob.periodic(context);
    }

    @Override
    public void onDeleted(Context context, int[] ids) {
        for (int id : ids) Suite.prefs(context).edit().remove("btn_" + id).apply();
    }

    @Override
    public void onDisabled(Context context) {
        RefreshJob.stopIfNoWidgets(context);
    }
}
