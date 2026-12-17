package com.songridersuite.widget;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.Intent;
import android.graphics.Typeface;
import android.os.Bundle;
import android.util.TypedValue;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/** Picks what a one-button widget does, when it is added (and from "Reconfigure" on Android 12+). */
public class ButtonConfigActivity extends Activity {
    private int widgetId = AppWidgetManager.INVALID_APPWIDGET_ID;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        setResult(RESULT_CANCELED);
        widgetId = getIntent().getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        if (widgetId == AppWidgetManager.INVALID_APPWIDGET_ID) { finish(); return; }
        int pad = Math.round(20 * getResources().getDisplayMetrics().density);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(pad, pad, pad, pad);
        TextView title = new TextView(this);
        title.setText("What should this button do?");
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setPadding(0, 0, 0, pad / 2);
        col.addView(title);
        for (String[] b : Widgets.BUTTONS) {
            Button btn = new Button(this);
            btn.setText(b[0].equals("record") ? "Record a take (current song or a new one)" : b[0].equals("play") ? "Play the song in view"
                : b[0].equals("stop") ? "Stop" : "Open " + b[1]);
            btn.setOnClickListener(v -> pick(b[0]));
            col.addView(btn);
        }
        ScrollView scroll = new ScrollView(this);
        scroll.setFitsSystemWindows(true);
        scroll.addView(col);
        setContentView(scroll);
    }

    private void pick(String choice) {
        Suite.prefs(this).edit().putString("btn_" + widgetId, choice).apply();
        AppWidgetManager.getInstance(this).updateAppWidget(widgetId, Widgets.button(this, widgetId));
        RefreshJob.periodic(this);
        setResult(RESULT_OK, new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId));
        finish();
    }
}
