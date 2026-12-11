package com.table121.cribbage;

import android.net.Network;
import java.io.ByteArrayOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.ProtocolException;
import java.net.Proxy;
import java.net.URI;
import java.nio.charset.StandardCharsets;

/** HTTP transport for requests admitted by LocalServerPolicy. */
final class LocalServerHttp {
    private static final int MAX_RESPONSE_BYTES = 4 * 1024 * 1024;
    record Response(int status, String body) {}
    static final class ResponseTooLarge extends IOException {}

    static Response request(String origin, String path, String method, String token, String body) throws IOException {
        return request(null, origin, path, method, token, body);
    }

    static Response request(Network network, String origin, String path, String method, String token, String body) throws IOException {
        URI target = URI.create(origin + path);
        try {
            return send(network, target, method, token, body);
        } catch (EOFException | ProtocolException interrupted) {
            // Android's fixed-length reader throws ProtocolException on an interrupted body.
            // A write may already have committed. Only a read can be replayed here.
            if (!method.equals("GET")) throw interrupted;
            return send(network, target, method, token, body);
        }
    }

    static HttpURLConnection connection(URI target, String method, String token) throws IOException {
        return connection(null, target, method, token);
    }

    private static HttpURLConnection connection(Network network, URI target, String method, String token) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) (network == null ? target.toURL().openConnection(Proxy.NO_PROXY)
            : network.openConnection(target.toURL(), Proxy.NO_PROXY));
        connection.setConnectTimeout(8000);
        connection.setReadTimeout(12000);
        connection.setInstanceFollowRedirects(false);
        connection.setUseCaches(false);
        connection.setRequestMethod(method);
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("Accept-Encoding", "identity");
        if (token != null) connection.setRequestProperty("Authorization", "Bearer " + token);
        return connection;
    }

    private static Response send(Network network, URI target, String method, String token, String body) throws IOException {
        HttpURLConnection connection = connection(network, target, method, token);
        try {
            if (body != null) {
                byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
                connection.setRequestProperty("Content-Type", "application/json");
                connection.setDoOutput(true);
                connection.setFixedLengthStreamingMode(bytes.length);
                try (OutputStream output = connection.getOutputStream()) { output.write(bytes); }
            }
            int status = connection.getResponseCode();
            if (status >= 300 && status < 400) throw new IOException("Local API redirects are not allowed.");
            long expected = connection.getContentLengthLong();
            if (expected > MAX_RESPONSE_BYTES) throw new ResponseTooLarge();
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            try (InputStream input = status >= 400 ? connection.getErrorStream() : connection.getInputStream()) {
                if (input != null) {
                    byte[] buffer = new byte[8192];
                    int read;
                    while ((read = input.read(buffer)) != -1) {
                        if (output.size() + read > MAX_RESPONSE_BYTES) throw new ResponseTooLarge();
                        output.write(buffer, 0, read);
                    }
                }
            }
            if (expected >= 0 && expected != output.size()) throw new EOFException("Incomplete local server response.");
            return new Response(status, output.toString(StandardCharsets.UTF_8.name()));
        } finally {
            connection.disconnect();
        }
    }
}
