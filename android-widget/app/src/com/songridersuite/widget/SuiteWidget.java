package com.songridersuite.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.widget.RemoteViews;

/** The home-screen widget: Chord Rider, Baby DAW and Song Rider circles over Track Master and Scale Rider bars. */
public class SuiteWidget extends AppWidgetProvider {
    private static final String[] PIECES = {"crp", "bd", "srp", "tm", "sr"};
    private static final String[] LABELS = {"Chord Rider", "Baby DAW", "Song Rider", "Track Master", "Scale Rider"};

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) manager.updateAppWidget(id, views(context));
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        manager.updateAppWidget(id, views(context));
    }

    /** Redraws every Song Rider Suite widget (after the skin or site changes). */
    static void updateAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, SuiteWidget.class));
        if (ids.length > 0) manager.updateAppWidget(ids, views(context));
    }

    static RemoteViews views(Context context) {
        String skin = Suite.skin(context);
        RemoteViews v = new RemoteViews(context.getPackageName(), R.layout.widget);
        v.setImageViewResource(R.id.bg, Suite.drawable(context, "bg", skin));
        int[] viewIds = {R.id.crp, R.id.bd, R.id.srp, R.id.tm, R.id.sr};
        for (int i = 0; i < PIECES.length; i++) {
            v.setImageViewResource(viewIds[i], Suite.drawable(context, PIECES[i], skin));
            v.setContentDescription(viewIds[i], "Open " + LABELS[i]);
            v.setOnClickPendingIntent(viewIds[i], open(context, PIECES[i], i));
        }
        return v;
    }

    private static PendingIntent open(Context context, String page, int requestCode) {
        Intent i = new Intent(context, OpenActivity.class)
            .setData(Uri.parse("songridersuite://open/" + page))
            .putExtra(OpenActivity.EXTRA_PAGE, page)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(context, requestCode, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
