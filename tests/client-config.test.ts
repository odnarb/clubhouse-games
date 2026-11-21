import test from "node:test";
import assert from "node:assert/strict";
import { clientConfig, isAuthCallback } from "../src/mvp/config.ts";
import { ApiFailure, ClubApi } from "../src/mvp/api.ts";

const localhost = { origin: "http://localhost:5173", hostname: "localhost" };
const auth = {
  VITE_AUTH0_DOMAIN: "example.us.auth0.com",
  VITE_AUTH0_CLIENT_ID: "public-client-id",
  VITE_AUTH0_AUDIENCE: "https://api.table121.example",
};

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
    const config = clientConfig({ ...env, VITE_API_URL: "https://old-deployment.example" }, location, false);
    assert.equal(config.development, true, hostname);
    assert.equal(config.apiUrl, location.origin, "LAN identities must stay on the same-origin proxy");
    assert.equal(clientConfig({ ...env, VITE_DEV_LAN: "false" }, location, false).development, false);
    assert.equal(clientConfig({ ...env, VITE_DEV_AUTH: "false" }, location, false).development, false);
    assert.equal(clientConfig({ ...env, DEV: false }, location, false).development, false);
    assert.equal(clientConfig(env, location, true).development, false);
  }
  for (const hostname of ["8.8.8.8", "172.15.1.2", "172.32.1.2", "192.169.1.2", "192.168.999.2", "10.1.2.3.example", "club.example", "0.0.0.0", "169.254.1.2", "[fd00::1]"]) {
    assert.equal(clientConfig(env, { hostname, origin: `http://${hostname}:5173` }, false).development, false, hostname);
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

test("API request follows caller cancellation and handles empty responses", async () => {
  const controller = new AbortController();
  controller.abort();
  const api = new ClubApi(
    "",
    async () => "token",
    async (_url, options) => {
      assert.equal(options?.signal?.aborted, true);
      return new Response(null, { status: 204 });
    },
  );
  assert.equal(
    await api.request("/api/friends/one", { method: "DELETE", signal: controller.signal }),
    null,
  );
});
