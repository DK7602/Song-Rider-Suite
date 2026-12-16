package com.songridersuite.widget;

import android.content.Context;
import android.content.SharedPreferences;

/** The suite's pages, skins and the widget's saved settings. */
final class Suite {
    private Suite() {}

    static final String DEFAULT_SITE = "https://song-rider-suite-claude.dking7602.workers.dev";
    static final String MAIN_SITE = "https://song-rider-suite.dking7602.workers.dev";
    static final String DEFAULT_SKIN = "black-label-plain";

    /** Widget buttons: id, page path and query (without the widget markers). */
    static final String[][] PAGES = {
        {"crp", "/?workspace=chord-rider"},
        {"bd", "/?workspace=baby-daw"},
        {"srp", "/song-rider/index.html?crpMode=1"},
        {"tm", "/?trackMaster=1"},
        {"sr", "/?workspace=chord-rider&scaleRider=1"},
    };

    /** Skin ids and names, as in the suite's skins.js. */
    static final String[][] SKINS = {
        {"rider-original", "Rider Original"},
        {"rider-og", "Rider OG"},
        {"rider-blood", "Rider Blood"},
        {"studio-pastel", "Studio Pastel"},
        {"black-label", "Black Label"},
        {"black-label-plain", "Black Label Plain"},
        {"black-label-light", "Black Label Light"},
        {"sapphire-paisley", "Sapphire Paisley"},
        {"sapphire-paisley-light", "Sapphire Paisley Light"},
        {"royal-wave", "Royal Wave"},
        {"candy-pop", "Candy Pop"},
        {"rider-light", "Rider Light"},
        {"rider-light-og", "Rider Light OG"},
        {"rider-blood-light", "Rider Blood Light"},
        {"rider-blood-light-og", "Rider Blood Light OG"},
    };

    static boolean isSkin(String id) {
        for (String[] s : SKINS) if (s[0].equals(id)) return true;
        return false;
    }

    static String skinName(String id) {
        for (String[] s : SKINS) if (s[0].equals(id)) return s[1];
        return id;
    }

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("widget", Context.MODE_PRIVATE);
    }

    static String skin(Context c) {
        String s = prefs(c).getString("skin", DEFAULT_SKIN);
        return isSkin(s) ? s : DEFAULT_SKIN;
    }

    static void setSkin(Context c, String skin) {
        if (isSkin(skin)) prefs(c).edit().putString("skin", skin).apply();
    }

    static String site(Context c) {
        return cleanSite(prefs(c).getString("site", DEFAULT_SITE));
    }

    static void setSite(Context c, String site) {
        prefs(c).edit().putString("site", cleanSite(site)).apply();
    }

    /** "example.com/" or "http://example.com" -> "https://example.com". */
    static String cleanSite(String site) {
        String s = site == null ? "" : site.trim();
        if (s.isEmpty()) return DEFAULT_SITE;
        if (s.startsWith("http://")) s = "https://" + s.substring(7);
        if (!s.startsWith("https://")) s = "https://" + s;
        while (s.endsWith("/")) s = s.substring(0, s.length() - 1);
        return s;
    }

    /** The address a widget button opens, marked so the suite knows the widget and the skin it shows. */
    static String pageUrl(Context c, String page) {
        String path = "/";
        for (String[] p : PAGES) if (p[0].equals(page)) path = p[1];
        String sep = path.contains("?") ? "&" : "?";
        return site(c) + path + sep + "srsWidget=1&srsWidgetSkin=" + skin(c);
    }

    /** Drawable for a widget piece (bg, crp, bd, srp, tm, sr) in the current skin. */
    static int drawable(Context c, String piece, String skin) {
        int id = c.getResources().getIdentifier("w_" + piece + "_" + skin.replace('-', '_'), "drawable", c.getPackageName());
        if (id == 0) id = c.getResources().getIdentifier("w_" + piece + "_" + DEFAULT_SKIN.replace('-', '_'), "drawable", c.getPackageName());
        return id;
    }
}
