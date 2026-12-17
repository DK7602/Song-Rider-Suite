package com.songridersuite.widget;

import android.content.Context;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.security.MessageDigest;
import java.util.Arrays;

/**
 * Songs' audio on the phone, from /api/widget/audio under the widget's key: a Chord Rider song's rendered copy
 * (widget-audio.js, Opus in WebM) or a Song Rider song's newest take or uploaded file (MP3, WAV, M4A, OGG...).
 * Downloads each version once into the app's cache, so playing a song again starts straight away and works
 * offline. Keeps the cache under MAX_BYTES (oldest files go first). MediaPlayer reads the format from the file.
 */
final class AudioCache {
    private AudioCache() {}

    static final long MAX_BYTES = 200L * 1024 * 1024, MAX_FILE = 64L * 1024 * 1024;

    static File dir(Context c) {
        File d = new File(c.getCacheDir(), "audio");
        d.mkdirs();
        return d;
    }

    /** The file for this song and version (it may not exist yet). */
    static File file(Context c, String key, String version) {
        return new File(dir(c), prefix(key) + safe(version) + ".audio");
    }

    /** The song's audio, downloaded if needed (call off the main thread). Null when it can't be had. */
    static File get(Context c, String key, String version) {
        return get(c, Suite.site(c), key, version);
    }

    static File get(Context c, String site, String key, String version) {
        File f = file(c, key, version);
        if (f.length() > 0) {
            f.setLastModified(System.currentTimeMillis());
            return f;
        }
        HttpURLConnection con = null;
        File tmp = new File(dir(c), f.getName() + ".part");
        try {
            con = (HttpURLConnection) new URL(site + "/api/widget/audio?key=" + URLEncoder.encode(key, "UTF-8")).openConnection();
            con.setConnectTimeout(10000);
            con.setReadTimeout(20000);
            con.setRequestProperty("Authorization", "Bearer " + Suite.token(c));
            con.setUseCaches(false);
            if (con.getResponseCode() != 200) return null;
            long total = 0;
            try (InputStream in = con.getInputStream(); OutputStream out = new FileOutputStream(tmp)) {
                byte[] buf = new byte[16384];
                for (int n; (n = in.read(buf)) > 0; ) {
                    out.write(buf, 0, n);
                    total += n;
                    if (total > MAX_FILE) return null;
                }
            }
            if (total < 4 || !tmp.renameTo(f)) return null;
            // Older versions of this song are no longer needed.
            File[] old = dir(c).listFiles((d, name) -> name.startsWith(prefix(key)) && !name.equals(f.getName()) && !name.endsWith(".part"));
            if (old != null) for (File o : old) o.delete();
            trim(c);
            return f;
        } catch (Exception e) {
            return null;
        } finally {
            tmp.delete();
            if (con != null) con.disconnect();
        }
    }

    static void trim(Context c) {
        File[] all = dir(c).listFiles((d, name) -> !name.endsWith(".part")); // .webm: kept by widget 1.7
        if (all == null) return;
        long sum = 0;
        for (File f : all) sum += f.length();
        if (sum <= MAX_BYTES) return;
        Arrays.sort(all, (a, b) -> Long.compare(a.lastModified(), b.lastModified()));
        for (File f : all) {
            if (sum <= MAX_BYTES) break;
            sum -= f.length();
            f.delete();
        }
    }

    private static String prefix(String key) {
        try {
            byte[] h = MessageDigest.getInstance("SHA-1").digest(key.getBytes("UTF-8"));
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < 10; i++) sb.append(String.format("%02x", h[i]));
            return sb.append('-').toString();
        } catch (Exception e) {
            return Integer.toHexString(key.hashCode()) + "-";
        }
    }

    private static String safe(String s) {
        String t = s == null ? "" : s.replaceAll("[^A-Za-z0-9_-]", "");
        return t.isEmpty() ? "0" : t.length() > 64 ? t.substring(0, 64) : t;
    }
}
