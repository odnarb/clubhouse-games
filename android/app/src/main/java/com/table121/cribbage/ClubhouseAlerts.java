package com.table121.cribbage;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.SystemClock;

import org.json.JSONArray;
import org.json.JSONObject;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/** Monitors the selected Wi-Fi clubhouse for the lifetime of the signed-in app. */
final class ClubhouseAlerts {
    static final String TAP = "com.table121.cribbage.OPEN_CLUB_NOTICE";
    private static final String PLAY = "club-play", INVITES = "club-invites", TOURNEYS = "club-tournaments";
    private final Context context;
    private final NotificationManager manager;
    private final ScheduledExecutorService worker = Executors.newSingleThreadScheduledExecutor();
    private final Map<String, String> posted = new HashMap<>();
    private final LinkedHashSet<String> seen = new LinkedHashSet<>();
    private ScheduledFuture<?> polling;
    private Session session, tracking;
    private boolean background;
    private long lifecycle;
    private String deliveryKey;
    private long checkedLifecycle = -1, clubChecked;

    private record Session(String origin, String token, String member, long since) {}

    ClubhouseAlerts(Context app) {
        context = app.getApplicationContext();
        manager = context.getSystemService(NotificationManager.class);
        // Clean up the connection-only notification and channel on upgrades.
        manager.cancel(12100);
        manager.deleteNotificationChannel("club-connection");
        for (String[] channel : new String[][] {{PLAY,"Turns and table pings"}, {INVITES,"Invitations and friend requests"}, {TOURNEYS,"Tournament reminders and news"}})
            manager.createNotificationChannel(new NotificationChannel(channel[0], channel[1], NotificationManager.IMPORTANCE_DEFAULT));
    }

    synchronized void begin(String origin, String token, String member) {
        if (session != null && session.origin.equals(origin) && session.token.equals(token) && session.member.equals(member)) return;
        clearMemberAlerts();
        session = new Session(origin, token, member, System.currentTimeMillis());
        reschedule();
    }

    synchronized void end() {
        session = null;
        reschedule();
        clearMemberAlerts();
        if (!worker.isShutdown()) worker.execute(() -> {
            tracking = null;
            deliveryKey = null;
            seen.clear();
            posted.clear();
        });
    }

    synchronized void background(boolean value) {
        if (background == value) return;
        background = value;
        reschedule();
    }

    synchronized boolean matches(String member, String origin) {
        return session != null && session.member.equals(member) && session.origin.equals(origin);
    }

    synchronized void close() {
        end();
        worker.shutdownNow();
    }

    private void reschedule() {
        lifecycle++;
        if (polling != null) { polling.cancel(false); polling = null; }
        if (session == null || worker.isShutdown()) return;
        if (background) polling = worker.scheduleWithFixedDelay(this::poll, 0, 15, TimeUnit.SECONDS);
        else worker.execute(this::poll);
    }

    private void poll() {
        final Session current;
        final boolean away;
        final long revision;
        synchronized (this) { current = session; away = background; revision = lifecycle; }
        if (current == null) return;
        if (current != tracking) {
            clearPosted();
            seen.clear();
            deliveryKey = UUID.nameUUIDFromBytes((current.origin + "/" + current.member).getBytes(StandardCharsets.UTF_8)).toString();
            try {
                JSONArray saved = new JSONArray(context.getSharedPreferences("club-alert-delivery", Context.MODE_PRIVATE).getString(deliveryKey, "[]"));
                for (int i = 0; i < saved.length(); i++) seen.add(saved.getString(i));
            } catch (Exception ignored) { /* Older installations have no delivery history. */ }
            tracking = current;
            checkedLifecycle = -1;
            clubChecked = 0;
        }
        if (!away && checkedLifecycle == revision) return;
        if (!away) clearPosted();
        long elapsed = SystemClock.elapsedRealtime();
        boolean club = away && (checkedLifecycle != revision || elapsed - clubChecked >= 60_000);
        try {
            JSONObject payload = new JSONObject().put("background", away).put("club", club).put("since", current.since);
            LocalServerHttp.Response response = LocalServerHttp.request(current.origin, "/api/me/activity", "POST", current.token, payload.toString());
            synchronized (this) {
                if (session != current || lifecycle != revision) return;
                if (response.status() == 401 || response.status() == 403 || response.status() == 410) {
                    end(); return;
                }
                if (response.status() != 200) return;
                checkedLifecycle = revision;
                if (club) clubChecked = elapsed;
                if (away) reconcile(current, new JSONObject(response.body()).getJSONArray("notices"), club);
            }
        } catch (Exception ignored) { /* Retry the same account after Wi-Fi or the host returns. */ }
    }

    private void clearMemberAlerts() {
        for (android.service.notification.StatusBarNotification item : manager.getActiveNotifications()) {
            String channel = item.getNotification().getChannelId();
            if (PLAY.equals(channel) || INVITES.equals(channel) || TOURNEYS.equals(channel))
                manager.cancel(item.getTag(), item.getId());
        }
    }

    private void clearPosted() {
        for (String tag : posted.keySet()) manager.cancel(tag, 1);
        posted.clear();
    }

    private void reconcile(Session current, JSONArray notices, boolean full) throws Exception {
        Set<String> valid = new HashSet<>();
        boolean delivered = false;
        for (int i = 0; i < notices.length(); i++) {
            JSONObject item = notices.getJSONObject(i);
            String kind = item.getString("kind"), target = item.getString("target"), key = item.getString("key");
            String channel, text;
            switch (kind) {
                case "turn": channel = PLAY; text = "Your move is ready."; break;
                case "ping": channel = PLAY; text = "Your opponent sent a table ping."; break;
                case "table-invite": channel = INVITES; text = "You have a table invitation."; break;
                case "friend-request": channel = INVITES; text = "You have a friend request."; break;
                case "tournament-invite": channel = INVITES; text = "You have a tournament invitation."; break;
                case "upcoming": channel = TOURNEYS; text = "Your tournament begins within 15 minutes."; break;
                case "friend-host": channel = TOURNEYS; text = "A friend is hosting a tournament."; break;
                default: continue;
            }
            String tag = kind + "/" + target;
            valid.add(tag);
            if (!manager.areNotificationsEnabled() || seen.contains(key)) continue;
            Intent open = new Intent(context, MainActivity.class).setAction(TAP)
                .setIdentifier(current.member + ":" + tag)
                .putExtra("member", current.member).putExtra("origin", current.origin)
                .putExtra("kind", kind).putExtra("target", target)
                .setFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            Notification note = new Notification.Builder(context, channel).setSmallIcon(R.drawable.ic_club_notice)
                .setContentTitle(context.getString(R.string.cribbage_name)).setContentText(text).setVisibility(Notification.VISIBILITY_PRIVATE)
                .setAutoCancel(true).setContentIntent(PendingIntent.getActivity(context, 0, open,
                    PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT)).build();
            manager.notify(tag, 1, note);
            posted.put(tag, channel);
            seen.add(key);
            delivered = true;
            if (seen.size() > 1024) seen.remove(seen.iterator().next());
        }
        if (delivered) context.getSharedPreferences("club-alert-delivery", Context.MODE_PRIVATE).edit()
            .putString(deliveryKey, new JSONArray(seen).toString()).apply();
        for (Iterator<Map.Entry<String, String>> it = posted.entrySet().iterator(); it.hasNext();) {
            Map.Entry<String, String> entry = it.next();
            if (!valid.contains(entry.getKey()) && (full || PLAY.equals(entry.getValue()))) {
                manager.cancel(entry.getKey(), 1); it.remove();
            }
        }
    }
}
