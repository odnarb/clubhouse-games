import { lstat, open, readFile, type FileHandle } from "node:fs/promises";
import { createHash } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import type { Plugin } from "vite";
import { privateLanOrigin } from "../src/mvp/config.ts";

const apkUrl = "/downloads/Table121.apk";
const downloadRoutes = new Set([apkUrl, "/downloads/Table121-Local.apk", "/downloads/Table121-Offline.apk"]);

type PublicBuild = {
  url: string;
  version: string;
  versionCode?: number;
  bytes: number;
  sha256: string;
  builtAt: string;
  localServerUrl: string | null;
  localRuntime: "bundled" | null;
};

type DigestCache = { current?: { identity: string; digest: Promise<string> } };

async function apkDigest(file: FileHandle) {
  const hash = createHash("sha256");
  const buffer = Buffer.alloc(256 * 1024);
  let offset = 0;
  for (;;) {
    const { bytesRead } = await file.read(buffer, 0, buffer.length, offset);
    if (!bytesRead) break;
    hash.update(buffer.subarray(0, bytesRead));
    offset += bytesRead;
  }
  return hash.digest("hex");
}

async function publicBuild(
  file: string,
  handle: FileHandle,
  cache: DigestCache,
): Promise<PublicBuild | null> {
  try {
    const [info, metadataText] = await Promise.all([handle.stat({ bigint: true }), readFile(`${file}.json`, "utf8")]);
    const metadata: unknown = JSON.parse(metadataText);
    if (!info.isFile() || !metadata || typeof metadata !== "object") return null;
    const data = metadata as Record<string, unknown>;
    if (
      typeof data.version !== "string" ||
      !/^[\w.+-]{1,64}$/.test(data.version) ||
      !Number.isSafeInteger(data.bytes) ||
      data.bytes !== Number(info.size) ||
      info.size <= 0n ||
      typeof data.sha256 !== "string" ||
      !/^[a-fA-F\d]{64}$/.test(data.sha256) ||
      typeof data.builtAt !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(data.builtAt) ||
      !Number.isFinite(Date.parse(data.builtAt))
    )
      return null;
    let localServerUrl: string | null = null;
    if (data.localServerUrl != null) {
      if (typeof data.localServerUrl !== "string") return null;
      localServerUrl = privateLanOrigin(data.localServerUrl) ?? null;
      if (!localServerUrl) return null;
    }
    if (data.localRuntime !== undefined && data.localRuntime !== null && data.localRuntime !== "bundled") return null;
    const identity = [info.ino, info.size, info.mtimeNs, info.ctimeNs].join("/");
    if (cache.current?.identity !== identity) {
      const entry = { identity, digest: apkDigest(handle) };
      cache.current = entry;
      entry.digest.catch(() => { if (cache.current === entry) delete cache.current; });
    }
    if (await cache.current.digest !== data.sha256.toLowerCase()) return null;
    return {
      url: apkUrl,
      version: data.version,
      bytes: Number(info.size),
      sha256: data.sha256.toLowerCase(),
      builtAt: data.builtAt,
      ...(typeof data.versionCode === "number" && Number.isSafeInteger(data.versionCode) && data.versionCode > 0
        ? { versionCode: data.versionCode } : {}),
      localServerUrl,
      localRuntime: data.localRuntime === "bundled" ? "bundled" : null,
    };
  } catch {
    return null;
  }
}

/** Exact public aliases only; no request text becomes a filesystem path. */
export function createLocalDownloadMiddleware(root: string, enabled: boolean) {
  const file = path.join(root, "artifacts", "Table121-debug.apk");
  const digest: DigestCache = {};
  return async (req: IncomingMessage, res: ServerResponse, next: () => void): Promise<void> => {
    const route = req.url?.split("?")[0] ?? "";
    if (route !== "/downloads" && !route.startsWith("/downloads/")) return next();
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (!enabled) {
      res.statusCode = 404;
      res.end();
      return;
    }
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.statusCode = 405;
      res.setHeader("Allow", "GET, HEAD");
      res.end();
      return;
    }
    const manifest = route === "/downloads/latest.json";
    if (!manifest && !downloadRoutes.has(route)) {
      res.statusCode = 404;
      res.end();
      return;
    }
    let handle: FileHandle | undefined;
    let build: PublicBuild | null = null;
    try {
      if ((await lstat(file)).isFile()) {
        handle = await open(file, "r");
        build = await publicBuild(file, handle, digest);
      }
    } catch { /* An artifact and its manifest can briefly disagree during publication. */ }
    if (!build || manifest || req.method === "HEAD") await handle?.close();
    if (manifest) {
      const body = JSON.stringify({ builds: build ? [build] : [] });
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Content-Length", Buffer.byteLength(body));
      res.end(req.method === "HEAD" ? undefined : body);
    } else if (!build || !handle) {
      res.statusCode = 404;
      const body = "This build is not available yet.";
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.setHeader("Content-Length", Buffer.byteLength(body));
      res.end(req.method === "HEAD" ? undefined : body);
    } else {
      res.setHeader("Content-Type", "application/vnd.android.package-archive");
      res.setHeader("Content-Disposition", 'attachment; filename="ClubHouse.apk"');
      res.setHeader("Content-Length", build.bytes);
      if (req.method === "HEAD") return void res.end();
      // Stream the same open file whose digest matched the published manifest.
      const stream = handle.createReadStream({ start: 0 });
      stream.on("error", () => res.destroy());
      res.on("close", () => stream.destroy());
      stream.pipe(res);
    }
  };
}

/** Downloads are attached to the development server, never a production bundle. */
export function localDownloads(root: string, enabled: boolean): Plugin {
  return {
    name: "table121-local-downloads",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use(createLocalDownloadMiddleware(root, enabled));
    },
  };
}
