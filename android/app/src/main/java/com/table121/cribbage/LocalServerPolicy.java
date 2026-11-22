package com.table121.cribbage;

import java.net.URI;

/** Shared, dependency-free validation for the debug-only local transport. */
public final class LocalServerPolicy {
    private LocalServerPolicy() {}

    public static String origin(String value) {
        if (value == null || !value.matches("https?://(?:[0-9]{1,3}\\.){3}[0-9]{1,3}(?::[0-9]{1,5})?/?"))
            throw new IllegalArgumentException("A private IPv4 server origin is required.");
        URI uri = URI.create(value);
        String host = uri.getHost();
        if (host == null) throw new IllegalArgumentException("Invalid server address.");
        String[] parts = host.split("\\.");
        int[] octets = new int[4];
        for (int i = 0; i < 4; i++) {
            octets[i] = Integer.parseInt(parts[i]);
            if (octets[i] > 255 || !Integer.toString(octets[i]).equals(parts[i]))
                throw new IllegalArgumentException("Use canonical IPv4 notation.");
        }
        boolean privateIp = octets[0] == 10 || (octets[0] == 172 && octets[1] >= 16 && octets[1] <= 31) ||
            (octets[0] == 192 && octets[1] == 168);
        int port = uri.getPort();
        if (!privateIp || port == 0 || port > 65535) throw new IllegalArgumentException("Private server address required.");
        boolean defaultPort = (uri.getScheme().equals("http") && port == 80) || (uri.getScheme().equals("https") && port == 443);
        return uri.getScheme() + "://" + host + (port < 0 || defaultPort ? "" : ":" + port);
    }

    public static void request(String path, String method, String token, String body) {
        if (path == null || path.length() > 2048 || !path.startsWith("/api/") || path.contains("#") ||
            path.contains("\\") || path.chars().anyMatch(c -> c <= 32 || c > 126))
            throw new IllegalArgumentException("Only local API paths are supported.");
        URI uri = URI.create(path);
        if (uri.isAbsolute() || uri.getRawAuthority() != null || !uri.normalize().equals(uri) || uri.getPath().contains(".."))
            throw new IllegalArgumentException("Invalid API path.");
        if (!java.util.Set.of("GET", "POST", "PATCH", "DELETE").contains(method))
            throw new IllegalArgumentException("Unsupported request method.");
        if (token == null || !token.matches("dev:[a-zA-Z0-9_-]{1,40}"))
            throw new IllegalArgumentException("Only local test identities are supported.");
        if (body != null && (body.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 16384 || method.equals("GET")))
            throw new IllegalArgumentException("Invalid request body.");
    }
}
