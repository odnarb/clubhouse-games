import assert from "node:assert/strict";
import test from "node:test";
import { request as httpRequest } from "node:http";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { createApp } from "../../server/app";
import { createAuthenticator } from "../../server/auth";
import { readConfig } from "../../server/config";
import { MemoryStore } from "../../server/store";
import { ClubApi, ApiFailure as ClientFailure } from "../../src/mvp/api";
import { GameService } from "../../server/service";
import type { MemberDoc, RecordDoc, TableDoc } from "../../server/model";
import { retainedHand } from "../../server/retained-hand";
import { scoreHand } from "../../src/game/scoring";

test("profile recovery reuses the member and a mistyped code creates no profile", async (t) => {
  const store = new MemoryStore(), service = new GameService(store);
  const app = createApp(readConfig({ DEV_AUTH_ENABLED: "true", STORAGE_DRIVER: "memory" }), store).listen(0, "127.0.0.1");
  await new Promise<void>(resolve => app.on("listening", resolve));
  t.after(() => new Promise<void>(resolve => app.close(() => resolve())));
  const base = `http://127.0.0.1:${(app.address() as any).port}/api/me/restore`;
  const restore = (code: string) => fetch(base, { headers: { Authorization: `Bearer dev:${code}` } });
  assert.equal((await fetch(base)).status, 401);
  const id = await service.provision({ subject: "dev:legacy_recovery" });
  await service.updateMe(id, { handle: "riverpeg", fullName: "Robin Green" });
  const input = { name: "", target: 61 as const, visibility: "friends" as const, spectators: false, requestId: "default-name-1" };
  const table = await service.createTable(id, input);
  assert.equal(table.name, "Robin's table");
  assert.equal((await restore("legacy_recovery")).status, 204);
  for (const code of ["riverpeg", "typo"]) {
    assert.equal((await restore(code)).status, 404);
    assert.equal(await store.get("members", service.memberId("dev:" + code)), null);
  }
  await service.updateMe(id, { fullName: "" });
  assert.equal((await service.createTable(id, input)).id, table.id);
  assert.equal((await service.table(id, table.id)).name, "Robin's table");
  assert.equal((await service.createTable(id, { ...input, requestId: "default-name-2" })).name, "riverpeg's table");
});

test("match history returns only the owner's cards, and legacy final hands never follow a rematch", async (t) => {
  const store = new MemoryStore(), service = new GameService(store);
  const a = await service.provision({ subject: "dev:history_a" });
  const b = await service.provision({ subject: "dev:history_b" });
  const table = await service.createTable(a, { name: "Archive test", target: 61, visibility: "public", spectators: true });
  const joined = await service.join(b, table.id, { requestId: "archive-join" });
  const seatA = (await service.table(a, table.id)).game!.ownHand;
  const discard = await service.action(b, table.id, {
    requestId: "archive-discard", revision: joined.revision,
    action: { type: "discard", cardIds: joined.game!.ownHand.slice(0, 2).map(c => c.id) },
  });
  const finished = await service.leave(a, table.id, { requestId: "archive-leave", revision: discard.revision });
  const app = createApp(readConfig({ DEV_AUTH_ENABLED: "true", STORAGE_DRIVER: "memory" }), store).listen(0, "127.0.0.1");
  await new Promise<void>(resolve => app.on("listening", resolve));
  t.after(() => new Promise<void>(resolve => app.close(() => resolve())));
  const url = `http://127.0.0.1:${(app.address() as any).port}/api/history`;
  const own = { headers: { Authorization: "Bearer dev:history_a" } };
  const otherPlayer = { headers: { Authorization: "Bearer dev:history_b" } };
  const summary = (await (await fetch(url, own)).json()).history[0];
  assert.deepEqual(summary.previewCards, seatA.slice(0, 3));
  assert.equal(summary.scorecard[0].cards, undefined);
  const detailUrl = `${url}/${summary.id}`;
  assert.equal((await fetch(detailUrl)).status, 401);
  assert.equal((await fetch(detailUrl, otherPlayer)).status, 404);
  const response = await fetch(detailUrl, own);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const result = await response.json();
  assert.deepEqual(result.scorecard[0].cards, { starter: null, plays: [], shown: [], dealt: seatA, discarded: [] });
  assert.equal(result.scorecard[0].pockets, undefined);
  // Simulate an older score-only record from the same completed table.
  await store.transact(async tx => {
    const record = (await tx.get<RecordDoc>("matchRecords", summary.id))!;
    const { scorecard, ...oldRecord } = record;
    tx.set("matchRecords", record.id, oldRecord);
  });
  const old = await (await fetch(detailUrl, own)).json();
  assert.deepEqual(old.retainedHand, {
    number: 1, dealer: result.scorecard[0].dealer, own: seatA, starter: null, shown: [],
  });
  assert.equal(old.scorecard, undefined);
  // A final snapshot can already contain all three prepared counts. Only reached steps are public.
  const record = (await store.get<RecordDoc>("matchRecords", summary.id))!;
  const saved = (await store.get<TableDoc>("tables", table.id))!;
  const hand = saved.game!, starter = hand.deck[0], revealed = hand.hands.opp;
  const crib = hand.deck.slice(1, 5);
  hand.starter = starter;
  hand.show = { index: 0, steps: [
    { owner: "opp", isCrib: false, cards: revealed, score: scoreHand(revealed, starter) },
    { owner: "you", isCrib: true, cards: crib, score: scoreHand(crib, starter, true) },
  ] };
  assert.deepEqual(retainedHand(record, saved)?.shown, [{ owner: "opp", isCrib: false, cards: revealed }]);
  const offer = await service.rematch(a, table.id, { requestId: "archive-rematch-a", revision: finished.revision });
  await service.rematch(b, table.id, { requestId: "archive-rematch-b", revision: offer.revision });
  assert.equal((await (await fetch(detailUrl, own)).json()).retainedHand, undefined);
});

test("coach HTTP routes enforce auth and paid tiers without accepting client-supplied tier or hand", async (t) => {
  const store = new MemoryStore();
  const service = new GameService(store);
  const a = await service.provision({ subject: "dev:coach_http_a" });
  const b = await service.provision({ subject: "dev:coach_http_b" });
  const created = await service.createTable(a, {
    name: "Coaching test",
    target: 61,
    visibility: "public",
    spectators: true,
  });
  await service.join(b, created.id, { requestId: "coach-join-http" });
  const table = await service.table(a, created.id);
  const server = createApp(
    readConfig({ DEV_AUTH_ENABLED: "true", STORAGE_DRIVER: "memory" }),
    store,
  ).listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.on("listening", resolve));
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const base = `http://127.0.0.1:${(server.address() as any).port}`;
  const headers = { Authorization: "Bearer dev:coach_http_a", "Content-Type": "application/json" };
  assert.equal((await fetch(`${base}/api/coach`)).status, 401);
  assert.equal((await (await fetch(`${base}/api/coach`, { headers })).json()).limit, 0);
  const url = `${base}/api/tables/${table.id}/coach`;
  const denied = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify({
      requestId: "coach-http-request",
      revision: table.revision,
      tier: "pro",
      ownHand: [],
    }),
  });
  assert.equal(denied.status, 403);
  assert.equal((await denied.json()).error.code, "COACH_MEMBERSHIP_REQUIRED");
  await store.transact(async (tx) => {
    const member = (await tx.get<MemberDoc>("members", a))!;
    tx.set("members", a, { ...member, membership: { ...member.membership, tier: "plus" } });
  });
  const response = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify({
      requestId: "coach-http-request",
      revision: table.revision,
      tier: "pro",
      ownHand: [],
    }),
  });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.usage.limit, 20);
  assert.equal(payload.usage.used, 1);
  assert.equal(payload.advice.action, "discard");
  assert(
    payload.advice.cardIds.every((id: string) =>
      table.game!.ownHand.some((card) => card.id === id),
    ),
  );
});

test("notebook HTTP routes authorize Pro members and preserve private notes and review boundaries", async (t) => {
  const store = new MemoryStore(),
    service = new GameService(store);
  const a = await service.provision({ subject: "dev:notebook_http_a" });
  const b = await service.provision({ subject: "dev:notebook_http_b" });
  const server = createApp(
    readConfig({ DEV_AUTH_ENABLED: "true", STORAGE_DRIVER: "memory" }),
    store,
  ).listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.on("listening", resolve));
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const base = `http://127.0.0.1:${(server.address() as any).port}`;
  const headers = {
    Authorization: "Bearer dev:notebook_http_a",
    "Content-Type": "application/json",
  };
  const otherHeaders = { ...headers, Authorization: "Bearer dev:notebook_http_b" };
  const url = `${base}/api/coach/notebook`;
  assert.equal((await fetch(url)).status, 401);
  assert.equal((await fetch(url, { headers })).status, 403);
  for (const actor of [a, b])
    await store.transact(async (tx) => {
      const member = (await tx.get<MemberDoc>("members", actor))!;
      tx.set("members", actor, { ...member, membership: { ...member.membership, tier: "pro" } });
    });
  const created = await service.createTable(a, {
    name: "Notebook HTTP",
    target: 61,
    visibility: "public",
    spectators: true,
  });
  await service.join(b, created.id, { requestId: "notebook-http-join" });
  const table = await service.table(a, created.id);
  await service.coaching.advise(a, table.id, {
    requestId: "notebook-http-analysis",
    revision: table.revision,
  });
  const listed = await fetch(url, { headers });
  assert.equal(listed.status, 200);
  assert.equal(listed.headers.get("cache-control"), "no-store");
  const entry = (await listed.json()).entries[0];
  const ownEntryUrl = `${url}/${entry.id}`;
  const patch = {
    method: "PATCH",
    headers,
    body: JSON.stringify({ note: "My private note", bookmarked: true, actorId: b, ownHand: [] }),
  };
  assert.equal((await fetch(ownEntryUrl, { ...patch, headers: otherHeaders })).status, 404);
  assert.equal((await fetch(ownEntryUrl, patch)).status, 200);
  const saved = (await (await fetch(`${url}?bookmarked=true`, { headers })).json()).entries;
  assert.equal(saved.length, 1);
  assert.equal(saved[0].note, "My private note");
  assert.equal(saved[0].ownHand.length, 6);
  assert.deepEqual((await (await fetch(url, { headers: otherHeaders })).json()).entries, []);
  assert.equal((await fetch(`${url}?limit=100000`, { headers })).status, 400);
  assert.equal((await fetch(`${url}?cursor=invalid`, { headers })).status, 400);
  const reviewUrl = `${base}/api/coach/review/${table.id}/${table.gameNo}`;
  assert.equal((await fetch(reviewUrl, { headers })).status, 404);
  await service.leave(b, table.id, { requestId: "notebook-http-finish", revision: table.revision });
  const review = await fetch(reviewUrl, { headers });
  assert.equal(review.status, 200);
  const result = await review.json();
  assert.equal(result.coverage, "coached-decisions-only");
  assert.equal(result.summary.recordedChoices, 0, "forfeit never invents a played action");
  assert.equal((await service.coaching.usage(a)).used, 1);
});

test("production configuration forbids development identities, memory storage and emulators", () => {
  const base = { AUTH0_DOMAIN: "example.auth0.com", AUTH0_AUDIENCE: "https://api.table121.test" };
  assert.throws(() =>
    readConfig({
      ...base,
      NODE_ENV: "production",
      DEV_AUTH_ENABLED: "true",
      STORAGE_DRIVER: "memory",
    }),
  );
  assert.throws(() => readConfig({ ...base, K_SERVICE: "api", STORAGE_DRIVER: "memory" }));
  assert.throws(() =>
    readConfig({ ...base, NODE_ENV: "production", FIRESTORE_EMULATOR_HOST: "127.0.0.1:8085" }),
  );
  assert.throws(() => readConfig({ DEV_AUTH_ENABLED: "true", STORAGE_DRIVER: "firestore" }));
  assert.throws(() => readConfig({ ...base, CORS_ORIGINS: "*" }));
  for (const issuer of [
    "https://example.auth0.com/?tenant=1",
    "https://example.auth0.com/#test",
    "https://user@example.auth0.com/",
  ])
    assert.throws(() => readConfig({ ...base, AUTH0_ISSUER: issuer }), /HTTPS tenant origin/);
  assert.equal(
    readConfig({ ...base, NODE_ENV: "production", STORAGE_DRIVER: "firestore" }).storageDriver,
    "firestore",
  );
});

test("LAN frontend opt-in keeps development API storage and authentication behind loopback", () => {
  const env = {
    NODE_ENV: "development",
    DEV_AUTH_ENABLED: "true",
    STORAGE_DRIVER: "firestore",
    FIRESTORE_EMULATOR_HOST: "127.0.0.1:8085",
    VITE_DEV_AUTH: "true",
    VITE_DEV_LAN: "true",
  };
  const config = readConfig(env);
  assert.equal(config.host, "127.0.0.1");
  assert.equal(config.devAuth, true);
  assert.throws(() => readConfig({ ...env, NODE_ENV: "production" }));
  assert.throws(() => readConfig({ ...env, K_SERVICE: "api" }));
});

test("Auth0 JWT verification rejects wrong signature, issuer, audience, expiry and development tokens", async () => {
  const pair = await generateKeyPair("RS256"),
    jwk = await exportJWK(pair.publicKey);
  jwk.kid = "test";
  const config = readConfig({
    AUTH0_DOMAIN: "example.auth0.com",
    AUTH0_AUDIENCE: "https://api.table121.test",
  });
  const auth = createAuthenticator(config, createLocalJWKSet({ keys: [jwk] }));
  const sign = (
    options: { issuer?: string; audience?: string; expires?: string; subject?: string } = {},
  ) =>
    new SignJWT({ name: "Alice" })
      .setProtectedHeader({ alg: "RS256", kid: "test" })
      .setSubject(options.subject ?? "auth0|alice")
      .setIssuedAt()
      .setIssuer(options.issuer ?? config.auth0Issuer)
      .setAudience(options.audience ?? config.auth0Audience)
      .setExpirationTime(options.expires ?? "5m")
      .sign(pair.privateKey);
  assert.equal((await auth(`Bearer ${await sign()}`)).subject, "auth0|alice");
  for (const options of [
    { issuer: "https://attacker.test/" },
    { audience: "another-api" },
    { expires: "-5m" },
    { subject: "   " },
  ])
    await assert.rejects(
      auth(`Bearer ${await sign(options)}`),
      (e: any) => e.code === "INVALID_TOKEN",
    );
  await assert.rejects(auth("Bearer dev:alice"), (e: any) => e.code === "INVALID_TOKEN");
  await assert.rejects(auth(undefined), (e: any) => e.code === "AUTH_REQUIRED");
  const token = await sign();
  await assert.rejects(
    auth(`Bearer ${token.slice(0, -8)}tampered`),
    (e: any) => e.code === "INVALID_TOKEN",
  );
});

test("creation retries recover a lost successful HTTP response without duplicating tables or tournaments", async (t) => {
  const store = new MemoryStore();
  const server = createApp(
    readConfig({ DEV_AUTH_ENABLED: "true", STORAGE_DRIVER: "memory" }),
    store,
  ).listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.on("listening", resolve));
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const base = `http://127.0.0.1:${(server.address() as any).port}`;
  const account = new ClubApi(base, async () => "dev:retry-player");
  await account.request("/api/me", { method: "PATCH", body: { handle: "retry_player" } });
  for (const [collection, body] of [
    [
      "tables",
      {
        requestId: "lost-table-response",
        name: "One table",
        target: 61,
        visibility: "private",
        spectators: true,
      },
    ],
    [
      "tournaments",
      {
        requestId: "lost-tourney-response",
        name: "One tournament",
        target: 61,
        visibility: "private",
        spectators: true,
        size: 4,
      },
    ],
  ] as const) {
    let loseResponse = true;
    const api = new ClubApi(
      base,
      async () => "dev:retry-player",
      async (url, init) => {
        const response = await fetch(url, init);
        if (loseResponse) {
          loseResponse = false;
          assert.equal(response.status, 200, "the server committed the first creation");
          await response.arrayBuffer();
          throw new TypeError("Simulated response loss after the server committed");
        }
        return response;
      },
    );
    await assert.rejects(
      api.request(`/api/${collection}`, { method: "POST", body }),
      (error: unknown) => error instanceof ClientFailure && error.code === "connection_failed",
    );
    assert.equal((await store.list(collection)).length, 1);
    const recovered = await api.request<{ id: string }>(`/api/${collection}`, {
      method: "POST",
      body,
    });
    const repeated = await api.request<{ id: string }>(`/api/${collection}`, {
      method: "POST",
      body,
    });
    assert.equal(recovered.id, repeated.id);
    assert.equal((await store.list(collection)).length, 1);
    await assert.rejects(
      api.request(`/api/${collection}`, {
        method: "POST",
        body: { ...body, name: "Changed options" },
      }),
      (error: unknown) =>
        error instanceof ClientFailure &&
        error.status === 409 &&
        error.code === "IDEMPOTENCY_CONFLICT",
    );
  }
  for (const bucket of await store.list<{ count: number }>("rateLimits"))
    assert.equal(bucket.count, 1);
});

test("HTTP API authenticates every API route, validates JSON, rejects disallowed origins and supports two users", async (t) => {
  const config = readConfig({
    DEV_AUTH_ENABLED: "true",
    STORAGE_DRIVER: "memory",
    CORS_ORIGINS: "http://localhost:5173",
  });
  const server = createApp(config, new MemoryStore()).listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.on("listening", resolve));
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const base = `http://127.0.0.1:${(server.address() as any).port}`;
  const request = async (path: string, token = "dev:alice", method = "GET", body?: unknown) =>
    fetch(`${base}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  assert.equal((await fetch(`${base}/api/me`)).status, 401);
  assert.equal((await fetch(`${base}/api/me/deletion`)).status, 401);
  assert.equal((await fetch(`${base}/api/handles/availability?handle=green_table`)).status, 401);
  assert.deepEqual(await (await request("/api/handles/availability?handle=Green_Table")).json(), { available: true });
  assert.equal((await (await request("/api/handles/availability?handle=x")).json()).error.code, "INVALID_HANDLE");
  assert.equal((await (await request("/api/tables/quick-match", "dev:alice", "POST", {})).json()).error.code, "HANDLE_REQUIRED");
  const initial = await (await request("/api/me", "dev:alice")).json();
  assert.equal(initial.needsHandle, true);
  assert.equal(initial.fullName, "");
  assert.equal(initial.member.handle, "");
  assert.equal(initial.member.displayName, "Club member");
  for (const player of ["alice", "bob", "guest", "privacy"])
    assert.equal((await request("/api/me", `dev:${player}`, "PATCH", { handle: player + "_peg" })).status, 200);
  assert.deepEqual(await (await request("/api/handles/availability?handle=ALICE_peg", "dev:bob")).json(), { available: false });
  const owner = await (await request("/api/me", "dev:privacy")).json();
  const { request: deletion } = await (await request("/api/me/deletion", "dev:privacy", "POST", {
    confirmHandle: owner.member.handle, memberId: "some-other-member",
  })).json();
  assert.equal(deletion.id, owner.member.id);
  assert.equal((await (await request("/api/me/deletion", "dev:other")).json()).request, null);
  await request("/api/me/deletion", "dev:other", "DELETE", { requestId: deletion.requestId });
  assert.equal((await (await request("/api/me/deletion", "dev:privacy")).json()).request.requestId, deletion.requestId);
  const withdrawn = await request("/api/me/deletion", "dev:privacy", "DELETE", { requestId: deletion.requestId });
  assert.deepEqual(await withdrawn.json(), { request: null });
  assert.equal((await fetch(`${base}/healthz`)).status, 200);
  const proxied = await new Promise<{
    status: number | undefined;
    origin: string | string[] | undefined;
  }>((resolve, reject) => {
    const request = httpRequest(
      `${base}/api/me`,
      {
        headers: {
          host: "192.168.1.42:5173",
          origin: "http://192.168.1.42:5173",
          authorization: "Bearer dev:lan-player",
        },
      },
      (response) => {
        response.resume();
        response.once("end", () =>
          resolve({
            status: response.statusCode,
            origin: response.headers["access-control-allow-origin"],
          }),
        );
      },
    );
    request.once("error", reject);
    request.end();
  });
  assert.equal(proxied.status, 200, "The LAN web proxy preserves the same-origin Host header");
  assert.equal(proxied.origin, "http://192.168.1.42:5173");
  assert.equal(
    (
      await fetch(`${base}/api/me`, {
        headers: { Origin: "https://evil.test", Authorization: "Bearer dev:alice" },
      })
    ).status,
    403,
  );
  const a = await (await request("/api/me")).json(),
    b = await (await request("/api/me", "dev:bob")).json();
  assert.notEqual(a.member.id, b.member.id);
  assert.equal((await fetch(`${base}/api/members/${b.member.id}/profile`)).status, 401);
  const publicProfile = await (await request(`/api/members/${b.member.id}/profile`)).json();
  assert.equal(publicProfile.member.id, b.member.id);
  assert.equal(publicProfile.skill.status, "unrated");
  assert.equal(publicProfile.skill.value, null);
  assert(!Object.hasOwn(publicProfile, "settings"));
  assert.equal((await fetch(`${base}/api/me/export`)).status, 401);
  const exported = await (await request(`/api/me/export?memberId=${b.member.id}`)).json();
  assert.equal(exported.account.id, a.member.id);
  assert.equal(
    (
      await request("/api/operator/membership", "dev:alice", "POST", {
        memberId: b.member.id,
        status: "suspended",
        role: "admin",
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await request("/api/me", "dev:alice", "PATCH", {
        membership: { role: "admin", status: "active" },
      })
    ).status,
    200,
  );
  assert.equal((await (await request("/api/me")).json()).membership.role, "member");
  const created = await request("/api/tables", "dev:alice", "POST", {
    name: "HTTP table",
    target: 61,
    visibility: "public",
    spectators: true,
  });
  assert.equal(created.status, 200);
  const table = await created.json();
  assert.equal(
    (
      await request(`/api/tables/${table.id}/join`, "dev:bob", "POST", {
        requestId: "join-request-123",
        revision: table.revision,
      })
    ).status,
    200,
  );
  const secret = await (await request(`/api/tables/${table.id}`, "dev:alice")).json();
  assert.equal(secret.game.ownHand.length, 6);
  assert(!("deck" in secret.game));
  const invitation = await (
    await request(`/api/tables/${table.id}/invites`, "dev:alice", "POST", {
      memberId: (await (await request("/api/me", "dev:guest")).json()).member.id,
    })
  ).json();
  const guestApi = new ClubApi(base, async () => "dev:guest");
  assert.equal(
    await guestApi.request(`/api/invites/${invitation.id}/respond`, {
      method: "POST",
      body: { accept: false },
    }),
    null,
  );
  assert.equal(
    (
      await fetch(`${base}/api/me`, {
        method: "PATCH",
        headers: { Authorization: "Bearer dev:alice", "Content-Type": "application/json" },
        body: "{broken",
      })
    ).status,
    400,
  );
  assert.equal(
    (await request("/api/me", "dev:alice", "PATCH", { bio: "x".repeat(20000) })).status,
    413,
  );
  assert.equal((await request("/api/reports", "dev:alice", "GET")).status, 404);
  const event = await (
    await request("/api/tournaments", "dev:alice", "POST", {
      name: "HTTP invitation cup",
      target: 61,
      size: 4,
      visibility: "private",
      spectators: true,
    })
  ).json();
  assert.equal(
    (
      await request(`/api/tournaments/${event.id}/invites`, "dev:alice", "POST", {
        memberId: b.member.id,
      })
    ).status,
    200,
  );
  const social = await (await request("/api/social", "dev:bob")).json();
  assert.deepEqual(
    social.tournamentInvites.map((value: { id: string }) => value.id),
    [event.id],
  );
  assert.equal(
    (await request(`/api/tournaments/${event.id}/cancel`, "dev:bob", "POST", {})).status,
    403,
  );
  const cancelled = await request(`/api/tournaments/${event.id}/cancel`, "dev:alice", "POST", {});
  assert.equal(cancelled.status, 200);
  assert.equal((await cancelled.json()).status, "cancelled");
  assert.equal(
    (await request(`/api/tournaments/${event.id}/start`, "dev:alice", "POST", {})).status,
    409,
  );
  assert.deepEqual((await (await request("/api/social", "dev:bob")).json()).tournamentInvites, []);
  assert.equal((await request("/api/unknown")).status, 404);
});
