import express, { type ErrorRequestHandler, type Request, type Response } from "express";
import { existsSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { createAuthenticator, type Authenticate } from "./auth";
import type { Config } from "./config";
import { ApiFailure, requireThat } from "./errors";
import { GameService } from "./service";
import type { MemberDoc } from "./model";
import { pokerRouter } from "./poker-rooms";
import { localDeletionStatus, requestLocalDeletion, withdrawLocalDeletion } from "./account-deletion";
import type { Store } from "./store";

export function createApp(
  config: Config,
  store: Store,
  authenticate: Authenticate = createAuthenticator(config),
) {
  const app = express(),
    service = new GameService(store, undefined, config.adminSubjects);
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use((req, res, next) => {
    const requestId = randomUUID();
    res.locals.requestId = requestId;
    res.setHeader("X-Request-Id", requestId);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "same-origin");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    if (req.path.startsWith("/api/")) res.setHeader("Cache-Control", "no-store");
    const origin = req.headers.origin;
    const sameOrigin = origin && origin === `${req.protocol}://${req.get("host")}`;
    if (origin && !sameOrigin && !config.corsOrigins.includes(origin)) {
      res.status(403).json({
        error: { code: "ORIGIN_DENIED", message: "This app origin is not allowed.", requestId },
      });
      return;
    }
    if (origin) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.vary("Origin");
      res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
      res.setHeader("Access-Control-Max-Age", "600");
    }
    if (req.method === "OPTIONS") {
      res.sendStatus(204);
      return;
    }
    next();
  });
  app.use(express.json({ limit: "16kb", strict: true }));
  app.get("/healthz", (_req, res) =>
    res.json({
      status: "ok",
      service: "table121",
      version: "0.2.0",
      storage: store.kind,
      auth: config.devAuth ? "development" : "auth0",
    }),
  );
  // Per-instance defense, supplemented by transactional per-member mutation limits in GameService.
  const traffic = new Map<string, { count: number; until: number }>();
  app.use("/api", async (req, res, next) => {
    try {
      const identity = await authenticate(req.headers.authorization);
      const time = Date.now(),
        key = identity.subject,
        bucket = traffic.get(key);
      if (!bucket || bucket.until < time) traffic.set(key, { count: 1, until: time + 60000 });
      else {
        bucket.count++;
        if (bucket.count > 300)
          throw new ApiFailure(429, "RATE_LIMITED", "Please wait before trying again.");
      }
      if (traffic.size > 10000) for (const [k, v] of traffic) if (v.until < time) traffic.delete(k);
      res.locals.identity = identity;
      next();
    } catch (error) {
      next(error);
    }
  });
  // Recovery checks an existing credential before any route can provision a new member.
  app.get("/api/me/restore", async (_req, res, next) => {
    try {
      requireThat(config.devAuth && !config.production, 404, "NOT_FOUND", "That item is unavailable.");
      const { subject } = res.locals.identity;
      const member = await store.get<MemberDoc>("members", service.memberId(subject));
      requireThat(member && member.authSubject === subject && !member.erasedAt, 404, "PROFILE_NOT_FOUND",
        "No profile matches that recovery code on this clubhouse.");
      requireThat(member.membership.status === "active", 403, "MEMBERSHIP_INACTIVE", "This membership is not active.");
      res.sendStatus(204);
    } catch (error) { next(error); }
  });
  app.use("/api", async (_req, res, next) => {
    try {
      const account = await service.provisionAccount(res.locals.identity);
      res.locals.memberId = account.id;
      res.locals.needsHandle = account.needsHandle;
      next();
    } catch (error) {
      next(error);
    }
  });
  const actor = (res: Response) => res.locals.memberId as string;
  app.use("/api/poker", pokerRouter(store));
  const id = (req: Request) => String(req.params.id);
  const body = (req: Request) => {
    requireThat(
      req.body && typeof req.body === "object" && !Array.isArray(req.body),
      400,
      "INVALID_INPUT",
      "A JSON object is required.",
    );
    return req.body;
  };
  const wrap =
    (handler: (req: Request, res: Response) => Promise<unknown>) =>
    async (req: Request, res: Response, next: express.NextFunction) => {
      try {
        const result = await handler(req, res);
        if (!res.headersSent) res.json(result);
      } catch (error) {
        next(error);
      }
    };
  app.get(
    "/api/me",
    wrap(async (_req, res) => service.me(actor(res))),
  );
  app.get("/api/handles/availability", wrap(async (req, res) => service.handleAvailability(actor(res), req.query.handle)));
  app.get("/api/me/tournament-seats", wrap(async (_req, res) => service.tournamentSeats(actor(res))));
  app.post("/api/me/activity", wrap(async (req, res) => service.activity(actor(res), body(req))));
  // Require setup when entering new activities while allowing an older client to finish its game.
  const requireHandle: express.RequestHandler = (_req, res, next) => {
    if (res.locals.needsHandle) return next(new ApiFailure(409, "HANDLE_REQUIRED", "Choose a handle to join the clubhouse."));
    next();
  };
  app.post([
    "/api/tables", "/api/tables/quick-match", "/api/tables/:id/join", "/api/tables/:id/rematch",
    "/api/tables/:id/chat", "/api/tables/:id/invites", "/api/tournaments", "/api/tournaments/:id/register",
    "/api/tournaments/:id/invites", "/api/friend-requests",
  ], requireHandle);
  app.post(["/api/invites/:id/respond", "/api/friend-requests/:id/respond"], (req, res, next) => {
    if (req.body?.accept === true) return requireHandle(req, res, next);
    next();
  });
  if (config.devAuth && !config.production) {
    app.get("/api/me/deletion", wrap(async (_req, res) => ({ request: await localDeletionStatus(store, actor(res)) })));
    app.post("/api/me/deletion", wrap(async (req, res) => ({
      request: await requestLocalDeletion(store, actor(res), body(req).confirmHandle),
    })));
    app.delete("/api/me/deletion", wrap(async (req, res) => {
      await withdrawLocalDeletion(store, actor(res), body(req).requestId);
      return { request: null };
    }));
  }
  app.get(
    "/api/coach",
    wrap(async (_req, res) => service.coaching.usage(actor(res))),
  );
  app.post(
    "/api/tables/:id/coach",
    wrap(async (req, res) => service.coaching.advise(actor(res), id(req), body(req))),
  );
  app.get(
    "/api/coach/notebook",
    wrap(async (req, res) =>
      service.coaching.notebook(actor(res), {
        cursor: req.query.cursor,
        limit: req.query.limit,
        bookmarked: req.query.bookmarked,
      }),
    ),
  );
  app.patch(
    "/api/coach/notebook/:id",
    wrap(async (req, res) => service.coaching.updateNote(actor(res), id(req), body(req))),
  );
  app.get(
    "/api/coach/review/:id/:gameNo",
    wrap(async (req, res) =>
      service.coaching.gameReview(actor(res), id(req), req.params.gameNo, {
        cursor: req.query.cursor,
        limit: req.query.limit,
      }),
    ),
  );
  app.patch(
    "/api/me",
    wrap(async (req, res) => service.updateMe(actor(res), body(req))),
  );
  app.get(
    "/api/me/export",
    wrap(async (_req, res) => {
      res.setHeader("Content-Disposition", 'attachment; filename="table121-member-data.json"');
      return service.exportData(actor(res));
    }),
  );
  app.get(
    "/api/members",
    wrap(async (req, res) => ({
      members: await service.searchMembers(
        actor(res),
        typeof req.query.q === "string" ? req.query.q : "",
      ),
    })),
  );
  app.get(
    "/api/social",
    wrap(async (_req, res) => service.social(actor(res))),
  );
  app.get(
    "/api/members/:id/profile",
    wrap(async (req, res) => service.memberProfile(actor(res), id(req))),
  );
  app.post(
    "/api/friend-requests",
    wrap(async (req, res) => service.requestFriend(actor(res), body(req).memberId)),
  );
  app.post(
    "/api/friend-requests/:id/respond",
    wrap(async (req, res) => {
      const input = body(req);
      requireThat(typeof input.accept === "boolean", 400, "INVALID_INPUT", "Specify accept.");
      return service.respondFriend(actor(res), id(req), input.accept);
    }),
  );
  app.delete(
    "/api/friends/:id",
    wrap(async (req, res) => {
      await service.removeFriend(actor(res), id(req));
      return { ok: true };
    }),
  );
  app.post(
    "/api/blocks/:id",
    wrap(async (req, res) => service.block(actor(res), id(req), true)),
  );
  app.delete(
    "/api/blocks/:id",
    wrap(async (req, res) => service.block(actor(res), id(req), false)),
  );
  app.get(
    "/api/tables",
    wrap(async (req, res) => ({
      tables: await service.tables(actor(res), String(req.query.view ?? "public")),
    })),
  );
  app.post(
    "/api/tables",
    wrap(async (req, res) => service.createTable(actor(res), body(req))),
  );
  app.get(
    "/api/tables/:id",
    wrap(async (req, res) => service.table(actor(res), id(req), req.query.view === "watch", req.query.preview !== "1")),
  );
  app.post("/api/tables/quick-match", wrap(async (req, res) => service.quickMatch(actor(res), body(req))));
  app.post("/api/tables/:id/resolve-absence", wrap(async (req, res) => service.resolveAbsence(actor(res), id(req), body(req))));
  app.post("/api/tables/:id/ping", wrap(async (req, res) => service.ping(actor(res), id(req), body(req))));
  app.post("/api/tables/:id/clock", wrap(async (req, res) => service.setClock(actor(res), id(req), body(req))));
  app.post("/api/tables/:id/rules", wrap(async (req, res) => service.setRules(actor(res), id(req), body(req))));
  app.post("/api/tables/:id/clock/respond", wrap(async (req, res) => service.respondClock(actor(res), id(req), body(req))));
  app.post(
    "/api/tables/:id/join",
    wrap(async (req, res) => service.join(actor(res), id(req), body(req))),
  );
  app.post(
    "/api/tables/:id/leave",
    wrap(async (req, res) => service.leave(actor(res), id(req), body(req))),
  );
  app.post(
    "/api/tables/:id/rematch",
    wrap(async (req, res) => service.rematch(actor(res), id(req), body(req))),
  );
  app.post(
    "/api/tables/:id/actions",
    wrap(async (req, res) => service.action(actor(res), id(req), body(req))),
  );
  app.get(
    "/api/tables/:id/chat",
    wrap(async (req, res) => ({ messages: await service.messages(actor(res), id(req)) })),
  );
  app.post(
    "/api/tables/:id/chat",
    wrap(async (req, res) => service.sendMessage(actor(res), id(req), body(req))),
  );
  app.post(
    "/api/tables/:id/invites",
      wrap(async (req, res) => {
        const input = body(req);
        return service.invite(actor(res), id(req), input.memberId, input.requestId);
      }),
  );
  app.post(
    "/api/invites/:id/respond",
    wrap(async (req, res) => {
      const input = body(req);
      requireThat(typeof input.accept === "boolean", 400, "INVALID_INPUT", "Specify accept.");
      const table = await service.respondInvite(actor(res), id(req), input.accept, input.offerId);
      if (table === null) return res.status(204).end();
      return table;
    }),
  );
  app.get(
    "/api/history",
    wrap(async (req, res) => service.history(actor(res), req.query.cursor)),
  );
  app.get(
    "/api/history/:id",
    wrap(async (req, res) => service.matchDetail(actor(res), id(req))),
  );
  app.get("/api/history/:id/discards/:hand", wrap(async (req, res) =>
    service.coaching.discardReview(actor(res), id(req), req.params.hand)));
  app.get("/api/me/daily-discard", wrap(async (_req, res) => service.coaching.dailyStatus(actor(res))));
  app.post("/api/me/daily-discard", wrap(async (req, res) => service.coaching.submitDaily(actor(res), body(req))));
  app.post(
    "/api/reports",
    wrap(async (req, res) => service.report(actor(res), body(req))),
  );
  app.get(
    "/api/tournaments",
    wrap(async (_req, res) => ({ tournaments: await service.tournaments.list(actor(res)) })),
  );
  app.post(
    "/api/tournaments",
    wrap(async (req, res) => service.tournaments.create(actor(res), body(req))),
  );
  app.get(
    "/api/tournaments/:id",
    wrap(async (req, res) => service.tournaments.get(actor(res), id(req))),
  );
  app.post(
    "/api/tournaments/:id/register",
    wrap(async (req, res) => service.tournaments.setRegistration(actor(res), id(req), true)),
  );
  app.post(
    "/api/tournaments/:id/withdraw",
    wrap(async (req, res) => service.tournaments.setRegistration(actor(res), id(req), false)),
  );
  app.post(
    "/api/tournaments/:id/cancel",
    wrap(async (req, res) => service.tournaments.cancel(actor(res), id(req))),
  );
  app.post(
    "/api/tournaments/:id/rules",
    wrap(async (req, res) => service.tournaments.setRules(actor(res), id(req), body(req))),
  );
  app.post(
    "/api/tournaments/:id/schedule",
    wrap(async (req, res) => service.tournaments.setSchedule(actor(res), id(req), body(req))),
  );
  app.post(
    "/api/tournaments/:id/start",
    wrap(async (req, res) => service.tournaments.start(actor(res), id(req))),
  );
  app.post(
    "/api/tournaments/:id/invites",
    wrap(async (req, res) => service.tournaments.invite(actor(res), id(req), body(req).memberId)),
  );
  app.use("/api", (_req, res) =>
    res.status(404).json({
      error: {
        code: "NOT_FOUND",
        message: "API route not found.",
        requestId: res.locals.requestId,
      },
    }),
  );
  const dist = path.resolve("dist");
  if (existsSync(path.join(dist, "index.html"))) {
    app.use(
      express.static(dist, {
        index: false,
        maxAge: "1h",
        setHeaders(res, file) {
          if (file.endsWith("index.html")) res.setHeader("Cache-Control", "no-cache");
        },
      }),
    );
    app.get("/{*path}", (_req, res) => {
      res.setHeader("Cache-Control", "no-cache");
      res.sendFile(path.join(dist, "index.html"));
    });
  }
  const onError: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) return next(error);
    const known = error instanceof ApiFailure;
    const status = known
      ? error.status
      : error?.type === "entity.too.large"
        ? 413
        : error instanceof SyntaxError
          ? 400
          : 500;
    if (status === 429) res.setHeader("Retry-After", "60");
    if (status >= 500)
      console.error(
        JSON.stringify({
          severity: "ERROR",
          requestId: res.locals.requestId,
          message: "API request failed",
          errorName: error?.name ?? "Error",
        }),
      );
    res.status(status).json({
      error: {
        code: known
          ? error.code
          : status === 413
            ? "REQUEST_TOO_LARGE"
            : status === 400
              ? "INVALID_JSON"
              : "SERVER_ERROR",
        message: known
          ? error.message
          : status === 413
            ? "Request is too large."
            : status === 400
              ? "Invalid JSON request."
              : "Something went wrong. Please try again.",
        requestId: res.locals.requestId,
      },
    });
  };
  app.use(onError);
  return app;
}
