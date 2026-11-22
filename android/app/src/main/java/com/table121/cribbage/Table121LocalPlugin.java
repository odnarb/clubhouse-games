package com.table121.cribbage;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Local-test builds only. No production token, arbitrary URL, redirects, or WebView networking. */
@CapacitorPlugin(name = "Table121Local")
public class Table121LocalPlugin extends Plugin {
    private final ExecutorService requests = Executors.newFixedThreadPool(3);
    private File exportDirectory() { return new File(getContext().getCacheDir(), "account-exports"); }
    @Override public void load() { requests.execute(() -> LocalAccountExport.expire(exportDirectory())); }

    private boolean enabled() {
        return BuildConfig.DEBUG && getConfig().getBoolean("enabled", false) &&
            getBridge().getServerUrl() == null && "https://localhost".equals(getBridge().getLocalUrl().replaceAll("/$", ""));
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
        try { call.resolve(settingsValue()); }
        catch (Exception error) { call.reject("Local settings could not be loaded.", error); }
    }

    @PluginMethod public void configure(PluginCall call) {
        try {
            requireEnabled();
            String value = call.getString("origin", "");
            String origin = value.isEmpty() ? "" : LocalServerPolicy.origin(value);
            if (!preferences().edit().putString("origin", origin).commit()) throw new IllegalStateException("Save failed.");
            call.resolve(settingsValue());
        } catch (Exception error) { call.reject("The local server address could not be saved.", error); }
    }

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

    @Override protected void handleOnDestroy() { requests.shutdownNow(); }
}
