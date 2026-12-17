package com.songridersuite.widget;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.util.Log;

/**
 * Reads the suite's feed in the background and redraws the widgets: every 30 minutes while a widget is on the
 * Home screen, right away when asked, and a few times after a widget opens the suite (so the list and the song
 * in view catch up when you come back to the Home screen).
 */
public class RefreshJob extends JobService {
    private static final String TAG = "SRSWidget";
    private static final int PERIODIC = 4100, NOW = 4101, AFTER_OPEN = 4110;
    private static final long[] AFTER_OPEN_DELAYS = {20_000, 75_000, 4 * 60_000, 12 * 60_000};

    @Override
    public boolean onStartJob(JobParameters params) {
        new Thread(() -> {
            try {
                Feed.fetch(this);
                Widgets.updateAll(this);
            } catch (RuntimeException e) {
                Log.w(TAG, "refresh failed", e);
            } finally {
                jobFinished(params, false);
            }
        }, "srs-widget-refresh").start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return true;
    }

    private static JobScheduler js(Context c) {
        return c.getSystemService(JobScheduler.class);
    }

    /** Scheduling is best effort: a refused job must never take the widget down (it did on Android 14+). */
    private static void schedule(JobScheduler s, JobInfo job) {
        try {
            s.schedule(job);
        } catch (RuntimeException e) {
            Log.w(TAG, "could not schedule job " + job.getId(), e);
        }
    }

    private static JobInfo.Builder job(Context c, int id) {
        return new JobInfo.Builder(id, new ComponentName(c, RefreshJob.class));
    }

    static void periodic(Context c) {
        JobScheduler s = js(c);
        if (s == null || s.getPendingJob(PERIODIC) != null) return;
        schedule(s, job(c, PERIODIC).setPeriodic(30 * 60_000L).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).build());
    }

    static void now(Context c) {
        JobScheduler s = js(c);
        if (s != null) schedule(s, job(c, NOW).setMinimumLatency(0).setOverrideDeadline(3_000).build());
    }

    static void afterOpen(Context c) {
        JobScheduler s = js(c);
        if (s == null) return;
        for (int i = 0; i < AFTER_OPEN_DELAYS.length; i++) {
            long d = AFTER_OPEN_DELAYS[i];
            schedule(s, job(c, AFTER_OPEN + i).setMinimumLatency(d).setOverrideDeadline(d + 60_000).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).build());
        }
    }

    static void stopIfNoWidgets(Context c) {
        JobScheduler s = js(c);
        if (s != null && !Widgets.any(c)) s.cancel(PERIODIC);
    }
}
