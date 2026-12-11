import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const projectDirectory = fileURLToPath(new URL("../", import.meta.url));
function loadNativeConfig(localServer?: string, enableWifi = false) {
  const env = { ...process.env };
  delete env.TABLE121_LOCAL_SERVER_URL;
  delete env.TABLE121_LOCAL_NATIVE;
  if (enableWifi) env.TABLE121_LOCAL_NATIVE = "true";
  if (localServer !== undefined) env.TABLE121_LOCAL_SERVER_URL = localServer;
  return JSON.parse(
    execFileSync(
      process.execPath,
      [
        "--import",
        "tsx",
        "--input-type=module",
        "-e",
        "import config from './capacitor.config.ts'; process.stdout.write(JSON.stringify(config));",
      ],
      { cwd: projectDirectory, env, encoding: "utf8", stdio: "pipe" },
    ),
  );
}

test("normal native configuration bundles assets without a remote URL or cleartext opt-in", () => {
  const config = loadNativeConfig();
  assert.equal(config.appId, "com.table121.cribbage");
  assert.equal(config.appName, "ClubHouse");
  assert.equal(config.webDir, "dist");
  assert.equal(config.server.hostname, "localhost");
  assert.equal(config.server.androidScheme, "https");
  assert.equal(config.server.url, undefined);
  assert.equal(config.server.cleartext, undefined);
  assert.equal(config.plugins.Table121Local.enabled, false);
});

test("the sideload APK keeps Wi-Fi setup and bundled offline play without a preset clubhouse", () => {
  const config = loadNativeConfig(undefined, true);
  assert.equal(config.webDir, "dist");
  assert.equal(config.server.hostname, "localhost");
  assert.equal(config.server.androidScheme, "https");
  assert.equal(config.server.url, undefined);
  assert.equal(config.server.cleartext, undefined);
  assert.deepEqual(config.plugins.Table121Local, { enabled: true, defaultOrigin: "" });
});

test("local native configuration keeps bundled assets and normalizes its optional default API origin", () => {
  const config = loadNativeConfig("http://192.168.1.42:5173/");
  assert.equal(config.server.url, undefined);
  assert.equal(config.server.cleartext, undefined);
  assert.equal(config.plugins.Table121Local.enabled, true);
  assert.equal(config.plugins.Table121Local.defaultOrigin, "http://192.168.1.42:5173");
  const secure = loadNativeConfig("https://10.0.0.2");
  assert.equal(secure.server.cleartext, undefined);
});

test("local native configuration rejects a public or credential-bearing server before sync", () => {
  for (const origin of ["https://club.example", "http://user:secret@192.168.1.42"]) {
    assert.throws(
      () => loadNativeConfig(origin),
      (error: unknown) => {
        assert.ok(error instanceof Error && "stderr" in error);
        assert.match(String(error.stderr), /private IPv4 server origin/);
        return true;
      },
    );
  }
});
