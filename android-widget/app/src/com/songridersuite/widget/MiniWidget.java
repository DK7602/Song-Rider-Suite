package com.songridersuite.widget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;

/** The mini widget: just the Chord Rider, Baby DAW and Song Rider circles. */
public class MiniWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) manager.updateAppWidget(id, Widgets.mini(context));
        RefreshJob.periodic(context);
    }

    @Override
    public void onDisabled(Context context) {
        RefreshJob.stopIfNoWidgets(context);
    }
}
