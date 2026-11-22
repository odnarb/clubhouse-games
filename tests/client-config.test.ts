import test from "node:test";
import assert from "node:assert/strict";
import { clientConfig, isAuthCallback, privateLanOrigin } from "../src/mvp/config.ts";
import { ApiFailure, ClubApi } from "../src/mvp/api.ts";

const localhost = { origin: "http://localhost:5173", hostname: "localhost" };
const auth = {
  VITE_AUTH0_DOMAIN: "example.us.auth0.com",
  VITE_AUTH0_CLIENT_ID: "public-client-id",
  VITE_AUTH0_AUDIENCE: "https://api.table121.example",
};

test("bundled local capability requires a native debug bridge result and explicit build flag", () => {
  const location = { origin: "https://localhost", hostname: "localhost" };
  const env = { DEV: false, VITE_LOCAL_NATIVE: "true", VITE_API_URL: "https://production.example" };
  const local = { available: true, origin: "http://192.168.1.42:5173" };
  const config = clientConfig(env, location, true, local);
  assert.equal(config.localNative, true);
  assert.equal(config.development, true);
  assert.equal(config.apiUrl, local.origin);
  for (const candidate of [
    clientConfig(env, location, false, local),
    clientConfig({ ...env, VITE_LOCAL_NATIVE: "false" }, location, true, local),
    clientConfig(env, location, true),
    clientConfig(env, location, true, { ...local, available: false }),
    clientConfig(env, location, true, { ...local, origin: "https://public.example" }),
  ]) assert.equal(candidate.development, false);
  const disconnected = clientConfig(env, location, true, { available: true, origin: "" });
  assert.equal(disconnected.localNative, true, "Settings remain available without a saved server");
  assert.equal(disconnected.development, false);
  const mixedEnvironment = clientConfig({ ...auth, ...env }, location, true, { available: true, origin: "" });
  assert.equal(mixedEnvironment.ready, false, "A local edition never falls back to production credentials");
  assert.equal(mixedEnvironment.apiUrl, "");
});

test("development identity is restricted to explicit local browser development", () => {
  assert.equal(
    clientConfig({ DEV: true, VITE_DEV_AUTH: "true" }, localhost, false).development,
    true,
  );
  for (const env of [
    { DEV: false, VITE_DEV_AUTH: "true" },
    { DEV: true },
    { DEV: true, VITE_DEV_AUTH: "false" },
  ])
    assert.equal(clientConfig(env, localhost, false).development, false);
  assert.equal(
    clientConfig(
      { DEV: true, VITE_DEV_AUTH: "true" },
      { origin: "https://club.example", hostname: "club.example" },
      false,
    ).development,
    false,
  );
  assert.equal(
    clientConfig({ DEV: true, VITE_DEV_AUTH: "true" }, localhost, true).development,
    false,
  );
});

test("web uses same-origin API while Android requires its deployed API address", () => {
  const web = clientConfig(auth, localhost, false);
  assert.equal(web.ready, true);
  assert.equal(web.apiUrl, localhost.origin);
  assert.equal(web.redirectUri, "http://localhost:5173/");
  assert.equal(clientConfig(auth, localhost, true).ready, false);
  const native = clientConfig({ ...auth, VITE_API_URL: "https://club.example/" }, localhost, true);
  assert.equal(native.ready, true);
  assert.equal(native.apiUrl, "https://club.example");
  assert.equal(
    native.redirectUri,
    "com.table121.cribbage://example.us.auth0.com/capacitor/com.table121.cribbage/callback",
  );
});

test("LAN test identities require explicit development opt-in on a private IPv4 browser origin", () => {
  const env = { DEV: true, VITE_DEV_AUTH: "true", VITE_DEV_LAN: "true" };
  for (const hostname of ["10.1.2.3", "172.16.0.2", "172.31.255.254", "192.168.1.42"]) {
    const location = { hostname, origin: `http://${hostname}:5173` };
    const config = clientConfig(
      { ...env, VITE_API_URL: "https://old-deployment.example" },
      location,
      false,
    );
    assert.equal(config.development, true, hostname);
    assert.equal(
      config.apiUrl,
      location.origin,
      "LAN identities must stay on the same-origin proxy",
    );
    assert.equal(
      clientConfig({ ...env, VITE_DEV_LAN: "false" }, location, false).development,
      false,
    );
    assert.equal(
      clientConfig({ ...env, VITE_DEV_AUTH: "false" }, location, false).development,
      false,
    );
    assert.equal(clientConfig({ ...env, DEV: false }, location, false).development, false);
    assert.equal(clientConfig(env, location, true).development, false);
  }
  for (const hostname of [
    "8.8.8.8",
    "172.15.1.2",
    "172.32.1.2",
    "192.169.1.2",
    "192.168.999.2",
    "10.1.2.3.example",
    "club.example",
    "0.0.0.0",
    "169.254.1.2",
    "[fd00::1]",
  ]) {
    assert.equal(
      clientConfig(env, { hostname, origin: `http://${hostname}:5173` }, false).development,
      false,
      hostname,
    );
  }
});

test("native local identities require every opt-in and stay on the private server origin", () => {
  const env = {
    DEV: true,
    VITE_DEV_AUTH: "true",
    VITE_DEV_LAN: "true",
    VITE_DEV_NATIVE_LAN: "true",
    VITE_API_URL: "https://stale-production.example",
  };
  for (const hostname of ["10.1.2.3", "172.16.0.2", "172.31.255.254", "192.168.1.42"]) {
    const location = { hostname, origin: `http://${hostname}:5173` };
    const config = clientConfig(env, location, true);
    assert.equal(config.development, true);
    assert.equal(config.apiUrl, location.origin);
    for (const disabled of [
      { DEV: false },
      { DEV: "true" },
      { VITE_DEV_AUTH: "false" },
      { VITE_DEV_LAN: "false" },
      { VITE_DEV_NATIVE_LAN: "false" },
      { VITE_DEV_NATIVE_LAN: undefined },
    ]) {
      assert.equal(clientConfig({ ...env, ...disabled }, location, true).development, false);
    }
  }
  for (const location of [
    localhost,
    { hostname: "localhost", origin: "https://localhost" },
    { hostname: "127.0.0.1", origin: "http://127.0.0.1:5173" },
    { hostname: "8.8.8.8", origin: "http://8.8.8.8:5173" },
    { hostname: "club.example", origin: "https://club.example" },
    { hostname: "192.168.1.42", origin: "https://public.example" },
    { hostname: "192.168.1.42", origin: "ftp://192.168.1.42" },
  ]) {
    assert.equal(clientConfig(env, location, true).development, false, location.origin);
  }
});

test("local native server origins reject public targets, credentials, paths and ambiguous IP forms", () => {
  assert.equal(privateLanOrigin("http://192.168.1.42:5173/"), "http://192.168.1.42:5173");
  assert.equal(privateLanOrigin("https://10.0.0.2:443"), "https://10.0.0.2");
  assert.equal(privateLanOrigin("http://172.31.255.254:65535"), "http://172.31.255.254:65535");
  for (const candidate of [
    "http://8.8.8.8:5173",
    "http://172.15.1.2",
    "http://172.32.1.2",
    "http://192.169.1.2",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://169.254.1.2",
    "http://[fd00::1]",
    "https://club.example",
    "http://192.168.1.42.example",
    "http://192.168.999.2",
    "http://user:password@192.168.1.42:5173",
    "http://192.168.1.42:5173/path",
    "http://192.168.1.42:5173/..",
    "http://192.168.1.42:5173/%2e%2e",
    "http://192.168.1.42:5173?query=1",
    "http://192.168.1.42:5173#fragment",
    "http://192.168.1.42:5173?",
    "http://192.168.1.42:5173#",
    "http://192.168.1.42:0",
    "http://192.168.1.42:65536",
    "http://192.168.1.42:bad",
    "http://0300.0250.1.42",
    "http://0xc0.0xa8.1.42",
    "http://3232235818",
    "http://192.168.298",
    "http://192.168.01.42",
    " http://192.168.1.42",
    "http://192.168.1.42\n",
    "ftp://192.168.1.42",
    "javascript:alert(1)",
    "not-a-url",
  ]) {
    assert.equal(privateLanOrigin(candidate), undefined, candidate);
  }
});

test("native callbacks reject other hosts, schemes, paths, ports and userinfo", () => {
  const callback = clientConfig(auth, localhost, true).redirectUri;
  assert.equal(isAuthCallback(`${callback}?code=abc&state=def`, callback), true);
  assert.equal(isAuthCallback(`${callback}?error=access_denied&state=def`, callback), true);
  for (const candidate of [
    callback.replace("example.us.auth0.com", "evil.example"),
    callback.replace("com.table121.cribbage:", "https:"),
    `${callback}/extra`,
    callback.replace(".com/", ".com:443/"),
    callback.replace("://", "://attacker@"),
    "not-a-url",
  ])
    assert.equal(isAuthCallback(candidate, callback), false, candidate);
});

test("API requests send access token and JSON without cookie credentials", async () => {
  let seen: RequestInit | undefined;
  const fetcher: typeof fetch = async (url, options) => {
    assert.equal(url, "https://club.example/api/tables/abc/actions");
    seen = options;
    return new Response(JSON.stringify({ revision: 12 }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };
  const api = new ClubApi("https://club.example", async () => "test-token", fetcher);
  const body = { requestId: "stable-retry-id", revision: 11, action: { type: "go" } };
  assert.deepEqual(await api.request("/api/tables/abc/actions", { method: "POST", body }), {
    revision: 12,
  });
  assert.equal(seen?.credentials, "omit");
  assert.equal((seen?.headers as Record<string, string>).Authorization, "Bearer test-token");
  assert.equal((seen?.headers as Record<string, string>).Accept, "application/json");
  assert.deepEqual(JSON.parse(String(seen?.body)), body);
});

test("API revision conflicts preserve server error and do not silently retry a move", async () => {
  let calls = 0;
  const api = new ClubApi(
    "",
    async () => "token",
    async () => {
      calls++;
      return new Response(
        JSON.stringify({ error: { code: "revision_conflict", message: "Refresh the table." } }),
        { status: 409 },
      );
    },
  );
  await assert.rejects(
    api.request("/api/tables/a/actions", { method: "POST", body: { requestId: "one" } }),
    (error: unknown) =>
      error instanceof ApiFailure &&
      error.status === 409 &&
      error.code === "revision_conflict" &&
      error.message === "Refresh the table.",
  );
  assert.equal(calls, 1);
});

test("API calls fetch without binding a custom receiver (browser native compatibility)", async () => {
  const transport: typeof fetch = async function (this: unknown) {
    assert.equal(this, undefined);
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };
  const api = new ClubApi("", async () => "token", transport);
  assert.deepEqual(await api.request("/healthz"), { ok: true });
});

test("expired Auth0 sessions become a sign-in recovery condition, not a connection error", async () => {
  for (const error of [
    "login_required",
    "consent_required",
    "missing_refresh_token",
    "invalid_grant",
  ]) {
    let signInNeeded = false;
    const api = new ClubApi(
      "",
      async () => {
        throw { error };
      },
      async () => {
        throw new Error("Must not fetch without token");
      },
      () => {
        signInNeeded = true;
      },
    );
    await assert.rejects(
      api.request("/api/me"),
      (failure: unknown) =>
        failure instanceof ApiFailure &&
        failure.status === 401 &&
        failure.code === "session_expired",
    );
    assert.equal(signInNeeded, true);
  }
});

test("API authorization expiry also invokes recovery, while forbidden does not", async () => {
  for (const status of [401, 403]) {
    let signInNeeded = false;
    const api = new ClubApi(
      "",
      async () => "token",
      async () =>
        new Response(
          JSON.stringify({ error: { code: "access_denied", message: "Access denied" } }),
          { status },
        ),
      () => {
        signInNeeded = true;
      },
    );
    await assert.rejects(
      api.request("/api/me"),
      (failure: unknown) => failure instanceof ApiFailure && failure.status === status,
    );
    assert.equal(signInNeeded, status === 401);
  }
});

test("the shipped Android 12 WebView can send a request with its older AbortSignal", async (t) => {
  // WebView 91 implements abort events and the aborted flag, without throwIfAborted().
  t.mock.method(AbortSignal.prototype, "throwIfAborted", () => assert.fail("unsupported on WebView 91"));
  const api = new ClubApi("", async () => "token", async () => new Response('{"ready":true}'));
  assert.deepEqual(await api.request("/api/me"), { ready: true });
});

test("cancelling a stalled token acquisition never sends a request", async () => {
  const controller = new AbortController();
  let tokens = 0;
  const api = new ClubApi("", async () => {
    tokens++;
    return new Promise<string>(() => {});
  }, async () => assert.fail("cancelled request reached the transport"));
  const request = api.request("/api/me", { signal: controller.signal });
  controller.abort();
  await assert.rejects(request, { code: "connection_timeout" });
  await assert.rejects(api.request("/api/me", { signal: controller.signal }), { code: "connection_timeout" });
  assert.equal(tokens, 1);
});

test("a successful empty response returns null", async () => {
  const api = new ClubApi("", async () => "token", async () => new Response(null, { status: 204 }));
  assert.equal(await api.request("/api/friends/one", { method: "DELETE" }), null);
});

test("the local Android export limit directs members to their browser export", async () => {
  const api = new ClubApi("", async () => "token", async () => {
    throw Object.assign(new Error("Response too large"), { code: "response_too_large" });
  });
  await assert.rejects(api.request("/api/me/export"), { code: "response_too_large", message: /Export my data/ });
});

test("the request deadline includes time spent waiting for an access token", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const api = new ClubApi("", () => new Promise<string>(() => {}), async () => assert.fail());
  const request = api.request("/api/me");
  t.mock.timers.tick(15000);
  await assert.rejects(request, { code: "connection_timeout" });
});

test("successful incomplete or null JSON responses never become typed null screen data", async () => {
  for (const body of ["", "{incomplete", "null"]) {
    const api = new ClubApi(
      "",
      async () => "token",
      async () => new Response(body, { status: 200 }),
    );
    await assert.rejects(
      api.request("/api/social"),
      (error: unknown) =>
        error instanceof ApiFailure && error.status === 0 && error.code === "invalid_response",
    );
  }
  const proxy = new ClubApi(
    "",
    async () => "token",
    async () => new Response("Proxy unavailable", { status: 502 }),
  );
  await assert.rejects(
    proxy.request("/api/social"),
    (error: unknown) => error instanceof ApiFailure && error.status === 502,
  );
});

test("cancellation while reading the response body remains a retryable failure", async () => {
  const cancellation = new AbortController();
  const api = new ClubApi(
    "",
    async () => "token",
    async () =>
      ({
        status: 200,
        ok: true,
        json: async () => {
          cancellation.abort();
          throw new Error("Body stream interrupted");
        },
      }) as Response,
  );
  await assert.rejects(
    api.request("/api/social", { signal: cancellation.signal }),
    (error: unknown) =>
      error instanceof ApiFailure && error.status === 0 && error.code === "connection_timeout",
  );
});
