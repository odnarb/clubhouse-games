import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer, request, type IncomingHttpHeaders } from "node:http";
import { mkdtemp, mkdir, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isFileLoadingAllowed, normalizePath, resolveConfig } from "vite";
import { createLocalDownloadMiddleware, localDownloads } from "../build-tools/downloads.ts";

const apk = Buffer.from("local APK fixture\u0000\u00ff");
const metadata = {
  version: "0.2.4-local",
  bytes: apk.length,
  sha256: createHash("sha256").update(apk).digest("hex"),
  builtAt: "2026-11-21T22:00:00.000Z",
  localServerUrl: "http://192.168.1.243:5173",
};
const filename = "Table121-debug.apk";
const apkUrl = "/downloads/Table121.apk";
const routes = [apkUrl, "/downloads/Table121-Local.apk", "/downloads/Table121-Offline.apk"];

async function fixture(t: TestContext, enabled = true) {
  const temporaryRoot = await mkdtemp(path.join(tmpdir(), "table121-downloads-"));
  const artifactDirectory = path.join(temporaryRoot, "artifacts");
  await mkdir(artifactDirectory);
  const middleware = createLocalDownloadMiddleware(temporaryRoot, enabled);
  const server = createServer((req, res) => {
    void middleware(req, res, () => {
      res.statusCode = 418;
      res.end("Next middleware");
    }).catch((error) => {
      res.statusCode = 500;
      res.end(String(error));
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  t.after(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    // Delete only this test's unique, verified temp-directory child.
    assert.equal(path.dirname(path.resolve(temporaryRoot)), path.resolve(tmpdir()));
    assert.ok(path.basename(temporaryRoot).startsWith("table121-downloads-"));
    await rm(temporaryRoot, { recursive: true, force: true });
  });
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  async function call(route: string, method = "GET") {
    return await new Promise<{ status: number; headers: IncomingHttpHeaders; body: Buffer }>(
      (resolve, reject) => {
        const req = request(
          { hostname: "127.0.0.1", port: address.port, path: route, method, agent: false },
          (res) => {
            const chunks: Buffer[] = [];
            res.on("data", (chunk: Buffer) => chunks.push(chunk));
            res.on("error", reject);
            res.on("end", () =>
              resolve({
                status: res.statusCode!,
                headers: res.headers,
                body: Buffer.concat(chunks),
              }),
            );
          },
        );
        req.on("error", reject);
        req.end();
      },
    );
  }
  async function publish(filename: string, details: unknown = metadata, contents = apk) {
    await writeFile(path.join(artifactDirectory, filename), contents);
    await writeFile(path.join(artifactDirectory, `${filename}.json`), JSON.stringify(details));
  }
  return { root: temporaryRoot, artifactDirectory, call, publish };
}

test("current and legacy URLs download the same APK with the public filename", async (t) => {
  const { publish, call } = await fixture(t);
  await publish(filename);
  for (const url of routes) {
    for (const method of ["GET", "HEAD"]) {
      const response = await call(`${url}?download=1`, method);
      assert.equal(response.status, 200);
      assert.equal(response.headers["content-type"], "application/vnd.android.package-archive");
      assert.equal(response.headers["content-disposition"], 'attachment; filename="ClubHouse.apk"');
      assert.equal(response.headers["content-length"], String(apk.length));
      assert.equal(response.headers["cache-control"], "no-store");
      assert.equal(response.headers["x-content-type-options"], "nosniff");
      assert.deepEqual(response.body, method === "HEAD" ? Buffer.alloc(0) : apk);
    }
  }
});

test("manifest exposes only published public metadata and supports HEAD", async (t) => {
  const { root, publish, call } = await fixture(t);
  await publish(filename, {
    ...metadata,
    versionCode: 6,
    filename: path.join(root, "secret"),
    credentials: "not-public",
  });
  await publish("Table121-MVP-debug.apk", { ...metadata, version: "outdated", localServerUrl: null });
  const response = await call("/downloads/latest.json");
  assert.equal(response.status, 200);
  assert.equal(response.headers["content-type"], "application/json; charset=utf-8");
  assert.equal(response.headers["content-length"], String(response.body.length));
  const decoded = JSON.parse(response.body.toString());
  assert.equal(decoded.builds.length, 1);
  assert.deepEqual(
    Object.keys(decoded.builds[0]).sort(),
    ["builtAt", "bytes", "localRuntime", "localServerUrl", "sha256", "url", "version", "versionCode"].sort(),
  );
  assert.equal(decoded.builds[0].versionCode, 6);
  assert.equal(decoded.builds[0].url, apkUrl);
  assert.equal(decoded.builds[0].localServerUrl, metadata.localServerUrl);
  assert.ok(!response.body.includes(Buffer.from(root)));
  assert.ok(!response.body.includes(Buffer.from("not-public")));
  const head = await call("/downloads/latest.json", "HEAD");
  assert.equal(head.status, 200);
  assert.equal(head.headers["content-length"], response.headers["content-length"]);
  assert.equal(head.body.length, 0);
});

test("missing and empty builds return 404, while the manifest omits them", async (t) => {
  const { publish, call } = await fixture(t);
  await publish("Table121-MVP-debug.apk");
  await publish("Table121-Local-debug.apk");
  for (const route of routes) assert.equal((await call(route)).status, 404);
  for (const method of ["GET", "HEAD"]) {
    const response = await call(apkUrl, method);
    assert.equal(response.status, 404);
    assert.equal(response.headers["content-disposition"], undefined);
    if (method === "HEAD") assert.equal(response.body.length, 0);
    else assert.match(response.body.toString(), /not available/);
  }
  await publish(filename, { ...metadata, bytes: 0 }, Buffer.alloc(0));
  assert.equal((await call(apkUrl)).status, 404);
  assert.deepEqual(JSON.parse((await call("/downloads/latest.json")).body.toString()), {
    builds: [],
  });
});

test("an interrupted publication cannot advertise the old digest for a replacement APK of the same length", async (t) => {
  const { artifactDirectory, publish, call } = await fixture(t);
  const file = path.join(artifactDirectory, filename);
  const manifest = async () => JSON.parse((await call("/downloads/latest.json")).body.toString()).builds;
  await publish(filename);
  assert.equal((await manifest())[0].sha256, metadata.sha256);
  const replacement = Buffer.alloc(apk.length, 42);
  await writeFile(`${file}.next`, replacement);
  await rename(`${file}.next`, file);
  assert.deepEqual(await manifest(), []);
  for (const route of routes) assert.equal((await call(route)).status, 404);
  const sha256 = createHash("sha256").update(replacement).digest("hex");
  await writeFile(`${file}.json`, JSON.stringify({ ...metadata, sha256 }));
  assert.equal((await manifest())[0].sha256, sha256);
  for (const route of routes) assert.deepEqual((await call(route)).body, replacement);
});

test("disabled local downloads always return 404 without falling through", async (t) => {
  const { publish, call } = await fixture(t, false);
  await publish(filename);
  for (const route of [
    ...routes,
    "/downloads/latest.json",
    "/downloads",
    "/downloads/private",
  ]) {
    for (const method of ["GET", "HEAD", "POST"])
      assert.equal((await call(route, method)).status, 404);
  }
});

test("unknown, nested and traversal routes never expose files or fall through", async (t) => {
  const { root, artifactDirectory, publish, call } = await fixture(t);
  await publish(filename);
  await writeFile(path.join(root, "secret.txt"), "private outside artifacts");
  await writeFile(path.join(artifactDirectory, "secret.txt"), "private inside artifacts");
  for (const route of [
    "/downloads",
    "/downloads/",
    "/downloads/secret.txt",
    "/downloads/Table121-Local-debug.apk",
    "/downloads/Table121-Local.apk.json",
    "/downloads/Table121-Local.apk/extra",
    "/downloads/../secret.txt",
    "/downloads/%2e%2e/secret.txt",
    "/downloads/%2e%2e%2fsecret.txt",
    "/downloads/..%5csecret.txt",
    "/downloads/%00Table121-Local.apk",
    "/downloads/Latest.json",
  ]) {
    const response = await call(route);
    assert.equal(response.status, 404, route);
    assert.equal(response.body.length, 0, route);
  }
  assert.equal(
    (await call("/api/me")).status,
    418,
    "unrelated paths continue to the next middleware",
  );
});

test("unsupported download methods return 405 and advertise GET and HEAD", async (t) => {
  const { call } = await fixture(t);
  for (const route of [...routes, "/downloads/latest.json"]) {
    for (const method of ["POST", "PUT", "DELETE", "OPTIONS"]) {
      const response = await call(route, method);
      assert.equal(response.status, 405);
      assert.equal(response.headers.allow, "GET, HEAD");
      assert.equal(response.body.length, 0);
    }
  }
});

test("manifest rejects malformed metadata, stale size and nonprivate server URLs", async (t) => {
  const { artifactDirectory, publish, call } = await fixture(t);
  for (const invalid of [
    null,
    [],
    { ...metadata, bytes: apk.length + 1 },
    { ...metadata, bytes: String(apk.length) },
    { ...metadata, version: "C:/private/path" },
    { ...metadata, version: { file: "private" } },
    { ...metadata, sha256: "invalid" },
    { ...metadata, builtAt: "not-a-date" },
    { ...metadata, localServerUrl: "https://public.example" },
    { ...metadata, localServerUrl: "http://0xc0a8012a:5173" },
    { ...metadata, localServerUrl: "http://192.168.001.042:5173" },
    { ...metadata, localServerUrl: "http://192.168.1.243:5173/private/file" },
    { ...metadata, localServerUrl: "http://user:password@192.168.1.243:5173" },
    { ...metadata, localServerUrl: "http://192.168.1.243:5173/?secret=x" },
    { ...metadata, localServerUrl: { path: "C:/private" } },
  ]) {
    await publish(filename, invalid);
    assert.deepEqual(JSON.parse((await call("/downloads/latest.json")).body.toString()), {
      builds: [],
    });
  }
  await writeFile(path.join(artifactDirectory, `${filename}.json`), "invalid JSON");
  assert.deepEqual(JSON.parse((await call("/downloads/latest.json")).body.toString()), {
    builds: [],
  });
});

test("a directory cannot be published as an APK", async (t) => {
  const { artifactDirectory, call } = await fixture(t);
  await mkdir(path.join(artifactDirectory, filename));
  assert.equal((await call(apkUrl)).status, 404);
});

test("download plugin attaches only to Vite serve", () => {
  assert.equal(localDownloads("unused", true).apply, "serve");
});

test("Vite serves the app while keeping operational files outside its file allow list", async () => {
  const root = fileURLToPath(new URL("../", import.meta.url));
  const config = await resolveConfig({ root }, "serve");
  const allowed = (name: string) => isFileLoadingAllowed(config, normalizePath(path.join(root, name)));
  for (const name of ["index.html", "src/main.tsx", "shared/protocol.ts", "public/icon.png"])
    assert.equal(allowed(name), true, name);
  for (const name of [".cache/lan/backup-resume.json", "artifacts/report.json", "android/debug.keystore", "firestore-debug.log", "server-dist/index.mjs.map", ".env", "src/.env"])
    assert.equal(allowed(name), false, name);
});
