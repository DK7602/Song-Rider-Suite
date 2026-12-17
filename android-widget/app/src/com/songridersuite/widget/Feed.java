package com.songridersuite.widget;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONException;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * What the suite last told the widget: the Chord Rider and Song Rider song lists, the song in view and whether
 * the latest work reached the cloud. The suite posts it to /api/widget/feed under the widget's key; this reads it.
 */
final class Feed {
    private Feed() {}

    static final String PREF_FEED = "feed", PREF_FETCHED = "feedFetchedAt", PREF_ERROR = "feedError", PREF_FEED_SKIN = "feedSkin";

    static final int GREEN = 0xFF3FB950, AMBER = 0xFFF0B429, RED = 0xFFF85149, GREY = 0xFF8B949E;

    static JSONObject get(Context c) {
        return parse(Suite.prefs(c).getString(PREF_FEED, null));
    }

    static JSONObject parse(String s) {
        if (s == null) return null;
        try { return new JSONObject(s); } catch (Exception e) { return null; }
    }

    /** Fetches the feed (call off the main thread). True when it was read. */
    static boolean fetch(Context c) {
        SharedPreferences p = Suite.prefs(c);
        HttpURLConnection con = null;
        try {
            con = (HttpURLConnection) new URL(Suite.site(c) + "/api/widget/feed").openConnection();
            con.setConnectTimeout(8000);
            con.setReadTimeout(10000);
            con.setRequestProperty("Authorization", "Bearer " + Suite.token(c));
            con.setRequestProperty("Accept", "application/json");
            con.setUseCaches(false);
            int code = con.getResponseCode();
            if (code != 200) {
                p.edit().putString(PREF_ERROR, code == 404 ? "old-site" : "http-" + code).apply();
                return false;
            }
            InputStream in = con.getInputStream();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            for (int n; (n = in.read(buf)) > 0; ) {
                out.write(buf, 0, n);
                if (out.size() > 512 * 1024) break;
            }
            JSONObject res = new JSONObject(out.toString("UTF-8"));
            JSONObject feed = res.optJSONObject("feed");
            SharedPreferences.Editor e = p.edit().putLong(PREF_FETCHED, System.currentTimeMillis()).remove(PREF_ERROR);
            if (feed != null) {
                e.putString(PREF_FEED, feed.toString());
                // Follow the skin picked in the suite (a skin picked here stays until the suite's skin changes).
                String skin = feed.optString("skin", "");
                if (Suite.isSkin(skin) && !skin.equals(p.getString(PREF_FEED_SKIN, ""))) {
                    e.putString(PREF_FEED_SKIN, skin).putString("skin", skin);
                }
            }
            e.apply();
            return true;
        } catch (Exception ex) {
            p.edit().putString(PREF_ERROR, "offline").apply();
            return false;
        } finally {
            if (con != null) con.disconnect();
        }
    }

    /** The module last in view in the suite: crp, bd or srp. */
    static String app(JSONObject f) {
        String a = f == null ? "crp" : f.optString("app", "crp");
        return a.equals("bd") || a.equals("srp") ? a : "crp";
    }

    /** The Chord Rider part (Chord Rider and Baby DAW share songs) or the Song Rider part. */
    static JSONObject part(JSONObject f, String app) {
        if (f == null) return null;
        return f.optJSONObject(app.equals("srp") ? "srp" : "crp");
    }

    static JSONObject current(JSONObject f) {
        JSONObject part = part(f, app(f));
        return part == null ? null : part.optJSONObject("current");
    }

    static JSONArray list(JSONObject f, String tab) {
        JSONObject part = part(f, tab);
        JSONArray a = part == null ? null : part.optJSONArray("list");
        return a == null ? new JSONArray() : a;
    }

    /** The archived songs of Chord Rider (tab crp) or Song Rider (tab srp), newest first. */
    static JSONArray archived(JSONObject f, String tab) {
        JSONObject part = part(f, tab);
        JSONArray a = part == null ? null : part.optJSONArray("archived");
        return a == null ? new JSONArray() : a;
    }

    /** The archived songs of one module (tab crp or srp) as song-bar songs: each copy gets "app" (the page that
     *  opens it: crp, or bd when Baby DAW was last in view, or srp) and "archived": true. Newest first. */
    static List<JSONObject> archivedSongs(JSONObject f, String tab) {
        List<JSONObject> out = new ArrayList<>();
        if (f == null) return out;
        String page = tab.equals("srp") ? "srp" : app(f).equals("bd") ? "bd" : "crp";
        JSONArray a = archived(f, tab);
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (o == null || o.optString("id", "").isEmpty()) continue;
            try {
                out.add(new JSONObject(o.toString()).put("app", page).put("archived", true));
            } catch (JSONException ignored) {
            }
        }
        Collections.sort(out, (x, y) -> Long.compare(y.optLong("updatedAt", 0), x.optLong("updatedAt", 0)));
        return out;
    }

    /** Every song on the widget, Chord Rider and Song Rider together, newest first. Each copy gets "app": the page
     *  that opens it (crp, or bd when Baby DAW was last in view, or srp). */
    static List<JSONObject> allSongs(JSONObject f) {
        List<JSONObject> out = new ArrayList<>();
        if (f == null) return out;
        String crpPage = app(f).equals("bd") ? "bd" : "crp";
        for (String part : new String[]{"crp", "srp"}) {
            JSONArray a = list(f, part);
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.optJSONObject(i);
                if (o == null || o.optString("id", "").isEmpty()) continue;
                try {
                    JSONObject s = new JSONObject(o.toString());
                    s.put("app", part.equals("srp") ? "srp" : crpPage);
                    out.add(s);
                } catch (JSONException ignored) {
                }
            }
        }
        Collections.sort(out, (x, y) -> Long.compare(y.optLong("updatedAt", 0), x.optLong("updatedAt", 0)));
        return out;
    }

    /** Chord Rider and Baby DAW share their songs; Song Rider has its own. */
    static String partOf(String app) {
        return "srp".equals(app) ? "srp" : "crp";
    }

    /** The cloud-save dot: colour and words. */
    static final class Sync {
        final int color;
        final String label;

        Sync(int color, String label) {
            this.color = color;
            this.label = label;
        }
    }

    static Sync sync(Context c, JSONObject f) {
        if (f == null) return new Sync(GREY, "Not linked yet");
        boolean signedIn = false, busy = false;
        int pending = 0, errors = 0;
        String errorPart = "", note = "";
        for (String k : new String[]{"crp", "srp"}) {
            JSONObject part = f.optJSONObject(k);
            JSONObject s = part == null ? null : part.optJSONObject("sync");
            if (s == null || !s.optBoolean("signedIn")) continue;
            signedIn = true;
            String st = s.optString("state");
            if (st.equals("error")) {
                errors++;
                errorPart = k;
                if (note.isEmpty()) note = s.optString("note", "");
            }
            if (st.equals("syncing")) busy = true;
            pending += Math.max(0, s.optInt("pending"));
        }
        String age = ago(f.optLong("at", 0));
        String when = age.isEmpty() ? "" : " · " + age;
        if (!signedIn) return new Sync(GREY, "On this phone only" + when);
        // The server turned an upload down (a dropped connection only shows as songs not uploaded yet).
        if (errors > 0) {
            String who = errors == 1 ? (errorPart.equals("srp") ? "Song Rider" : "Chord Rider") + " cloud save failed" : "Cloud save failed";
            return new Sync(RED, who + (note.isEmpty() ? "" : ": " + note) + when);
        }
        if (pending > 0) return new Sync(AMBER, pending + (pending == 1 ? " song" : " songs") + " not uploaded" + when);
        if (busy) return new Sync(AMBER, "Saving to cloud" + when);
        return new Sync(GREEN, "All saved to cloud" + when);
    }

    /** "now", "5m ago", "3h ago", "2d ago". */
    static String ago(long t) {
        if (t <= 0) return "";
        long m = Math.max(0, (System.currentTimeMillis() - t) / 60000);
        if (m < 1) return "now";
        if (m < 60) return m + "m ago";
        if (m < 48 * 60) return (m / 60) + "h ago";
        return (m / 1440) + "d ago";
    }

    static String shortAgo(long t) {
        String a = ago(t);
        return a.endsWith(" ago") ? a.substring(0, a.length() - 4) : a;
    }
}
