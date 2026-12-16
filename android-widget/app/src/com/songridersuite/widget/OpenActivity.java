package com.songridersuite.widget;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Bundle;
import android.widget.Toast;

import java.util.List;

/**
 * Opens the suite on the page a widget button names. It prefers the installed Song Rider Suite web app
 * (Chrome installs it as an "org.chromium.webapk..." app), then Chrome (where the songs are stored),
 * then whatever browser the phone uses.
 */
public class OpenActivity extends Activity {
    static final String EXTRA_PAGE = "page";

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        String page = getIntent().getStringExtra(EXTRA_PAGE);
        if (page == null && getIntent().getData() != null) page = getIntent().getData().getLastPathSegment();
        open(this, Suite.pageUrl(this, page == null ? "crp" : page));
        finish();
    }

    static void open(Activity a, String url) {
        Intent view = new Intent(Intent.ACTION_VIEW, Uri.parse(url))
            .addCategory(Intent.CATEGORY_BROWSABLE)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        String pkg = bestApp(a.getPackageManager(), view);
        if (pkg != null) view.setPackage(pkg);
        try {
            a.startActivity(view);
        } catch (ActivityNotFoundException e) {
            view.setPackage(null);
            try {
                a.startActivity(view);
            } catch (ActivityNotFoundException e2) {
                Toast.makeText(a, "No browser found to open Song Rider Suite", Toast.LENGTH_LONG).show();
            }
        }
    }

    private static String bestApp(PackageManager pm, Intent view) {
        List<ResolveInfo> apps = pm.queryIntentActivities(view, PackageManager.MATCH_ALL);
        String chrome = null;
        for (ResolveInfo r : apps) {
            String p = r.activityInfo.packageName;
            if (p.startsWith("org.chromium.webapk.")) return p;
            if (p.equals("com.android.chrome")) chrome = p;
        }
        return chrome;
    }
}
