package com.songridersuite.widget;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.util.Base64;

import java.security.SecureRandom;

/** The suite's pages, skins, links and the widget's saved settings. */
final class Suite {
    private Suite() {}

    static final String DEFAULT_SITE = "https://song-rider-suite-claude.dking7602.workers.dev";
    static final String MAIN_SITE = "https://song-rider-suite.dking7602.workers.dev";
    static final String DEFAULT_SKIN = "black-label-plain";

    /** Pages: id, path and query (without the widget markers). */
    static final String[][] PAGES = {
        {"crp", "/?workspace=chord-rider"},
        {"bd", "/?workspace=baby-daw"},
        {"srp", "/song-rider/index.html?crpMode=1"},
        {"tm", "/?trackMaster=1"},
        {"sr", "/?workspace=chord-rider&scaleRider=1"},
    };
    static final String[] PAGE_NAMES = {"Chord Rider", "Baby DAW", "Song Rider", "Track Master", "Scale Rider"};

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

    static String pageName(String page) {
        for (int i = 0; i < PAGES.length; i++) if (PAGES[i][0].equals(page)) return PAGE_NAMES[i];
        return "Song Rider Suite";
    }

    static SharedPreferences prefs(Context c) {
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
        String clean = cleanSite(site);
        if (!clean.equals(site(c))) prefs(c).edit().putString("site", clean).remove(Feed.PREF_FEED).apply(); // another site: its own songs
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

    /**
     * The widget's own random key. Every page it opens carries it, and the suite posts the song lists under it
     * (see the suite's widget-link.js); the widget reads them back with it.
     */
    static synchronized String token(Context c) {
        String t = prefs(c).getString("token", null);
        if (t == null || t.length() < 22) {
            byte[] b = new byte[24];
            new SecureRandom().nextBytes(b);
            t = Base64.encodeToString(b, Base64.URL_SAFE | Base64.NO_PADDING | Base64.NO_WRAP);
            prefs(c).edit().putString("token", t).apply();
        }
        return t;
    }

    /** The address a widget button opens: the page, marked with the widget, its skin and key, plus an action. */
    static String url(Context c, String page, String action, String project, boolean isNew) {
        String path = "/";
        for (String[] p : PAGES) if (p[0].equals(page)) path = p[1];
        StringBuilder u = new StringBuilder(site(c)).append(path).append(path.contains("?") ? "&" : "?")
            .append("srsWidget=1&srsWidgetSkin=").append(skin(c)).append("&srsWidgetFeed=").append(token(c));
        if (action != null) u.append("&srsAction=").append(Uri.encode(action));
        if (project != null && !project.isEmpty()) u.append("&srsProject=").append(Uri.encode(project));
        if (isNew) u.append("&srsNew=1");
        return u.toString();
    }

    static String pageUrl(Context c, String page) {
        return url(c, page, null, null, false);
    }

    /** Drawable for a widget piece (bg, crp, bd, srp, tm, sr) in the current skin. */
    static int drawable(Context c, String piece, String skin) {
        int id = c.getResources().getIdentifier("w_" + piece + "_" + skin.replace('-', '_'), "drawable", c.getPackageName());
        if (id == 0) id = c.getResources().getIdentifier("w_" + piece + "_" + DEFAULT_SKIN.replace('-', '_'), "drawable", c.getPackageName());
        return id;
    }

    /** A colour of the skin, read from the suite (panel, text, muted, accent or line; see values/skin_palette.xml). */
    static int color(Context c, String name, String skin) {
        int id = c.getResources().getIdentifier("p_" + name + "_" + skin.replace('-', '_'), "color", c.getPackageName());
        if (id == 0) id = c.getResources().getIdentifier("p_" + name + "_" + DEFAULT_SKIN.replace('-', '_'), "color", c.getPackageName());
        return id == 0 ? Color.WHITE : c.getColor(id);
    }

    /** The skin's colours for the widget: text and buttons stay readable on the panel. */
    static final class Palette {
        final int panel, text, muted, accent, onAccent;

        Palette(Context c, String skin) {
            panel = opaque(color(c, "panel", skin));
            text = opaque(color(c, "text", skin));
            muted = opaque(color(c, "muted", skin));
            int a = opaque(color(c, "accent", skin));
            accent = contrast(a, panel) >= 2.2 ? a : text;
            onAccent = luminance(accent) > 0.45 ? 0xFF111111 : 0xFFFFFFFF;
        }
    }

    static int opaque(int c) {
        return c | 0xFF000000;
    }

    static double luminance(int c) {
        double[] v = {Color.red(c) / 255.0, Color.green(c) / 255.0, Color.blue(c) / 255.0};
        for (int i = 0; i < 3; i++) v[i] = v[i] <= 0.03928 ? v[i] / 12.92 : Math.pow((v[i] + 0.055) / 1.055, 2.4);
        return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
    }

    static double contrast(int a, int b) {
        double x = luminance(a), y = luminance(b);
        return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
    }
}
