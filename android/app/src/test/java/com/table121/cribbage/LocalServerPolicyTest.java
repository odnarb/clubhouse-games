package com.table121.cribbage;

import org.junit.Test;
import static org.junit.Assert.*;

public class LocalServerPolicyTest {
    @Test public void canonicalPrivateAddressesNormalizeDefaultPorts() {
        assertEquals("http://192.168.1.42:5173", LocalServerPolicy.origin("http://192.168.1.42:5173/"));
        assertEquals("https://10.0.0.2", LocalServerPolicy.origin("https://10.0.0.2:443"));
        assertEquals("http://172.31.255.254:65535", LocalServerPolicy.origin("http://172.31.255.254:65535"));
    }
    @Test public void publicAmbiguousAndCredentialBearingAddressesAreRejected() {
        for (String value : new String[] {"http://8.8.8.8", "http://localhost", "http://127.0.0.1", "http://169.254.1.1",
            "http://172.15.0.1", "http://172.32.0.1", "http://192.169.1.1", "http://192.168.999.2", "http://192.168.01.2",
            "http://192.168.1.2/path", "http://192.168.1.2?", "http://192.168.1.2#", "http://192.168.1.2:0",
            "http://192.168.1.2:65536", "http://192.168.1.2.example", "http://user:secret@192.168.1.2",
            "http://0xc0.0xa8.1.2", "http://3232235778", "ftp://192.168.1.2", "http://192.168.1.2\n"}) {
            assertThrows(value, IllegalArgumentException.class, () -> LocalServerPolicy.origin(value));
        }
    }
    @Test public void apiRequestsAcceptOnlyLocalIdentityAndBoundedPayloads() {
        LocalServerPolicy.request("/api/members?query=John%20Smith", "GET", "dev:plus_demo", null);
        LocalServerPolicy.request("/api/tables/t-1/actions", "POST", "dev:player-1", "{\"revision\":1}");
        LocalServerPolicy.request("/api/me", "PATCH", "dev:player_2", "{}");
        for (String token : new String[] {"eyJ.production.jwt", "dev:", "dev:space here", "dev:name\r\nX: injected"})
            assertThrows(IllegalArgumentException.class, () -> LocalServerPolicy.request("/api/me", "GET", token, null));
        assertThrows(IllegalArgumentException.class, () -> LocalServerPolicy.request("/api/me", "POST", "dev:p", "x".repeat(16385)));
        assertThrows(IllegalArgumentException.class, () -> LocalServerPolicy.request("/api/me", "GET", "dev:p", "{}"));
    }
    @Test public void unsupportedTargetsAndMethodsNeverReachNetwork() {
        for (String path : new String[] {"https://evil.example/api/me", "//evil.example/api/me", "/healthz", "/downloads/a.apk",
            "/api/../downloads/a.apk", "/api/%2e%2e/downloads/a.apk", "/api/me#fragment", "/api/me\r\nX: injected", "/api/\\evil"})
            assertThrows(path, IllegalArgumentException.class, () -> LocalServerPolicy.request(path, "GET", "dev:p", null));
        for (String method : new String[] {"CONNECT", "TRACE", "OPTIONS", "PUT", "get"})
            assertThrows(IllegalArgumentException.class, () -> LocalServerPolicy.request("/api/me", method, "dev:p", null));
    }
}
