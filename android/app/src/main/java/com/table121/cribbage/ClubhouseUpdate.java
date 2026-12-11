package com.table121.cribbage;

import android.content.Context;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import com.getcapacitor.JSObject;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Arrays;
import java.util.HashSet;
import java.util.concurrent.TimeUnit;

/** Public downloads on the selected Wi-Fi host. No credentials, alternate URLs or redirects. */
final class ClubhouseUpdate {
    private static final String APK = "/downloads/Table121.apk";
    private static final long MAX_BYTES = 256L * 1024 * 1024;
    static final class Problem extends IOException {
        Problem(String message) { super(message); }
    }
    record Build(String version, int code, long bytes, String sha256, String builtAt) {
        JSObject json() {
            JSObject result = new JSObject();
            result.put("version", version);
            result.put("versionCode", code);
            result.put("bytes", bytes);
            result.put("sha256", sha256);
            result.put("builtAt", builtAt);
            return result;
        }
    }

    static Build latest(String origin) throws Exception {
        return latest(origin, null);
    }

    static Build latest(String origin, android.net.Network network) throws Exception {
        LocalServerHttp.Response response = LocalServerHttp.request(network, origin, "/downloads/latest.json", "GET", null, null);
        if (response.status() != 200) throw new Problem("The clubhouse could not provide its update list. Try again shortly.");
        try {
            JSONArray builds = new JSONObject(response.body()).getJSONArray("builds");
            if (builds.length() == 0) return null;
            // This channel publishes exactly one universal APK. Older download aliases are never followed.
            if (builds.length() == 1) {
                JSONObject item = builds.getJSONObject(0);
                String version = item.getString("version"), sha = item.getString("sha256"), at = item.getString("builtAt");
                int code = item.getInt("versionCode");
                long bytes = item.getLong("bytes");
                if (APK.equals(item.getString("url")) && version.matches("[a-zA-Z0-9._+\\-]{1,64}") &&
                    item.get("versionCode") instanceof Number && item.getDouble("versionCode") == code && code > 0 &&
                    item.get("bytes") instanceof Number && item.getDouble("bytes") == bytes && bytes > 0 && bytes <= MAX_BYTES &&
                    sha.matches("[0-9a-f]{64}")) {
                    Instant.parse(at);
                    return new Build(version, code, bytes, sha, at);
                }
            }
        } catch (org.json.JSONException | java.time.format.DateTimeParseException malformed) {
            // A half-published or old manifest is retryable.
        }
        throw new Problem("The clubhouse update list is incomplete. Try checking again.");
    }

    static PackageInfo installed(Context context) throws PackageManager.NameNotFoundException {
        return context.getPackageManager().getPackageInfo(context.getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES);
    }

    static File directory(Context context) { return new File(context.getCacheDir(), "app-updates"); }

    static void expire(File directory) {
        File[] files = directory.listFiles();
        if (files == null) return;
        long cutoff = System.currentTimeMillis() - TimeUnit.DAYS.toMillis(1);
        for (File file : files) if (file.isFile() && file.lastModified() < cutoff) file.delete();
    }

    static File download(Context context, String origin, Build build) throws Exception {
        File directory = directory(context);
        Files.createDirectories(directory.toPath());
        File staged = File.createTempFile("incoming-", ".apk", directory);
        try {
            HttpURLConnection connection = LocalServerHttp.connection(URI.create(origin + APK), "GET", null);
            try {
                connection.setRequestProperty("Accept", "application/vnd.android.package-archive");
                if (connection.getResponseCode() != 200)
                    throw new Problem("The APK is unavailable. Check for updates again.");
                if (connection.getContentLengthLong() >= 0 && connection.getContentLengthLong() != build.bytes())
                    throw new Problem("The download changed. Check for updates again.");
                try (InputStream input = connection.getInputStream(); FileOutputStream output = new FileOutputStream(staged)) {
                    copyVerified(input, output, build);
                }
            } finally { connection.disconnect(); }
            PackageManager pm = context.getPackageManager();
            PackageInfo archive = pm.getPackageArchiveInfo(staged.getAbsolutePath(), PackageManager.GET_SIGNING_CERTIFICATES);
            PackageInfo current = installed(context);
            if (archive == null || !context.getPackageName().equals(archive.packageName) ||
                archive.getLongVersionCode() != build.code() || !build.version().equals(archive.versionName) ||
                archive.getLongVersionCode() <= current.getLongVersionCode() ||
                !sameSigners(current, archive)) {
                throw new Problem("This APK could not be verified as a ClubHouse update.");
            }
            // A later transfer cannot replace the content a pending system installer was granted.
            File verified = new File(directory, build.sha256() + ".apk");
            Files.move(staged.toPath(), verified.toPath(), StandardCopyOption.REPLACE_EXISTING);
            return verified;
        } finally { staged.delete(); }
    }

    static void copyVerified(InputStream input, java.io.OutputStream output, Build build) throws Exception {
        MessageDigest hash = MessageDigest.getInstance("SHA-256");
        long bytes = 0;
        byte[] buffer = new byte[65536];
        int read;
        while ((read = input.read(buffer)) != -1) {
            bytes += read;
            if (bytes > build.bytes()) throw new Problem("The download changed. Check for updates again.");
            hash.update(buffer, 0, read);
            output.write(buffer, 0, read);
        }
        StringBuilder digest = new StringBuilder(64);
        for (byte b : hash.digest()) digest.append(Character.forDigit((b >>> 4) & 15, 16)).append(Character.forDigit(b & 15, 16));
        if (bytes != build.bytes() || !build.sha256().contentEquals(digest))
            throw new Problem("The APK was incomplete or changed. Check for updates again.");
    }

    private static boolean sameSigners(PackageInfo installed, PackageInfo archive) {
        if (installed.signingInfo == null || archive.signingInfo == null) return false;
        Signature[] current = installed.signingInfo.getApkContentsSigners(), next = archive.signingInfo.getApkContentsSigners();
        return current != null && next != null && current.length > 0 &&
            new HashSet<>(Arrays.asList(current)).equals(new HashSet<>(Arrays.asList(next)));
    }
}
