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
 * Opens the suite on the page a widget button names. It prefers the installed Song Rider Suite app
 * (Chrome installs it as an "org.chromium.webapk..." app), then Chrome (where the songs are stored),
 * then whatever browser the phone uses.
 */
public class OpenActivity extends Activity {
    static final String EXTRA_PAGE = "page", EXTRA_ACTION = "action", EXTRA_PROJECT = "project", EXTRA_NEW = "isNew";

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        Intent in = getIntent();
        String page = in.getStringExtra(EXTRA_PAGE);
        if (page == null) page = "crp";
        String action = in.getStringExtra(EXTRA_ACTION);
        if (action != null && !action.equals("play") && !action.equals("stop") && !action.equals("record")) action = null;
        // Playing or recording in the suite: stop a song the widget is playing on the phone, so two don't play at once.
        if (("play".equals(action) || "record".equals(action)) && PlayerService.active()) {
            try { startService(new Intent(this, PlayerService.class).setAction(PlayerService.ACTION_STOP)); } catch (RuntimeException ignored) {}
        }
        open(this, Suite.url(this, page, action, in.getStringExtra(EXTRA_PROJECT), in.getBooleanExtra(EXTRA_NEW, false)));
        RefreshJob.afterOpen(this); // the song list catches up while you use the suite
        finish();
    }

    static void open(Activity a, String url) {
        Intent view = new Intent(Intent.ACTION_VIEW, Uri.parse(url))
            .addCategory(Intent.CATEGORY_BROWSABLE)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        ResolveInfo app = bestApp(a.getPackageManager(), url);
        if (app != null) view.setPackage(app.activityInfo.packageName);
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

    /**
     * The app a page opens in: the installed Song Rider Suite app first, then Chrome, then null (the phone's
     * default browser). The installed app is the one that answers links to this site only: Chrome makes
     * it as "org.chromium.webapk...", other browsers name theirs differently, so a link filter naming the
     * site counts as well.
     */
    static ResolveInfo bestApp(PackageManager pm, String url) {
        Intent view = new Intent(Intent.ACTION_VIEW, Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE);
        List<ResolveInfo> apps = pm.queryIntentActivities(view, PackageManager.MATCH_ALL | PackageManager.GET_RESOLVED_FILTER);
        ResolveInfo siteApp = null, chrome = null;
        for (ResolveInfo r : apps) {
            String p = r.activityInfo.packageName;
            if (p.startsWith("org.chromium.webapk.")) return r;
            if (siteApp == null && isSiteApp(r)) siteApp = r;
            if (p.equals("com.android.chrome")) chrome = r;
        }
        return siteApp != null ? siteApp : chrome;
    }

    /** True for the installed web app, false for a browser (or null). */
    static boolean isInstalledApp(ResolveInfo r) {
        return r != null && (r.activityInfo.packageName.startsWith("org.chromium.webapk.") || isSiteApp(r));
    }

    private static boolean isSiteApp(ResolveInfo r) {
        return r.filter != null && r.filter.countDataAuthorities() > 0 && !r.activityInfo.packageName.equals("com.android.chrome");
    }
}
