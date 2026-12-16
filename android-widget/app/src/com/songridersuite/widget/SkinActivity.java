package com.songridersuite.widget;

import android.app.Activity;
import android.net.Uri;
import android.os.Bundle;
import android.widget.Toast;

/** songridersuite://skin/<skin-id>, sent by the suite when a skin is picked: redraw the widget in it. */
public class SkinActivity extends Activity {
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        Uri data = getIntent().getData();
        String skin = data == null ? null : data.getLastPathSegment();
        if (skin != null && Suite.isSkin(skin)) {
            Suite.setSkin(this, skin);
            SuiteWidget.updateAll(this);
            Toast.makeText(this, "Widget now matches " + Suite.skinName(skin), Toast.LENGTH_SHORT).show();
        }
        finish();
    }
}
