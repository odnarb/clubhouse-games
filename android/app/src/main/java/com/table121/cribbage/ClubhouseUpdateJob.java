package com.table121.cribbage;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

/** The sideload channel can check its saved private Wi-Fi host without a player session. */
public final class ClubhouseUpdateJob extends JobService {
    static final String TAP = "com.table121.cribbage.OPEN_UPDATE";
    private static final String CHANNEL = "club-updates";
    private static final int JOB = 12103, NOTICE = 12104;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private Future<?> running;

    private static SharedPreferences preferences(Context context) {
        return context.getSharedPreferences("clubhouse-update-alerts", MODE_PRIVATE);
    }

    static synchronized void configure(Context context, String origin) {
        SharedPreferences prefs = preferences(context);
        JobScheduler scheduler = context.getSystemService(JobScheduler.class);
        if (!origin.equals(prefs.getString("host", ""))) {
            context.getSystemService(NotificationManager.class).cancel(NOTICE);
            prefs.edit().putString("host", origin).apply();
            scheduler.cancel(JOB);
        }
        if (origin.isEmpty() || !BuildConfig.DEBUG) {
            if (scheduler.getPendingJob(JOB) != null) scheduler.cancel(JOB);
            return;
        }
        if (scheduler.getPendingJob(JOB) == null) {
            NetworkRequest localNetwork = new NetworkRequest.Builder()
                .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
                .addTransportType(NetworkCapabilities.TRANSPORT_ETHERNET).build();
            scheduler.schedule(new JobInfo.Builder(JOB, new ComponentName(context, ClubhouseUpdateJob.class))
                .setRequiredNetwork(localNetwork).setPersisted(true)
                .setPeriodic(TimeUnit.MINUTES.toMillis(15)).build());
        }
    }

    static int presented(Context context, String origin) {
        return preferences(context).getInt("presented:" + origin, 0);
    }

    static synchronized void markPresented(Context context, String origin, int code) {
        SharedPreferences prefs = preferences(context);
        if (!origin.equals(prefs.getString("host", "")) || code < 1) return;
        prefs.edit().putInt("presented:" + origin, Math.max(code, presented(context, origin))).apply();
        if (prefs.getInt("posted:" + origin, 0) <= code)
            context.getSystemService(NotificationManager.class).cancel(NOTICE);
    }

    static boolean shouldPost(long installed, int available, int posted, int presented) {
        return available > installed && available > posted && available > presented;
    }

    static synchronized void deliver(Context context, String origin, long installed, ClubhouseUpdate.Build latest) {
        SharedPreferences prefs = preferences(context);
        if (!origin.equals(prefs.getString("host", ""))) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (latest == null || latest.code() <= installed) { manager.cancel(NOTICE); return; }
        int posted = prefs.getInt("posted:" + origin, 0);
        if (latest.code() < posted) manager.cancel(NOTICE);
        if (!shouldPost(installed, latest.code(), posted, presented(context, origin)) || !manager.areNotificationsEnabled()) return;
        manager.createNotificationChannel(new NotificationChannel(CHANNEL, "App updates", NotificationManager.IMPORTANCE_DEFAULT));
        if (manager.getNotificationChannel(CHANNEL).getImportance() == NotificationManager.IMPORTANCE_NONE) return;
        Intent open = new Intent(context, MainActivity.class).setAction(TAP)
            .putExtra("origin", origin).putExtra("build", latest.code())
            .setFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent tap = PendingIntent.getActivity(context, NOTICE, open,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        manager.notify(NOTICE, new Notification.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_club_notice).setContentTitle("ClubHouse update available")
            .setContentText("Build " + latest.code() + " is ready on your clubhouse Wi-Fi.")
            .setAutoCancel(true).setOnlyAlertOnce(true).setContentIntent(tap).build());
        prefs.edit().putInt("posted:" + origin, latest.code()).apply();
    }

    @Override public boolean onStartJob(JobParameters job) {
        String origin = preferences(this).getString("host", "");
        if (!BuildConfig.DEBUG || origin.isEmpty()) return false;
        running = worker.submit(() -> {
            try {
                ClubhouseUpdate.Build latest = ClubhouseUpdate.latest(LocalServerPolicy.origin(origin), job.getNetwork());
                long installed = ClubhouseUpdate.installed(this).getLongVersionCode();
                if (!Thread.currentThread().isInterrupted()) deliver(this, origin, installed, latest);
            } catch (Exception ignored) { /* An unreachable clubhouse is checked again on a later run. */ }
            if (!Thread.currentThread().isInterrupted()) jobFinished(job, false);
        });
        return true;
    }

    @Override public boolean onStopJob(JobParameters job) {
        if (running != null) running.cancel(true);
        return false;
    }

    @Override public void onDestroy() {
        worker.shutdownNow();
        super.onDestroy();
    }
}
