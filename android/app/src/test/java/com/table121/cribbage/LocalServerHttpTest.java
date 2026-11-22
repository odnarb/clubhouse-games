package com.table121.cribbage;

import static org.junit.Assert.*;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.File;
import java.io.InputStreamReader;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.junit.Test;

public class LocalServerHttpTest {
    private record Reply(int declaredBytes, byte[] body) {}

    private List<String> serve(ServerSocket server, List<Reply> replies) {
        List<String> methods = new ArrayList<>();
        try {
            for (Reply reply : replies) {
                try (Socket client = server.accept()) {
                    client.setSoTimeout(3000);
                    BufferedReader input = new BufferedReader(new InputStreamReader(client.getInputStream(), StandardCharsets.US_ASCII));
                    String method = input.readLine().split(" ")[0];
                    methods.add(method);
                    while (!input.readLine().isEmpty()) { /* drain request headers */ }
                    if (method.equals("POST")) { input.read(); input.read(); } // The fixture sends "{}".
                    String headers = "HTTP/1.1 200 OK\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: " + reply.declaredBytes() + "\r\nConnection: close\r\n\r\n";
                    client.getOutputStream().write(headers.getBytes(StandardCharsets.US_ASCII));
                    client.getOutputStream().write(reply.body());
                }
            }
            return methods;
        } catch (IOException error) {
            throw new RuntimeException(error);
        }
    }

    @Test public void truncatedReadsRetryOnceAndWritesAreNeverReplayed() throws Exception {
        byte[] complete = "{\"table\":\"Cribbage ♣\"}".getBytes(StandardCharsets.UTF_8);
        Reply ok = new Reply(complete.length, complete);
        Reply interrupted = new Reply(complete.length, new byte[]{'{'});
        Reply oversized = new Reply(4 * 1024 * 1024 + 1, new byte[0]);
        try (ServerSocket server = new ServerSocket(0, 10, InetAddress.getByName("127.0.0.1"))) {
            server.setSoTimeout(3000);
            List<Reply> replies = List.of(interrupted, ok, interrupted, interrupted, interrupted, ok, oversized);
            CompletableFuture<List<String>> methods = CompletableFuture.supplyAsync(() -> serve(server, replies));
            String origin = "http://127.0.0.1:" + server.getLocalPort();
            LocalServerHttp.Response recovered = LocalServerHttp.request(origin, "/api/tables", "GET", "dev:test", null);
            assertEquals(200, recovered.status());
            assertEquals(new String(complete, StandardCharsets.UTF_8), recovered.body());
            assertThrows(IOException.class, () -> LocalServerHttp.request(origin, "/api/tables", "GET", "dev:test", null));
            assertThrows(IOException.class, () -> LocalServerHttp.request(origin, "/api/tables", "POST", "dev:test", "{}"));
            assertEquals(200, LocalServerHttp.request(origin, "/api/tables", "GET", "dev:test", null).status());
            assertThrows(LocalServerHttp.ResponseTooLarge.class, () -> LocalServerHttp.request(origin, "/api/me/export", "GET", "dev:test", null));
            assertEquals(List.of("GET", "GET", "GET", "GET", "POST", "GET", "GET"), methods.get(3, TimeUnit.SECONDS));
        }
    }

    @Test public void largeAccountExportsStreamToPrivateFilesAndIncompleteFilesAreRemoved() throws Exception {
        File directory = Files.createTempDirectory("table121-export-test").toFile();
        try (ServerSocket server = new ServerSocket(0, 10, InetAddress.getByName("127.0.0.1"))) {
            server.setSoTimeout(3000);
            byte[] json = ("{\"note\":\"" + "a".repeat(4 * 1024 * 1024) + "\"}").getBytes(StandardCharsets.UTF_8);
            List<Reply> replies = List.of(new Reply(json.length, json), new Reply(json.length, new byte[]{'{'}));
            CompletableFuture<List<String>> methods = CompletableFuture.supplyAsync(() -> serve(server, replies));
            String origin = "http://127.0.0.1:" + server.getLocalPort();
            LocalAccountExport.Result full = LocalAccountExport.download(origin, "dev:test", directory);
            assertEquals(200, full.status());
            assertArrayEquals(json, Files.readAllBytes(full.file().toPath()));
            assertThrows(IOException.class, () -> LocalAccountExport.download(origin, "dev:test", directory));
            assertEquals(1, directory.listFiles().length);
            assertEquals(List.of("GET", "GET"), methods.get(3, TimeUnit.SECONDS));
            assertTrue(full.file().setLastModified(System.currentTimeMillis() - TimeUnit.DAYS.toMillis(2)));
            LocalAccountExport.expire(directory);
            assertEquals(0, directory.listFiles().length);
        } finally {
            for (File file : directory.listFiles()) Files.delete(file.toPath());
            Files.delete(directory.toPath());
        }
    }
}
