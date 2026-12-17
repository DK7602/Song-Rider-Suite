// Runs the widget's real code on Robolectric's Android 15 (see check/run.sh): builds every layout the widget shows,
// the song rows, the providers and the settings screens, and draws the widgets to PNGs (outDir) to look at.
package com.songridersuite.widget;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

import android.app.Application;
import android.app.Notification;
import android.app.NotificationManager;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.os.Bundle;
import android.os.Looper;
import android.view.View;
import android.view.ViewGroup;
import android.widget.BaseAdapter;
import android.widget.FrameLayout;
import android.widget.ListView;
import android.widget.RemoteViews;
import android.widget.TextView;

import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.GraphicsMode;
import org.robolectric.android.controller.ServiceController;
import org.robolectric.shadows.ShadowMediaPlayer;
import org.robolectric.shadows.util.DataSource;

import java.io.File;
import java.io.FileOutputStream;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, qualifiers = "w411dp-h891dp-xxhdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
public class WidgetCheck {
    static final String FEED = "{\"v\":1,\"app\":\"crp\",\"skin\":\"black-label-plain\",\"at\":" + (System.currentTimeMillis() - 120000) + ","
        + "\"crp\":{\"current\":{\"id\":\"p1\",\"name\":\"Midnight Ride\",\"detail\":\"92 BPM · Am\"},\"list\":["
        + "{\"id\":\"p1\",\"name\":\"Midnight Ride\",\"detail\":\"92 BPM · Am\",\"updatedAt\":" + (System.currentTimeMillis() - 300000) + "},"
        + "{\"id\":\"p2\",\"name\":\"Summer Hook\",\"detail\":\"104 BPM · G\",\"updatedAt\":" + (System.currentTimeMillis() - 7200000) + "},"
        + "{\"id\":\"p3\",\"name\":\"Gospel Sunday\",\"detail\":\"76 BPM · Eb\",\"updatedAt\":" + (System.currentTimeMillis() - 90000000L) + "},"
        + "{\"id\":\"p4\",\"name\":\"Late Night Freestyle\",\"detail\":\"88 BPM · F#m\",\"updatedAt\":" + (System.currentTimeMillis() - 300000000L) + "}],"
        + "\"archived\":[{\"id\":\"a1\",\"name\":\"Old Demo\",\"detail\":\"80 BPM\",\"updatedAt\":" + (System.currentTimeMillis() - 1000000000L) + "}],"
        + "\"sync\":{\"signedIn\":true,\"state\":\"ok\",\"pending\":0}},"
        + "\"srp\":{\"current\":{\"id\":\"s1\",\"name\":\"Verse Ideas\",\"detail\":\"95 BPM\"},\"list\":[{\"id\":\"s1\",\"name\":\"Verse Ideas\",\"detail\":\"95 BPM\",\"updatedAt\":1}],"
        + "\"archived\":[{\"id\":\"a2\",\"name\":\"Retired Hook\",\"detail\":\"\",\"updatedAt\":" + (System.currentTimeMillis() - 50000000L) + "},"
        + "{\"id\":\"a3\",\"name\":\"Older Verse\",\"detail\":\"70 BPM\",\"updatedAt\":" + (System.currentTimeMillis() - 90000000L) + "}],"
        + "\"sync\":{\"signedIn\":true,\"state\":\"pending\",\"pending\":1}}}";
    Application c;
    File out;

    @Before
    public void setUp() {
        c = RuntimeEnvironment.getApplication();
        out = new File(System.getProperty("outDir", "/tmp"));
        out.mkdirs();
        Suite.prefs(c).edit().clear().putString(Feed.PREF_FEED, FEED).putString("skin", "black-label-plain").commit();
        PlayerService.state = PlayerService.playingKey = PlayerService.playingName = "";
    }

    View apply(RemoteViews rv, int wDp, int hDp) {
        FrameLayout parent = new FrameLayout(c);
        View v = rv.apply(c, parent);
        float d = c.getResources().getDisplayMetrics().density;
        int w = Math.round(wDp * d), h = Math.round(hDp * d);
        v.measure(View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(h, View.MeasureSpec.EXACTLY));
        v.layout(0, 0, w, h);
        return v;
    }

    /** On a phone the launcher fills the list from SongsService; do the same here so the rows are drawn in place. */
    void fillList(View widget, int widgetId) {
        ListView lv = widget.findViewById(R.id.list);
        SongsService.Rows rows = new SongsService.Rows(c, widgetId);
        rows.onCreate();
        rows.onDataSetChanged();
        lv.setAdapter(new BaseAdapter() {
            @Override public int getCount() { return rows.getCount(); }
            @Override public Object getItem(int i) { return null; }
            @Override public long getItemId(int i) { return rows.getItemId(i); }
            @Override public View getView(int i, View old, ViewGroup parent) { return rows.getViewAt(i).apply(c, parent); }
        });
        widget.measure(View.MeasureSpec.makeMeasureSpec(widget.getWidth(), View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(widget.getHeight(), View.MeasureSpec.EXACTLY));
        widget.layout(0, 0, widget.getWidth(), widget.getHeight());
        assertEquals(rows.getCount() > 0 ? View.GONE : View.VISIBLE, widget.findViewById(R.id.empty).getVisibility());
        assertTrue("rows are drawn in the list", rows.getCount() == 0 || lv.getChildCount() > 0);
    }

    void png(View v, String name) throws Exception {
        Bitmap b = Bitmap.createBitmap(v.getWidth(), v.getHeight(), Bitmap.Config.ARGB_8888);
        v.draw(new Canvas(b));
        try (FileOutputStream f = new FileOutputStream(new File(out, name + ".png"))) { b.compress(Bitmap.CompressFormat.PNG, 100, f); }
    }

    @Test
    public void everyLayoutApplies() throws Exception {
        for (String skin : new String[]{"black-label-plain", "candy-pop", "studio-pastel", "rider-blood-light"}) {
            Suite.prefs(c).edit().putString("skin", skin).commit();
            View song = apply(Widgets.suiteLayout(c, 7, R.layout.widget_song), 340, 190);
            assertEquals("Midnight Ride", ((TextView) song.findViewById(R.id.songName)).getText().toString());
            png(song, "song-" + skin);
            View list = apply(Widgets.suiteLayout(c, 7, R.layout.widget_list), 340, 330);
            fillList(list, 7);
            assertNotNull(list.findViewById(R.id.list));
            png(list, "list-" + skin);
            png(apply(Widgets.suiteLayout(c, 7, R.layout.widget), 340, 150), "compact-" + skin);
            png(apply(Widgets.mini(c), 200, 90), "mini-" + skin);
            for (String b : new String[]{"record", "play", "crp", "tm"}) {
                Suite.prefs(c).edit().putString("btn_9", b).commit();
                png(apply(Widgets.button(c, 9), 80, 80), "button-" + b + "-" + skin);
            }
        }
    }

    @Test
    public void songRowsBuild() throws Exception {
        SongsService.Rows rows = new SongsService.Rows(c, 7);
        rows.onCreate();
        rows.onDataSetChanged();
        assertEquals(4, rows.getCount());
        for (int i = 0; i < rows.getCount(); i++) {
            View row = apply(rows.getViewAt(i), 320, 44);
            String name = ((TextView) row.findViewById(R.id.itemName)).getText().toString();
            if (i == 0) assertEquals("▶ Midnight Ride", name);
            png(row, "row-" + i);
        }
        Suite.prefs(c).edit().putString("tab_7", "srp").commit();
        rows.onDataSetChanged();
        assertEquals(1, rows.getCount());
    }

    @Test
    public void responsiveSizesAndUrls() {
        RemoteViews rv = Widgets.suite(c, 7, new Bundle());
        assertNotNull(rv);
        String u = Suite.url(c, "bd", "record", null, false);
        assertTrue(u, u.startsWith(Suite.DEFAULT_SITE + "/?workspace=baby-daw&srsWidget=1&srsWidgetSkin="));
        assertTrue(u, u.contains("&srsWidgetFeed=" + Suite.token(c) + "&srsAction=record"));
        assertTrue(Suite.token(c).matches("[A-Za-z0-9_-]{32}"));
        String p = Suite.url(c, "srp", null, "a b/c", false);
        assertTrue(p, p.contains("/song-rider/index.html?crpMode=1&srsWidget=1") && p.endsWith("&srsProject=a%20b%2Fc"));
        assertEquals("bd", Widgets.actionPage(Feed.get(c), "record"));
        assertEquals("crp", Widgets.actionPage(Feed.get(c), "play"));
        Feed.Sync s = Feed.sync(c, Feed.get(c));
        assertEquals(Feed.AMBER, s.color);
        assertTrue(s.label, s.label.startsWith("1 song not uploaded"));
    }

    @Test
    public void providersUpdateWithoutCrashing() {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        org.robolectric.shadows.ShadowAppWidgetManager sm = org.robolectric.Shadows.shadowOf(m);
        int a = sm.createWidget(SuiteWidget.class, R.layout.widget_song);
        int b = sm.createWidget(MiniWidget.class, R.layout.widget_mini);
        Suite.prefs(c).edit().putString("btn_99", "play").commit();
        Widgets.updateAll(c);
        assertTrue(Widgets.any(c));
        new SuiteWidget().onReceive(c, new Intent(SuiteWidget.ACTION_TAB).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, a).putExtra("value", "srp"));
        assertEquals("srp", Suite.prefs(c).getString("tab_" + a, null));
        new SuiteWidget().onReceive(c, new Intent(SuiteWidget.ACTION_REFRESH));
        RefreshJob.periodic(c);
        RefreshJob.afterOpen(c);
    }

    @Test
    public void settingsScreenOpens() {
        Robolectric.buildActivity(MainActivity.class).setup();
        Robolectric.buildActivity(ButtonConfigActivity.class, new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, 5)).setup();
    }

    @Test
    public void buttonLabelShows() { // a 1x1 Record button says "Record", in full
        Suite.prefs(c).edit().putString("btn_9", "record").commit();
        View v = apply(Widgets.button(c, 9), 80, 80);
        TextView t = v.findViewById(R.id.oneLabel);
        assertEquals(View.VISIBLE, t.getVisibility());
        assertTrue(t.getHeight() > 0);
        assertEquals("Record", t.getText().toString());
        try { png(v, "button-record-label"); } catch (Exception e) { throw new RuntimeException(e); }
    }

    @Test
    public void tabsSwitchTheList() {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int id = org.robolectric.Shadows.shadowOf(m).createWidget(SuiteWidget.class, R.layout.widget_list);
        // Chord Rider / Song Rider pick the module; Archive switches to that module's archive and back.
        String[] taps = {"srp", "crp", "arc", "srp", "arc", "crp"};
        String[] tabAfter = {"srp", "crp", "crp", "srp", "srp", "crp"};
        boolean[] archiveAfter = {false, false, true, true, false, false};
        int[] rowsAfter = {1, 4, 1, 2, 1, 4};
        for (int k = 0; k < taps.length; k++) {
            String want = taps[k];
            View v = apply(Widgets.suiteLayout(c, id, R.layout.widget_list), 340, 330);
            org.robolectric.Shadows.shadowOf(c).clearBroadcastIntents();
            v.findViewById(want.equals("crp") ? R.id.tabCrp : want.equals("srp") ? R.id.tabSrp : R.id.tabArc).performClick();
            java.util.List<Intent> sent = org.robolectric.Shadows.shadowOf(c).getBroadcastIntents();
            assertEquals("one broadcast per tap", 1, sent.size());
            assertEquals(want, sent.get(0).getStringExtra("value"));
            new SuiteWidget().onReceive(c, sent.get(0));
            assertEquals(tabAfter[k], Widgets.tab(c, id));
            assertEquals(archiveAfter[k], Widgets.archiveOn(c, id));
            SongsService.Rows rows = new SongsService.Rows(c, id);
            rows.onDataSetChanged();
            assertEquals("after tapping " + want, rowsAfter[k], rows.getCount());
        }
    }

    /** Archive shows the archive of the module that is lit (Chord Rider or Song Rider); rows open in that module. */
    @Test
    public void archiveFollowsTheModuleTab() throws Exception {
        int id = org.robolectric.Shadows.shadowOf(AppWidgetManager.getInstance(c)).createWidget(SuiteWidget.class, R.layout.widget_list);
        Suite.prefs(c).edit().putString("tab_" + id, "crp").putBoolean("arc_" + id, true).commit();
        Suite.Palette pal = new Suite.Palette(c, Suite.skin(c));
        String[][][] want = {
            {{"Old Demo", "80 BPM", "crp", "a1"}},
            {{"Retired Hook", "", "srp", "a2"}, {"Older Verse", "70 BPM", "srp", "a3"}},
        };
        for (int m = 0; m < 2; m++) {
            if (m == 1) Suite.prefs(c).edit().putString("tab_" + id, "srp").commit();
            View v = apply(Widgets.suiteLayout(c, id, R.layout.widget_list), 340, 330);
            fillList(v, id);
            // The module tab and Archive are both lit; the other module is not.
            int lit = m == 0 ? R.id.tabCrpText : R.id.tabSrpText, unlit = m == 0 ? R.id.tabSrpText : R.id.tabCrpText;
            assertEquals(pal.onAccent, ((TextView) v.findViewById(lit)).getCurrentTextColor());
            assertEquals(pal.onAccent, ((TextView) v.findViewById(R.id.tabArcText)).getCurrentTextColor());
            assertEquals(pal.text, ((TextView) v.findViewById(unlit)).getCurrentTextColor());
            ListView lv = v.findViewById(R.id.list);
            SongsService.Rows rows = new SongsService.Rows(c, id);
            rows.onDataSetChanged();
            assertEquals(want[m].length, rows.getCount());
            assertEquals(want[m].length, lv.getChildCount());
            for (int i = 0; i < want[m].length; i++) {
                View row = lv.getChildAt(i);
                assertEquals(want[m][i][0], ((TextView) row.findViewById(R.id.itemName)).getText().toString());
                assertEquals(want[m][i][1], ((TextView) row.findViewById(R.id.itemDetail)).getText().toString());
                Intent tap = rows.tapOf(i);
                assertEquals(want[m][i][2], tap.getStringExtra(OpenActivity.EXTRA_PAGE));
                assertEquals(want[m][i][3], tap.getStringExtra(OpenActivity.EXTRA_PROJECT));
            }
            TextView arcTab = v.findViewById(R.id.tabArcText), crpTab = v.findViewById(R.id.tabCrpText);
            assertTrue("tab labels fit", arcTab.getLayout() != null && arcTab.getLayout().getEllipsisCount(0) == 0 && crpTab.getLayout().getEllipsisCount(0) == 0);
            assertTrue("the cloud line has room", ((TextView) v.findViewById(R.id.syncText)).getWidth() > 200 * c.getResources().getDisplayMetrics().density);
            png(v, m == 0 ? "list-archive-crp" : "list-archive-srp");
        }
        // The arrows still step through active songs only.
        for (org.json.JSONObject o : Feed.allSongs(Feed.get(c))) assertFalse(o.optString("id").startsWith("a"));
        // Nothing archived yet in that module.
        Suite.prefs(c).edit().putString(Feed.PREF_FEED, FEED.replace("\"archived\":", "\"x\":")).commit();
        View v = apply(Widgets.suiteLayout(c, id, R.layout.widget_list), 340, 330);
        fillList(v, id);
        assertTrue(((TextView) v.findViewById(R.id.empty)).getText().toString().startsWith("No archived Song Rider songs"));
        // A narrow widget still shows all three tabs in full.
        v = apply(Widgets.suiteLayout(c, id, R.layout.widget_list), 250, 330);
        for (int t : new int[]{R.id.tabCrpText, R.id.tabSrpText, R.id.tabArcText}) {
            TextView tv = v.findViewById(t);
            assertTrue(tv.getText() + " fits", tv.getLayout() != null && tv.getLayout().getEllipsisCount(0) == 0 && tv.getLayout().getLineCount() == 1);
        }
        png(v, "list-archive-narrow");
    }

    /** With Archive on, ‹ › step through the archive shown (the lit module's); off again, through the songs. */
    @Test
    public void arrowsFollowTheArchive() {
        int id = org.robolectric.Shadows.shadowOf(AppWidgetManager.getInstance(c)).createWidget(SuiteWidget.class, R.layout.widget_list);
        Suite.prefs(c).edit().putString("tab_" + id, "crp").commit();
        View v = apply(Widgets.suiteLayout(c, id, R.layout.widget_list), 340, 330);
        tapBroadcast(v, R.id.btnNext); // a pick from the songs, dropped when Archive goes on
        tapBroadcast(v, R.id.tabArc);
        v = apply(Widgets.suiteLayout(c, id, R.layout.widget_list), 340, 330);
        assertTrue(Widgets.archiveOn(c, id));
        assertEquals("Midnight Ride", songName(v));
        assertEquals("one archived song still gets arrows", View.VISIBLE, v.findViewById(R.id.btnNext).getVisibility());
        tapBroadcast(v, R.id.btnNext);
        v = apply(Widgets.suiteLayout(c, id, R.layout.widget_list), 340, 330);
        assertEquals("Old Demo", songName(v));
        assertEquals("Chord Rider · Archive · 80 BPM", ((TextView) v.findViewById(R.id.songDetail)).getText().toString());
        tapBroadcast(v, R.id.btnNext);
        v = apply(Widgets.suiteLayout(c, id, R.layout.widget_list), 340, 330);
        assertEquals("Old Demo", songName(v));
        assertEquals("crp play a1", tapOpen(v, R.id.btnPlay));
        assertEquals("bd record a1", tapOpen(v, R.id.btnRec));
        assertEquals("crp null a1", tapOpen(v, R.id.songInfo));
        // Song Rider lit: its archive.
        tapBroadcast(v, R.id.tabSrp);
        v = apply(Widgets.suiteLayout(c, id, R.layout.widget_list), 340, 330);
        assertEquals("Midnight Ride", songName(v));
        String[] seen = new String[4];
        for (int i = 0; i < 3; i++) {
            tapBroadcast(v, R.id.btnNext);
            v = apply(Widgets.suiteLayout(c, id, R.layout.widget_list), 340, 330);
            seen[i] = songName(v);
        }
        tapBroadcast(v, R.id.btnPrev);
        seen[3] = songName(apply(Widgets.suiteLayout(c, id, R.layout.widget_list), 340, 330));
        assertArrayEquals(new String[]{"Retired Hook", "Older Verse", "Retired Hook", "Older Verse"}, seen);
        assertEquals("srp play a3", tapOpen(apply(Widgets.suiteLayout(c, id, R.layout.widget_list), 340, 330), R.id.btnPlay));
        // The medium size has no tabs but follows the same switch, and says so.
        View song = apply(Widgets.suiteLayout(c, id, R.layout.widget_song), 340, 190);
        assertEquals("Song Rider · Archive · 70 BPM", ((TextView) song.findViewById(R.id.songDetail)).getText().toString());
        // Archive off: back to the songs.
        tapBroadcast(v, R.id.tabArc);
        v = apply(Widgets.suiteLayout(c, id, R.layout.widget_list), 340, 330);
        assertFalse(Widgets.archiveOn(c, id));
        assertEquals("Midnight Ride", songName(v));
        tapBroadcast(v, R.id.btnNext);
        assertEquals("Summer Hook", songName(apply(Widgets.suiteLayout(c, id, R.layout.widget_list), 340, 330)));
    }

    String songName(View v) {
        return ((TextView) v.findViewById(R.id.songName)).getText().toString();
    }

    /** Red means the server turned an upload down, and says which module and why. */
    @Test
    public void cloudDotWords() {
        String base = "{\"v\":1,\"app\":\"crp\",\"at\":" + (System.currentTimeMillis() - 240000) + ",";
        Feed.Sync s = Feed.sync(c, Feed.parse(base + "\"crp\":{\"sync\":{\"signedIn\":true,\"state\":\"ok\",\"pending\":0}},\"srp\":{\"sync\":{\"signedIn\":true,\"state\":\"error\",\"pending\":2,\"note\":\"server error 500\"}}}"));
        assertEquals(Feed.RED, s.color);
        assertEquals("Song Rider cloud save failed: server error 500 · 4m ago", s.label);
        s = Feed.sync(c, Feed.parse(base + "\"crp\":{\"sync\":{\"signedIn\":true,\"state\":\"error\",\"pending\":1,\"note\":\"signed out\"}},\"srp\":{\"sync\":{\"signedIn\":true,\"state\":\"error\",\"pending\":0}}}"));
        assertEquals("Cloud save failed: signed out · 4m ago", s.label);
        s = Feed.sync(c, Feed.parse(base + "\"crp\":{\"sync\":{\"signedIn\":true,\"state\":\"pending\",\"pending\":2}}}"));
        assertEquals(Feed.AMBER, s.color);
        assertEquals("2 songs not uploaded · 4m ago", s.label);
        s = Feed.sync(c, Feed.parse(base + "\"crp\":{\"sync\":{\"signedIn\":true,\"state\":\"ok\",\"pending\":0}}}"));
        assertEquals(Feed.GREEN, s.color);
    }

    /** Android 14+ refuses (SecurityException) jobs that need a network unless the app may read the network state. */
    @Test
    public void networkJobsHaveTheirPermission() throws Exception {
        RefreshJob.periodic(c);
        RefreshJob.afterOpen(c);
        RefreshJob.now(c);
        android.app.job.JobScheduler js = c.getSystemService(android.app.job.JobScheduler.class);
        String[] perms = c.getPackageManager().getPackageInfo(c.getPackageName(), android.content.pm.PackageManager.GET_PERMISSIONS).requestedPermissions;
        boolean has = perms != null && java.util.Arrays.asList(perms).contains("android.permission.ACCESS_NETWORK_STATE");
        assertFalse(js.getAllPendingJobs().isEmpty());
        for (android.app.job.JobInfo j : js.getAllPendingJobs())
            if (j.getNetworkType() != android.app.job.JobInfo.NETWORK_TYPE_NONE)
                assertTrue("job " + j.getId() + " needs a network: declare ACCESS_NETWORK_STATE", has);
    }

    /** Taps a widget view that sends a broadcast, and lets the provider (from the manifest) receive it once. */
    void tapBroadcast(View root, int viewId) {
        org.robolectric.Shadows.shadowOf(c).clearBroadcastIntents();
        root.findViewById(viewId).performClick();
        java.util.List<Intent> sent = org.robolectric.Shadows.shadowOf(c).getBroadcastIntents();
        assertEquals("one broadcast per tap", 1, sent.size());
        shadowOf(Looper.getMainLooper()).idle();
    }

    /** Taps a widget view that opens the suite and returns what it asked OpenActivity for: page action project. */
    String tapOpen(View root, int viewId) {
        root.findViewById(viewId).performClick();
        Intent i = org.robolectric.Shadows.shadowOf(c).getNextStartedActivity();
        assertNotNull("the tap opens the suite", i);
        return i.getStringExtra(OpenActivity.EXTRA_PAGE) + " " + i.getStringExtra(OpenActivity.EXTRA_ACTION) + " " + i.getStringExtra(OpenActivity.EXTRA_PROJECT);
    }

    /** The feed with an audio copy of Midnight Ride (the song open in the suite). */
    static String feedWithAudio() throws Exception {
        org.json.JSONObject f = new org.json.JSONObject(FEED), crp = f.getJSONObject("crp");
        crp.getJSONObject("current").put("audio", "v1").put("audioKey", "crp|p1");
        crp.getJSONArray("list").getJSONObject(0).put("audio", "v1").put("audioKey", "crp|p1");
        return f.toString();
    }

    /** Taps a widget view that should reach the player (not the suite) and returns what it asked for. */
    Intent tapPlayer(View root, int viewId) {
        shadowOf(c).clearStartedServices();
        root.findViewById(viewId).performClick();
        Intent i = shadowOf(c).getNextStartedService();
        assertNotNull("the tap reaches the player", i);
        assertEquals(PlayerService.class.getName(), i.getComponent().getClassName());
        assertNull("and does not open the suite", shadowOf(c).getNextStartedActivity());
        return i;
    }

    void waitForPlayer(String want) throws Exception {
        for (int i = 0; i < 300 && !want.equals(PlayerService.state); i++) {
            shadowOf(Looper.getMainLooper()).idle();
            Thread.sleep(10);
        }
        assertEquals(want, PlayerService.state);
    }

    String detail(View v) {
        return ((TextView) v.findViewById(R.id.songDetail)).getText().toString();
    }

    /** A song with an audio copy plays on the phone from the widget: Play, Pause, Play again, Stop; others open the suite. */
    @Test
    public void playPlaysOnThePhone() throws Exception {
        Suite.prefs(c).edit().putString(Feed.PREF_FEED, feedWithAudio()).commit();
        int id = shadowOf(AppWidgetManager.getInstance(c)).createWidget(SuiteWidget.class, R.layout.widget_list);
        View v = apply(Widgets.suiteLayout(c, id, R.layout.widget_list), 340, 330);
        assertEquals("Midnight Ride", songName(v));
        Intent play = tapPlayer(v, R.id.btnPlay);
        assertEquals(PlayerService.ACTION_PLAY, play.getAction());
        assertEquals("crp|p1", play.getStringExtra(PlayerService.EXTRA_KEY));
        assertEquals("v1", play.getStringExtra(PlayerService.EXTRA_VERSION));
        assertEquals("Midnight Ride", play.getStringExtra(PlayerService.EXTRA_NAME));
        assertEquals("crp", play.getStringExtra(PlayerService.EXTRA_PAGE));
        assertEquals("p1", play.getStringExtra(PlayerService.EXTRA_PROJECT));

        // The copy is on the phone already (an earlier play downloaded it).
        java.io.File f = AudioCache.file(c, "crp|p1", "v1");
        java.nio.file.Files.write(f.toPath(), new byte[]{0x1A, 0x45, (byte) 0xDF, (byte) 0xA3, 1, 2, 3, 4});
        ShadowMediaPlayer.addMediaInfo(DataSource.toDataSource(f.getPath()), new ShadowMediaPlayer.MediaInfo(5000, 0));
        ServiceController<PlayerService> sc = Robolectric.buildService(PlayerService.class, play).create().startCommand(0, 1);
        org.robolectric.shadows.ShadowService ss = shadowOf(sc.get());
        assertNotNull("it runs in the foreground straight away", ss.getLastForegroundNotification());
        waitForPlayer(PlayerService.PLAYING);
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        Notification n = shadowOf(nm).getNotification(PlayerService.NOTE_ID);
        assertEquals("Midnight Ride", n.extras.getCharSequence(Notification.EXTRA_TITLE).toString());
        assertEquals("Playing · Chord Rider", n.extras.getCharSequence(Notification.EXTRA_TEXT).toString());
        assertEquals("Pause", n.actions[0].title.toString());
        assertEquals("Stop", n.actions[1].title.toString());

        // The widget shows it playing, and its Play is a Pause.
        v = apply(Widgets.suiteLayout(c, id, R.layout.widget_list), 340, 330);
        assertEquals("Playing · Chord Rider · 92 BPM · Am", detail(v));
        assertEquals("Pause", v.findViewById(R.id.btnPlay).getContentDescription().toString());
        png(v, "list-playing");
        Intent pause = tapPlayer(v, R.id.btnPlay);
        assertEquals(PlayerService.ACTION_PAUSE, pause.getAction());
        sc.withIntent(pause).startCommand(0, 2);
        assertEquals(PlayerService.PAUSED, PlayerService.state);
        assertEquals("Play", shadowOf(nm).getNotification(PlayerService.NOTE_ID).actions[0].title.toString());
        v = apply(Widgets.suiteLayout(c, id, R.layout.widget_list), 340, 330);
        assertEquals("Paused · Chord Rider · 92 BPM · Am", detail(v));
        Intent resume = tapPlayer(v, R.id.btnPlay);
        assertEquals(PlayerService.ACTION_RESUME, resume.getAction());
        sc.withIntent(resume).startCommand(0, 3);
        assertEquals(PlayerService.PLAYING, PlayerService.state);

        // A 1x1 Play button follows it too.
        Suite.prefs(c).edit().putString("btn_9", "play").commit();
        View one = apply(Widgets.button(c, 9), 80, 80);
        assertEquals("Pause", ((TextView) one.findViewById(R.id.oneLabel)).getText().toString());
        assertEquals(PlayerService.ACTION_PAUSE, tapPlayer(one, R.id.one).getAction());

        // Stop stops it, and the service goes away.
        v = apply(Widgets.suiteLayout(c, id, R.layout.widget_list), 340, 330);
        Intent stop = tapPlayer(v, R.id.btnStop);
        assertEquals(PlayerService.ACTION_STOP, stop.getAction());
        sc.withIntent(stop).startCommand(0, 4);
        assertEquals("", PlayerService.state);
        assertTrue(ss.isStoppedBySelf());
        assertTrue(ss.isForegroundStopped());
        v = apply(Widgets.suiteLayout(c, id, R.layout.widget_list), 340, 330);
        assertEquals("Chord Rider · 92 BPM · Am", detail(v));
        assertEquals(PlayerService.ACTION_PLAY, tapPlayer(v, R.id.btnPlay).getAction());
        assertEquals("the 1x1 Play plays it as well", PlayerService.ACTION_PLAY, tapPlayer(apply(Widgets.button(c, 9), 80, 80), R.id.one).getAction());
        // With nothing playing, the widget's Stop opens the suite (it may be playing there).
        assertEquals("crp stop null", tapOpen(v, R.id.btnStop));

        // A song without an audio copy still opens the suite to play.
        tapBroadcast(v, R.id.btnNext);
        v = apply(Widgets.suiteLayout(c, id, R.layout.widget_list), 340, 330);
        assertEquals("Summer Hook", songName(v));
        assertEquals("crp play p2", tapOpen(v, R.id.btnPlay));
    }

    /** Song Rider songs not linked to Chord Rider play their newest take or uploaded audio, archived ones too. */
    @Test
    public void songRiderSongsPlayTheirOwnAudio() throws Exception {
        org.json.JSONObject f = new org.json.JSONObject(FEED), srp = f.getJSONObject("srp");
        srp.getJSONObject("current").put("audio", "t1").put("audioKey", "srp|s1");
        srp.getJSONArray("list").getJSONObject(0).put("audio", "t1").put("audioKey", "srp|s1");
        srp.getJSONArray("archived").getJSONObject(1).put("audio", "t9").put("audioKey", "srp|a3");
        Suite.prefs(c).edit().putString(Feed.PREF_FEED, f.toString()).commit();
        int id = shadowOf(AppWidgetManager.getInstance(c)).createWidget(SuiteWidget.class, R.layout.widget_list);
        Suite.prefs(c).edit().putString("tab_" + id, "srp").commit();
        View v = apply(Widgets.suiteLayout(c, id, R.layout.widget_list), 340, 330);
        tapBroadcast(v, R.id.btnPrev); // newest first, wrapping: Verse Ideas (Song Rider) is the last
        v = apply(Widgets.suiteLayout(c, id, R.layout.widget_list), 340, 330);
        assertEquals("Verse Ideas", songName(v));
        Intent play = tapPlayer(v, R.id.btnPlay);
        assertEquals("srp|s1", play.getStringExtra(PlayerService.EXTRA_KEY));
        assertEquals("t1", play.getStringExtra(PlayerService.EXTRA_VERSION));
        assertEquals("srp", play.getStringExtra(PlayerService.EXTRA_PAGE));
        // Song Rider's archive: the one with audio plays here, the other still opens the suite.
        tapBroadcast(v, R.id.tabArc);
        v = apply(Widgets.suiteLayout(c, id, R.layout.widget_list), 340, 330);
        tapBroadcast(v, R.id.btnNext);
        v = apply(Widgets.suiteLayout(c, id, R.layout.widget_list), 340, 330);
        assertEquals("Retired Hook", songName(v));
        assertEquals("srp play a2", tapOpen(v, R.id.btnPlay));
        tapBroadcast(v, R.id.btnNext);
        v = apply(Widgets.suiteLayout(c, id, R.layout.widget_list), 340, 330);
        assertEquals("Older Verse", songName(v));
        play = tapPlayer(v, R.id.btnPlay);
        assertEquals("srp|a3", play.getStringExtra(PlayerService.EXTRA_KEY));
        assertEquals("a3", play.getStringExtra(PlayerService.EXTRA_PROJECT));
        // The notification opens the song in Song Rider; the player says "Song Rider".
        java.io.File file = AudioCache.file(c, "srp|a3", "t9");
        java.nio.file.Files.write(file.toPath(), new byte[]{'I', 'D', '3', 3, 0, 0, 0, 0, 0, 1});
        assertTrue("any format, not only WebM", file.getName().endsWith(".audio"));
        ShadowMediaPlayer.addMediaInfo(DataSource.toDataSource(file.getPath()), new ShadowMediaPlayer.MediaInfo(5000, 0));
        ServiceController<PlayerService> sc = Robolectric.buildService(PlayerService.class, play).create().startCommand(0, 1);
        waitForPlayer(PlayerService.PLAYING);
        Notification n = shadowOf(c.getSystemService(NotificationManager.class)).getNotification(PlayerService.NOTE_ID);
        assertEquals("Older Verse", n.extras.getCharSequence(Notification.EXTRA_TITLE).toString());
        assertEquals("Playing · Song Rider", n.extras.getCharSequence(Notification.EXTRA_TEXT).toString());
        v = apply(Widgets.suiteLayout(c, id, R.layout.widget_list), 340, 330);
        assertEquals("Playing · Song Rider · Archive · 70 BPM", detail(v));
        sc.withIntent(new Intent(c, PlayerService.class).setAction(PlayerService.ACTION_STOP)).startCommand(0, 2);
        assertEquals("", PlayerService.state);
    }

    /** A Pause left on a widget after Android ended the app finds nothing playing: the player doesn't stay on. */
    @Test
    public void playerWithNothingToDoStops() {
        ServiceController<PlayerService> sc = Robolectric.buildService(PlayerService.class,
            new Intent(c, PlayerService.class).setAction(PlayerService.ACTION_PAUSE)).create().startCommand(0, 1);
        assertTrue(shadowOf(sc.get()).isStoppedBySelf());
        assertEquals("", PlayerService.state);
    }

    /** A copy that can't be downloaded: the player says so and stops (no stuck notification). */
    @Test
    public void playerGivesUpWithoutTheAudio() throws Exception {
        Suite.prefs(c).edit().putString("site", "http://127.0.0.1:9").commit();
        Intent play = new Intent(c, PlayerService.class).setAction(PlayerService.ACTION_PLAY)
            .putExtra(PlayerService.EXTRA_KEY, "crp|nope").putExtra(PlayerService.EXTRA_VERSION, "v1").putExtra(PlayerService.EXTRA_NAME, "Nope");
        ServiceController<PlayerService> sc = Robolectric.buildService(PlayerService.class, play).create().startCommand(0, 1);
        for (int i = 0; i < 300 && !shadowOf(sc.get()).isStoppedBySelf(); i++) {
            shadowOf(Looper.getMainLooper()).idle();
            Thread.sleep(10);
        }
        assertTrue(shadowOf(sc.get()).isStoppedBySelf());
        assertEquals("", PlayerService.state);
        assertTrue(org.robolectric.shadows.ShadowToast.getTextOfLatestToast().startsWith("Couldn't get this song's audio"));
    }

    /** Audio copies download once per version with the widget's code, and older versions are cleared away. */
    @Test
    public void audioCopiesDownloadOnce() throws Exception {
        com.sun.net.httpserver.HttpServer srv = com.sun.net.httpserver.HttpServer.create(new java.net.InetSocketAddress("127.0.0.1", 0), 0);
        java.util.List<String> seen = java.util.Collections.synchronizedList(new java.util.ArrayList<>());
        byte[] body = {0x1A, 0x45, (byte) 0xDF, (byte) 0xA3, 1, 2, 3, 4, 5, 6};
        srv.createContext("/api/widget/audio", ex -> {
            seen.add(ex.getRequestURI().getRawQuery() + " " + ex.getRequestHeaders().getFirst("Authorization"));
            if (ex.getRequestURI().getQuery().contains("missing")) ex.sendResponseHeaders(404, -1);
            else { ex.sendResponseHeaders(200, body.length); ex.getResponseBody().write(body); }
            ex.close();
        });
        srv.start();
        String site = "http://127.0.0.1:" + srv.getAddress().getPort();
        try {
            java.io.File a = AudioCache.get(c, site, "crp|p1", "v1");
            assertNotNull(a);
            assertArrayEquals(body, java.nio.file.Files.readAllBytes(a.toPath()));
            assertEquals("key=crp%7Cp1 Bearer " + Suite.token(c), seen.get(0));
            assertEquals(a, AudioCache.get(c, site, "crp|p1", "v1"));
            assertEquals("played again from the phone", 1, seen.size());
            java.io.File b = AudioCache.get(c, site, "crp|p1", "v2");
            assertNotNull(b);
            assertFalse("the older copy goes", a.exists());
            assertNull(AudioCache.get(c, site, "crp|missing", "v1"));
            assertEquals(3, seen.size());
            assertArrayEquals(new String[]{b.getName()}, AudioCache.dir(c).list());
        } finally {
            srv.stop(0);
        }
    }

    @Test
    public void arrowsPickASong() {
        int id = org.robolectric.Shadows.shadowOf(AppWidgetManager.getInstance(c)).createWidget(SuiteWidget.class, R.layout.widget_song);
        View v = apply(Widgets.suiteLayout(c, id, R.layout.widget_song), 340, 190);
        assertEquals(View.VISIBLE, v.findViewById(R.id.btnPrev).getVisibility());
        assertEquals(View.VISIBLE, v.findViewById(R.id.btnNext).getVisibility());
        // Newest first, Chord Rider and Song Rider together, wrapping round.
        for (String want : new String[]{"Summer Hook", "Gospel Sunday", "Late Night Freestyle", "Verse Ideas", "Midnight Ride", "Summer Hook"}) {
            tapBroadcast(v, R.id.btnNext);
            v = apply(Widgets.suiteLayout(c, id, R.layout.widget_song), 340, 190);
            assertEquals(want, ((TextView) v.findViewById(R.id.songName)).getText().toString());
        }
        tapBroadcast(v, R.id.btnPrev);
        tapBroadcast(v = apply(Widgets.suiteLayout(c, id, R.layout.widget_song), 340, 190), R.id.btnPrev);
        v = apply(Widgets.suiteLayout(c, id, R.layout.widget_song), 340, 190);
        assertEquals("Verse Ideas", ((TextView) v.findViewById(R.id.songName)).getText().toString());
        assertEquals("Song Rider · 95 BPM", ((TextView) v.findViewById(R.id.songDetail)).getText().toString());
        // Play, Record a take and the name use the song shown; Stop stops whatever is playing.
        assertEquals("srp play s1", tapOpen(v, R.id.btnPlay));
        assertEquals("srp record s1", tapOpen(v, R.id.btnRec));
        assertEquals("srp null s1", tapOpen(v, R.id.songInfo));
        assertEquals("crp stop null", tapOpen(v, R.id.btnStop));
        // A Chord Rider song records in Baby DAW.
        tapBroadcast(v, R.id.btnPrev);
        v = apply(Widgets.suiteLayout(c, id, R.layout.widget_song), 340, 190);
        assertEquals("Late Night Freestyle", ((TextView) v.findViewById(R.id.songName)).getText().toString());
        assertEquals("bd record p4", tapOpen(v, R.id.btnRec));
        assertEquals("crp play p4", tapOpen(v, R.id.btnPlay));
        // The tall widget has the same arrows.
        View tall = apply(Widgets.suiteLayout(c, id, R.layout.widget_list), 340, 330);
        assertEquals("Late Night Freestyle", ((TextView) tall.findViewById(R.id.songName)).getText().toString());
        // Opening another song in the suite: the bar follows it again.
        Suite.prefs(c).edit().putString(Feed.PREF_FEED, FEED.replace("\"current\":{\"id\":\"p1\",\"name\":\"Midnight Ride\"", "\"current\":{\"id\":\"p3\",\"name\":\"Gospel Sunday\"")).commit();
        v = apply(Widgets.suiteLayout(c, id, R.layout.widget_song), 340, 190);
        assertEquals("Gospel Sunday", ((TextView) v.findViewById(R.id.songName)).getText().toString());
        // One song or none: no arrows.
        Suite.prefs(c).edit().putString(Feed.PREF_FEED, "{\"v\":1,\"app\":\"crp\",\"crp\":{\"current\":{\"id\":\"a\",\"name\":\"Only\"},\"list\":[{\"id\":\"a\",\"name\":\"Only\",\"updatedAt\":5}]}}").commit();
        v = apply(Widgets.suiteLayout(c, id, R.layout.widget_song), 340, 190);
        assertEquals(View.GONE, v.findViewById(R.id.btnNext).getVisibility());
    }
}
