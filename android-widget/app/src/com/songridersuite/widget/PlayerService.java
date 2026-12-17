package com.songridersuite.widget;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.graphics.drawable.Icon;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.MediaPlayer;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Log;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.File;

/**
 * Plays a song's audio copy on the phone itself, so the widget's Play doesn't have to open the suite. The suite
 * renders the copy (widget-audio.js) and the feed marks songs that have one ("audio", "audioKey"). Runs as a
 * media-playback foreground service with a "now playing" notification and lock-screen controls (MediaSession).
 * Widget taps reach it through PendingIntent.getForegroundService (taps on a widget may start one).
 */
public class PlayerService extends Service {
    static final String ACTION_PLAY = "com.songridersuite.widget.PLAY", ACTION_PAUSE = "com.songridersuite.widget.PAUSE",
        ACTION_RESUME = "com.songridersuite.widget.RESUME", ACTION_STOP = "com.songridersuite.widget.STOP";
    static final String EXTRA_KEY = "key", EXTRA_VERSION = "version", EXTRA_NAME = "name", EXTRA_PAGE = "page", EXTRA_PROJECT = "project";
    static final String LOADING = "loading", PLAYING = "playing", PAUSED = "paused";
    static final String CHANNEL = "playback";
    static final int NOTE_ID = 7001;
    private static final String TAG = "SRSWidget";

    // What's playing, for the widgets (this process only: if Android ends the app, nothing is playing).
    static volatile String state = "", playingKey = "", playingName = "";

    private final Handler main = new Handler(Looper.getMainLooper());
    private MediaPlayer player;
    private MediaSession session;
    private AudioManager audio;
    private AudioFocusRequest focus;
    private BroadcastReceiver noisy;
    private String key = "", version = "", name = "", page = "crp", project = "";
    private boolean pausedForFocus = false;
    private int generation = 0;

    // ---- for the widgets ------------------------------------------------------------------------------------

    /** True when this song has an audio copy the widget can play. */
    static boolean playable(JSONObject song) {
        return song != null && !song.optString("audio", "").isEmpty() && !song.optString("audioKey", "").isEmpty();
    }

    static boolean active() {
        return !state.isEmpty();
    }

    /** The song is the one playing, paused or loading here. */
    static boolean isThis(JSONObject song) {
        return active() && song != null && song.optString("audioKey", "").equals(playingKey);
    }

    static PendingIntent play(Context c, JSONObject song, String page) {
        Intent i = new Intent(c, PlayerService.class).setAction(ACTION_PLAY)
            .setData(Uri.parse("songridersuite://player/play/" + Uri.encode(song.optString("audioKey")) + "/" + song.optString("audio")))
            .putExtra(EXTRA_KEY, song.optString("audioKey"))
            .putExtra(EXTRA_VERSION, song.optString("audio"))
            .putExtra(EXTRA_NAME, song.optString("name", "Untitled"))
            .putExtra(EXTRA_PAGE, page)
            .putExtra(EXTRA_PROJECT, song.isNull("id") ? "" : song.optString("id", ""));
        return PendingIntent.getForegroundService(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static PendingIntent command(Context c, String action) {
        Intent i = new Intent(c, PlayerService.class).setAction(action).setData(Uri.parse("songridersuite://player/" + action));
        return PendingIntent.getForegroundService(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    // ---- the service ----------------------------------------------------------------------------------------

    @Override
    public void onCreate() {
        super.onCreate();
        audio = (AudioManager) getSystemService(AUDIO_SERVICE);
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm != null) nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Playing songs", NotificationManager.IMPORTANCE_LOW));
        session = new MediaSession(this, "SongRiderSuite");
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { resume(); }
            @Override public void onPause() { pause(); }
            @Override public void onStop() { stopAll(); }
        });
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? ACTION_STOP : String.valueOf(intent.getAction());
        // Every start came through startForegroundService: go foreground first, whatever the action.
        if (!foreground()) {
            stopAll();
            return START_NOT_STICKY;
        }
        if (ACTION_PLAY.equals(action)) play(intent);
        else if (ACTION_PAUSE.equals(action)) pause();
        else if (ACTION_RESUME.equals(action)) resume();
        else { stopAll(); return START_NOT_STICKY; }
        // A Pause or Play left on a widget from before Android ended the app finds nothing to do: don't stay on.
        if (state.isEmpty()) stopAll();
        return START_NOT_STICKY;
    }

    private boolean foreground() {
        try {
            Notification n = notification();
            if (Build.VERSION.SDK_INT >= 29) startForeground(NOTE_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            else startForeground(NOTE_ID, n);
            return true;
        } catch (RuntimeException e) {
            Log.w(TAG, "Could not start playing in the background", e);
            return false;
        }
    }

    private void play(Intent in) {
        String k = in.getStringExtra(EXTRA_KEY), v = in.getStringExtra(EXTRA_VERSION);
        if (k == null || k.isEmpty()) { stopAll(); return; }
        if (k.equals(key) && player != null && PAUSED.equals(state)) { resume(); return; }
        if (k.equals(key) && (PLAYING.equals(state) || LOADING.equals(state))) return;
        release();
        key = k;
        version = v == null ? "" : v;
        name = in.getStringExtra(EXTRA_NAME) == null ? "Untitled" : in.getStringExtra(EXTRA_NAME);
        page = in.getStringExtra(EXTRA_PAGE) == null ? "crp" : in.getStringExtra(EXTRA_PAGE);
        project = in.getStringExtra(EXTRA_PROJECT) == null ? "" : in.getStringExtra(EXTRA_PROJECT);
        setState(LOADING);
        final int gen = ++generation;
        final String fk = key, fv = version;
        new Thread(() -> {
            File f = null;
            try { f = AudioCache.get(this, fk, fv); } catch (RuntimeException e) { Log.w(TAG, "Audio download failed", e); }
            final File file = f;
            main.post(() -> { if (gen == generation) start(file); });
        }, "srs-audio").start();
    }

    private void start(File file) {
        if (file == null) { fail("Couldn't get this song's audio. Check your connection, or open the song in the suite."); return; }
        if (!takeFocus()) { fail("Another app is using the speaker."); return; }
        try {
            MediaPlayer mp = new MediaPlayer();
            mp.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
            mp.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK);
            mp.setDataSource(file.getPath());
            mp.setOnPreparedListener(p -> {
                if (p != player) return;
                p.start();
                listenForUnplug(true);
                setState(PLAYING);
            });
            mp.setOnCompletionListener(p -> { if (p == player) stopAll(); });
            mp.setOnErrorListener((p, what, extra) -> {
                if (p == player) {
                    AudioCache.file(this, key, version).delete(); // a bad copy: fetch it again next time
                    fail("This song's audio couldn't be played.");
                }
                return true;
            });
            player = mp;
            mp.prepareAsync();
        } catch (Exception e) {
            Log.w(TAG, "Could not play", e);
            fail("This song's audio couldn't be played.");
        }
    }

    void pause() {
        if (player == null || !PLAYING.equals(state)) return;
        try { player.pause(); } catch (IllegalStateException ignored) {}
        listenForUnplug(false);
        setState(PAUSED);
    }

    void resume() {
        if (player == null || !PAUSED.equals(state)) return;
        if (!takeFocus()) return;
        pausedForFocus = false;
        try { player.start(); } catch (IllegalStateException e) { stopAll(); return; }
        listenForUnplug(true);
        setState(PLAYING);
    }

    void stopAll() {
        generation++;
        release();
        key = "";
        setState("");
        if (session != null) session.setActive(false);
        try { stopForeground(STOP_FOREGROUND_REMOVE); } catch (RuntimeException ignored) {}
        stopSelf();
    }

    private void fail(String words) {
        try { Toast.makeText(this, words, Toast.LENGTH_LONG).show(); } catch (RuntimeException ignored) {}
        stopAll();
    }

    private void release() {
        listenForUnplug(false);
        if (player != null) {
            try { player.release(); } catch (RuntimeException ignored) {}
            player = null;
        }
        if (focus != null && audio != null) audio.abandonAudioFocusRequest(focus);
        focus = null;
    }

    private boolean takeFocus() {
        if (audio == null) return true;
        if (focus == null) {
            focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
                .setOnAudioFocusChangeListener(change -> {
                    if (change == AudioManager.AUDIOFOCUS_LOSS) pause();
                    else if (change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK) {
                        if (PLAYING.equals(state)) { pause(); pausedForFocus = true; }
                    } else if (change == AudioManager.AUDIOFOCUS_GAIN && pausedForFocus) resume();
                }, main)
                .build();
        }
        return audio.requestAudioFocus(focus) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
    }

    /** Headphones unplugged: pause, like other players. */
    private void listenForUnplug(boolean on) {
        if (on && noisy == null) {
            noisy = new BroadcastReceiver() {
                @Override public void onReceive(Context c, Intent i) { pause(); }
            };
            IntentFilter f = new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
            if (Build.VERSION.SDK_INT >= 33) registerReceiver(noisy, f, Context.RECEIVER_NOT_EXPORTED);
            else registerReceiver(noisy, f);
        } else if (!on && noisy != null) {
            try { unregisterReceiver(noisy); } catch (RuntimeException ignored) {}
            noisy = null;
        }
    }

    private void setState(String s) {
        state = s;
        playingKey = s.isEmpty() ? "" : key;
        playingName = s.isEmpty() ? "" : name;
        if (session != null && !s.isEmpty()) {
            long pos = 0, dur = -1;
            try { if (player != null && !LOADING.equals(s)) { pos = player.getCurrentPosition(); dur = player.getDuration(); } } catch (IllegalStateException ignored) {}
            session.setMetadata(new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, name)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, Suite.pageName(page))
                .putLong(MediaMetadata.METADATA_KEY_DURATION, dur).build());
            session.setPlaybackState(new PlaybackState.Builder()
                .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_STOP)
                .setState(PLAYING.equals(s) ? PlaybackState.STATE_PLAYING : PAUSED.equals(s) ? PlaybackState.STATE_PAUSED : PlaybackState.STATE_BUFFERING, pos, 1f)
                .build());
            session.setActive(true);
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) nm.notify(NOTE_ID, notification());
        }
        try { Widgets.updateAll(this); } catch (RuntimeException e) { Log.w(TAG, "Widget update failed", e); }
    }

    private Notification notification() {
        String words = PLAYING.equals(state) ? "Playing · " + Suite.pageName(page) : PAUSED.equals(state) ? "Paused · " + Suite.pageName(page) : "Loading…";
        Notification.Builder b = new Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_note)
            .setContentTitle(name.isEmpty() ? "Song Rider Suite" : name)
            .setContentText(words)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setOngoing(PLAYING.equals(state) || LOADING.equals(state))
            .setShowWhen(false)
            .setContentIntent(Widgets.open(this, page, null, project.isEmpty() ? null : project));
        boolean paused = PAUSED.equals(state);
        b.addAction(new Notification.Action.Builder(Icon.createWithResource(this, paused ? R.drawable.ic_play : R.drawable.ic_pause),
            paused ? "Play" : "Pause", command(this, paused ? ACTION_RESUME : ACTION_PAUSE)).build());
        b.addAction(new Notification.Action.Builder(Icon.createWithResource(this, R.drawable.ic_stop), "Stop", command(this, ACTION_STOP)).build());
        Notification.MediaStyle style = new Notification.MediaStyle().setShowActionsInCompactView(0, 1);
        if (session != null) style.setMediaSession(session.getSessionToken());
        return b.setStyle(style).build();
    }

    @Override
    public void onDestroy() {
        generation++;
        release();
        state = "";
        playingKey = "";
        playingName = "";
        if (session != null) session.release();
        session = null;
        try { Widgets.updateAll(this); } catch (RuntimeException ignored) {}
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
