package com.table121.cribbage;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.Intent;
import android.app.NotificationManager;
import android.os.Build;
import android.provider.Settings;
import android.net.Uri;
import android.content.pm.PackageInfo;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.getcapacitor.PermissionState;
import java.io.File;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONObject;

/** Local-test builds only. No production token, arbitrary URL, redirects, or WebView networking. */
@CapacitorPlugin(name = "Table121Local", permissions = { @Permission(alias = "alerts", strings = { android.Manifest.permission.POST_NOTIFICATIONS }) })
public class Table121LocalPlugin extends Plugin {
    private final ExecutorService requests = Executors.newFixedThreadPool(3);
    private final AtomicBoolean installingUpdate = new AtomicBoolean();
    private ClubhouseAlerts alerts;
    private boolean appStopped;
    private File exportDirectory() { return new File(getContext().getCacheDir(), "account-exports"); }
    @Override public void load() {
        if (BuildConfig.DEBUG && getConfig().getBoolean("enabled", false)) {
            alerts = new ClubhouseAlerts(getContext());
        }
        requests.execute(() -> {
            LocalAccountExport.expire(exportDirectory());
            ClubhouseUpdate.expire(ClubhouseUpdate.directory(getContext()));
        });
    }

    private boolean enabled() {
        String localUrl = getBridge().getLocalUrl();
        return alerts != null && getBridge().getServerUrl() == null &&
            ("https://localhost".equals(localUrl) || "https://localhost/".equals(localUrl));
    }

    private void requireEnabled() {
        if (!enabled()) throw new IllegalStateException("Local connections are unavailable in this build.");
    }

    private SharedPreferences preferences() {
        return getContext().getSharedPreferences("table121-local-server", Context.MODE_PRIVATE);
    }

    private String selectedOrigin() {
        String value = preferences().getString("origin", getConfig().getString("defaultOrigin", ""));
        return value == null || value.isEmpty() ? "" : LocalServerPolicy.origin(value);
    }

    private JSObject settingsValue() {
        JSObject result = new JSObject();
        result.put("enabled", enabled());
        result.put("origin", enabled() ? selectedOrigin() : "");
        return result;
    }

    @PluginMethod public void settings(PluginCall call) {
        try {
            if (BuildConfig.DEBUG) ClubhouseUpdateJob.configure(getContext(), enabled() ? selectedOrigin() : "");
            call.resolve(settingsValue());
        }
        catch (Exception error) { call.reject("Local settings could not be loaded.", error); }
    }

    private String updateOrigin() throws ClubhouseUpdate.Problem {
        String origin = enabled() ? selectedOrigin() : "";
        if (origin.isEmpty()) throw new ClubhouseUpdate.Problem("Choose your clubhouse server in Settings to check for updates.");
        return origin;
    }

    @PluginMethod public void checkUpdate(PluginCall call) {
        requests.execute(() -> {
            try {
                String origin = updateOrigin();
                PackageInfo current = ClubhouseUpdate.installed(getContext());
                ClubhouseUpdate.Build latest = ClubhouseUpdate.latest(origin);
                if (!origin.equals(selectedOrigin())) throw new ClubhouseUpdate.Problem("Your clubhouse changed. Check for updates again.");
                JSObject result = new JSObject();
                result.put("installedVersion", current.versionName);
                result.put("installedCode", current.getLongVersionCode());
                result.put("latest", latest == null ? JSONObject.NULL : latest.json());
                result.put("presentedCode", ClubhouseUpdateJob.presented(getContext(), origin));
                if (call.getBoolean("notify", false))
                    ClubhouseUpdateJob.deliver(getContext(), origin, current.getLongVersionCode(), latest);
                call.resolve(result);
            } catch (Exception error) { rejectUpdate(call, error); }
        });
    }

    @PluginMethod public void updatePresented(PluginCall call) {
        try {
            String origin = updateOrigin();
            if (origin.equals(call.getString("origin"))) ClubhouseUpdateJob.markPresented(getContext(), origin, call.getInt("code", 0));
            call.resolve();
        } catch (Exception error) { rejectUpdate(call, error); }
    }

    @PluginMethod public void consumeUpdateTap(PluginCall call) {
        JSObject result = new JSObject();
        Intent intent = getActivity().getIntent();
        if (intent != null && ClubhouseUpdateJob.TAP.equals(intent.getAction())) {
            if (enabled() && selectedOrigin().equals(intent.getStringExtra("origin")))
                result.put("code", intent.getIntExtra("build", 0));
            intent.setAction(null);
        }
        call.resolve(result);
    }

    @PluginMethod public void installUpdate(PluginCall call) {
        if (!installingUpdate.compareAndSet(false, true)) {
            call.reject("An update is already being prepared.");
            return;
        }
        requests.execute(() -> {
            try {
                String origin = updateOrigin();
                ClubhouseUpdate.Build latest = ClubhouseUpdate.latest(origin);
                if (latest == null || latest.code() != call.getInt("versionCode", 0) || !latest.sha256().equals(call.getString("sha256")))
                    throw new ClubhouseUpdate.Problem("The clubhouse build changed. Check for updates again.");
                if (latest.code() <= ClubhouseUpdate.installed(getContext()).getLongVersionCode())
                    throw new ClubhouseUpdate.Problem("ClubHouse is up to date.");
                File archive = getContext().getPackageManager().canRequestPackageInstalls()
                    ? ClubhouseUpdate.download(getContext(), origin, latest) : null;
                getActivity().runOnUiThread(() -> openUpdate(call, origin, archive));
            } catch (Exception error) {
                installingUpdate.set(false);
                rejectUpdate(call, error);
            }
        });
    }

    private void openUpdate(PluginCall call, String origin, File archive) {
        try {
            if (!origin.equals(updateOrigin())) throw new ClubhouseUpdate.Problem("Your clubhouse changed. Check for updates again.");
            if (!getActivity().hasWindowFocus()) throw new ClubhouseUpdate.Problem("Return to ClubHouse and tap Install update again.");
            boolean installer = archive != null && getContext().getPackageManager().canRequestPackageInstalls();
            Intent intent;
            if (installer) {
                Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", archive);
                intent = new Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            } else {
                intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.fromParts("package", getContext().getPackageName(), null));
            }
            getActivity().startActivity(intent);
            JSObject result = new JSObject();
            result.put("status", installer ? "installer-opened" : "permission-required");
            call.resolve(result);
        } catch (android.content.ActivityNotFoundException | SecurityException error) {
            call.reject("Android could not open the installer. Check your phone’s app installation settings.", error);
        } catch (Exception error) { rejectUpdate(call, error); }
        finally { installingUpdate.set(false); }
    }

    private void rejectUpdate(PluginCall call, Exception error) {
        call.reject(error instanceof ClubhouseUpdate.Problem ? error.getMessage() :
            "Couldn’t get the update from your clubhouse. Check Wi-Fi, the server address and available storage.", error);
    }

    @PluginMethod public void configure(PluginCall call) {
        try {
            requireEnabled();
            String value = call.getString("origin", "");
            String origin = value.isEmpty() ? "" : LocalServerPolicy.origin(value);
            if (!preferences().edit().putString("origin", origin).commit()) throw new IllegalStateException("Save failed.");
            ClubhouseUpdateJob.configure(getContext(), origin);
            alerts.end();
            call.resolve(settingsValue());
        } catch (Exception error) { call.reject("The local server address could not be saved.", error); }
    }

    @PluginMethod public void watchActivity(PluginCall call) {
        try {
            requireEnabled();
            String token = call.getString("token");
            if (token == null) alerts.end();
            else {
                String origin = selectedOrigin(), member = call.getString("member", "");
                if (origin.isEmpty() || !origin.equals(call.getString("origin")) || !member.matches("m_[0-9a-f]{28}"))
                    throw new IllegalStateException("Choose your clubhouse first.");
                LocalServerPolicy.request("/api/me/activity", "POST", token, null);
                alerts.begin(origin, token, member);
            }
            call.resolve();
        } catch (Exception error) { call.reject("The Wi-Fi clubhouse connection could not start.", error); }
    }

    @PluginMethod public void alertPermission(PluginCall call) {
        if (!enabled()) { call.reject("Alerts require a Wi-Fi clubhouse."); return; }
        if (call.getBoolean("ask", false) && Build.VERSION.SDK_INT >= 33 && getPermissionState("alerts") != PermissionState.GRANTED) {
            requestPermissionForAlias("alerts", call, "alertPermissionResult");
        } else alertPermissionResult(call);
    }
    @PermissionCallback private void alertPermissionResult(PluginCall call) {
        JSObject result = new JSObject();
        result.put("allowed", getContext().getSystemService(NotificationManager.class).areNotificationsEnabled());
        call.resolve(result);
    }

    @PluginMethod public void alertSettings(PluginCall call) {
        getActivity().startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
            .putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName()));
        call.resolve();
    }
    @PluginMethod public void consumeAlert(PluginCall call) {
        JSObject result = new JSObject();
        Intent intent = getActivity().getIntent();
        if (intent != null && ClubhouseAlerts.TAP.equals(intent.getAction())) {
            if (alerts != null && alerts.matches(intent.getStringExtra("member"), intent.getStringExtra("origin"))) {
                result.put("kind", intent.getStringExtra("kind"));
                result.put("target", intent.getStringExtra("target"));
            }
            intent.setAction(null);
        }
        call.resolve(result);
    }
    @Override protected void handleOnNewIntent(Intent intent) {
        if (ClubhouseUpdateJob.TAP.equals(intent.getAction())) {
            getActivity().setIntent(intent);
            notifyListeners("clubUpdate", new JSObject());
        } else if (ClubhouseAlerts.TAP.equals(intent.getAction())) {
            getActivity().setIntent(intent);
            notifyListeners("clubNotice", new JSObject());
        }
    }
    void updateAlertVisibility() {
        if (alerts != null) alerts.background(appStopped || !"cribbage".equals(((MainActivity) getActivity()).getGameEntry()));
    }
    @Override protected void handleOnStart() { appStopped = false; updateAlertVisibility(); }
    @Override protected void handleOnStop() { appStopped = true; updateAlertVisibility(); }

    @PluginMethod public void probe(PluginCall call) {
        try {
            requireEnabled();
            final String origin = LocalServerPolicy.origin(call.getString("origin"));
            requests.execute(() -> perform(call, origin, "/healthz", "GET", null, null));
        } catch (Exception error) { call.reject("A private local server address is required.", error); }
    }

    @PluginMethod public void request(PluginCall call) {
        try {
            requireEnabled();
            final String origin = selectedOrigin();
            if (origin.isEmpty()) throw new IllegalStateException("Choose a local server first.");
            final String path = call.getString("path"), method = call.getString("method", "GET");
            final String token = call.getString("token"), body = call.getString("body");
            LocalServerPolicy.request(path, method, token, body);
            requests.execute(() -> perform(call, origin, path, method, token, body));
        } catch (Exception error) { call.reject("The local API request is not allowed.", error); }
    }

    @PluginMethod public void exportAccount(PluginCall call) {
        try {
            requireEnabled();
            final String origin = selectedOrigin();
            if (origin.isEmpty() || !origin.equals(call.getString("origin"))) throw new IllegalStateException("Choose the current server.");
            final String token = call.getString("token");
            requests.execute(() -> {
                try {
                    LocalAccountExport.Result result = LocalAccountExport.download(origin, token, exportDirectory());
                    JSObject response = new JSObject();
                    response.put("status", result.status());
                    if (result.file() != null) response.put("uri", Uri.fromFile(result.file()).toString());
                    call.resolve(response);
                } catch (Exception error) { call.reject("The export could not be saved. Check Wi-Fi and free storage.", error); }
            });
        } catch (Exception error) { call.reject("Choose the current local server before exporting.", error); }
    }

    private void perform(PluginCall call, String origin, String path, String method, String token, String body) {
        try {
            LocalServerHttp.Response response = LocalServerHttp.request(origin, path, method, token, body);
            JSObject result = new JSObject();
            result.put("status", response.status());
            result.put("body", response.body());
            call.resolve(result);
        } catch (LocalServerHttp.ResponseTooLarge error) {
            call.reject("The local server response exceeds 4 MiB.", "response_too_large", error);
        } catch (Exception error) { call.reject("Cannot reach the local clubhouse. Check Wi-Fi and the server address.", error); }
    }

    @Override protected void handleOnDestroy() {
        if (alerts != null) alerts.close();
        requests.shutdownNow();
    }
}
