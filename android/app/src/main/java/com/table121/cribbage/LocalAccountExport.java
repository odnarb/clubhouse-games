package com.table121.cribbage;

import java.io.EOFException;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.nio.file.Files;
import java.util.concurrent.TimeUnit;

/** Private cache files shared by the user's choice in the Android share sheet. */
final class LocalAccountExport {
    private static final String PATH = "/api/me/export";
    private static final long RESERVED_SPACE = 16L * 1024 * 1024;
    record Result(int status, File file) {}

    static void expire(File directory) {
        long cutoff = System.currentTimeMillis() - TimeUnit.DAYS.toMillis(1);
        File[] files = directory.listFiles();
        if (files != null) for (File file : files) {
            if (file.isFile() && file.lastModified() < cutoff) file.delete();
        }
    }

    static Result download(String origin, String token, File directory) throws IOException {
        LocalServerPolicy.request(PATH, "GET", token, null);
        Files.createDirectories(directory.toPath());
        expire(directory);
        HttpURLConnection connection = LocalServerHttp.connection(URI.create(origin + PATH), "GET", token);
        try {
            int status = connection.getResponseCode();
            if (status != 200) return new Result(status, null);
            String contentType = connection.getContentType();
            if (contentType == null || !contentType.split(";", 2)[0].trim().equalsIgnoreCase("application/json"))
                throw new IOException("The server did not return a JSON account export.");
            long expected = connection.getContentLengthLong();
            long budget = directory.getUsableSpace() - RESERVED_SPACE;
            if (budget <= 0 || expected > budget) throw new IOException("More free storage is needed for this export.");
            File file = File.createTempFile("table121-my-data-", ".json", directory);
            try {
                long written = 0;
                try (InputStream input = connection.getInputStream(); OutputStream output = Files.newOutputStream(file.toPath())) {
                    byte[] buffer = new byte[32768];
                    int read;
                    while ((read = input.read(buffer)) != -1) {
                        written += read;
                        if (written > budget) throw new IOException("More free storage is needed for this export.");
                        output.write(buffer, 0, read);
                    }
                }
                if (written == 0 || (expected >= 0 && written != expected)) throw new EOFException("The account export was interrupted.");
                return new Result(status, file);
            } catch (IOException | RuntimeException error) {
                Files.deleteIfExists(file.toPath());
                throw error;
            }
        } finally {
            connection.disconnect();
        }
    }
}
