import { lstat, open, readFile } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { createHash } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import type { Plugin } from "vite";
import { privateLanOrigin } from "../src/mvp/config.ts";

const files = {
  "/downloads/Table121-Local.apk": "Table121-Local-debug.apk",
  "/downloads/Table121-Offline.apk": "Table121-MVP-debug.apk",
} as const;

type PublicBuild = {
  url: string;
  version: string;
  bytes: number;
  sha256: string;
  builtAt: string;
  localServerUrl: string | null;
  localRuntime: "bundled" | null;
};

type DigestCache = Map<string, { identity: string; digest: Promise<string> }>;

async function apkDigest(file: string) {
  const hash = createHash("sha256");
  for await (const bytes of createReadStream(file)) hash.update(bytes);
  return hash.digest("hex");
}

async function publicBuild(
  root: string,
  url: string,
  filename: string,
  cache: DigestCache,
): Promise<PublicBuild | null> {
  try {
    const file = path.join(root, "artifacts", filename);
    const [info, metadataText] = await Promise.all([lstat(file, { bigint: true }), readFile(`${file}.json`, "utf8")]);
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
    let current = cache.get(filename);
    if (current?.identity !== identity) {
      current = { identity, digest: apkDigest(file) };
      cache.set(filename, current);
      current.digest.catch(() => { if (cache.get(filename) === current) cache.delete(filename); });
    }
    if (await current.digest !== data.sha256.toLowerCase()) return null;
    return {
      url,
      version: data.version,
      bytes: Number(info.size),
      sha256: data.sha256.toLowerCase(),
      builtAt: data.builtAt,
      localServerUrl,
      localRuntime: data.localRuntime === "bundled" ? "bundled" : null,
    };
  } catch {
    return null;
  }
}

/** Exact public aliases only; no request text becomes a filesystem path. */
export function createLocalDownloadMiddleware(root: string, enabled: boolean) {
  // At most two APKs. Concurrent requests share one digest per published file.
  const digests: DigestCache = new Map();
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
    if (route === "/downloads/latest.json") {
      const builds = await Promise.all(
        Object.entries(files).map(([url, filename]) => publicBuild(root, url, filename, digests)),
      );
      const body = JSON.stringify({ builds: builds.filter((build) => build !== null) });
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Content-Length", Buffer.byteLength(body));
      res.end(req.method === "HEAD" ? undefined : body);
      return;
    }
    const filename = files[route as keyof typeof files];
    if (!filename) {
      res.statusCode = 404;
      res.end();
      return;
    }
    let handle;
    try {
      const file = path.join(root, "artifacts", filename);
      if (!(await lstat(file)).isFile()) throw new Error("Missing APK");
      handle = await open(file, "r");
      const info = await handle.stat();
      if (!info.isFile() || info.size === 0) throw new Error("Missing APK");
      res.setHeader("Content-Type", "application/vnd.android.package-archive");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      res.setHeader("Content-Length", info.size);
      if (req.method === "HEAD") {
        await handle.close();
        res.end();
      } else {
        const stream = handle.createReadStream();
        stream.on("error", () => res.destroy());
        res.on("close", () => stream.destroy());
        stream.pipe(res);
      }
    } catch {
      await handle?.close().catch(() => {});
      res.statusCode = 404;
      res.removeHeader("Content-Disposition");
      const body = "This build is not available yet.";
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.setHeader("Content-Length", Buffer.byteLength(body));
      res.end(req.method === "HEAD" ? undefined : body);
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
