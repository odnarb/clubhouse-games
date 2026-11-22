package com.table121.cribbage;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Local-test builds only. No production token, arbitrary URL, redirects, or WebView networking. */
@CapacitorPlugin(name = "Table121Local")
public class Table121LocalPlugin extends Plugin {
    private final ExecutorService requests = Executors.newFixedThreadPool(3);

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

    private void perform(PluginCall call, String origin, String path, String method, String token, String body) {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) URI.create(origin + path).toURL().openConnection(java.net.Proxy.NO_PROXY);
            connection.setConnectTimeout(8000);
            connection.setReadTimeout(12000);
            connection.setInstanceFollowRedirects(false);
            connection.setUseCaches(false);
            connection.setRequestMethod(method);
            connection.setRequestProperty("Accept", "application/json");
            connection.setRequestProperty("Accept-Encoding", "identity");
            // Local dev proxies can close their upstream connection between polls.
            // Avoid reusing an idle pooled socket for authoritative game requests.
            connection.setRequestProperty("Connection", "close");
            if (token != null) connection.setRequestProperty("Authorization", "Bearer " + token);
            if (body != null) {
                byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
                connection.setRequestProperty("Content-Type", "application/json");
                connection.setDoOutput(true);
                connection.setFixedLengthStreamingMode(bytes.length);
                try (java.io.OutputStream output = connection.getOutputStream()) { output.write(bytes); }
            }
            int status = connection.getResponseCode();
            if (status >= 300 && status < 400) throw new IllegalStateException("Local API redirects are not allowed.");
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            InputStream stream = status >= 400 ? connection.getErrorStream() : connection.getInputStream();
            if (stream != null) try (InputStream input = stream) {
                byte[] buffer = new byte[8192];
                int read;
                while ((read = input.read(buffer)) != -1) {
                    if (output.size() + read > 4 * 1024 * 1024) throw new IllegalStateException("Response too large.");
                    output.write(buffer, 0, read);
                }
            }
            JSObject result = new JSObject();
            result.put("status", status);
            result.put("body", output.toString(StandardCharsets.UTF_8.name()));
            call.resolve(result);
        } catch (Exception error) { call.reject("Cannot reach the local clubhouse. Check Wi-Fi and the server address.", error); }
        finally { if (connection != null) connection.disconnect(); }
    }

    @Override protected void handleOnDestroy() { requests.shutdownNow(); }
}
