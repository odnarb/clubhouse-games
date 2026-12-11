import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { privateLanOrigin } from "./config";

type NativeSettings = { enabled: boolean; origin: string };
type NativeResponse = { status: number; body: string };
export type ClubhouseBuild = {
  version: string; versionCode: number; bytes: number; sha256: string; builtAt: string;
};
export type UpdateCheck = { installedVersion: string; installedCode: number; presentedCode?: number; latest: ClubhouseBuild | null };
export type InstallStatus = "installer-opened" | "permission-required";
const LocalServer = registerPlugin<{
  settings(): Promise<NativeSettings>;
  configure(options: { origin: string }): Promise<NativeSettings>;
  probe(options: { origin: string }): Promise<NativeResponse>;
  request(options: { path: string; method: string; token: string; body?: string }): Promise<NativeResponse>;
  exportAccount(options: { origin: string; token: string }): Promise<{ status: number; uri?: string }>;
  checkUpdate(options?: { notify: boolean }): Promise<UpdateCheck>;
  updatePresented(options: { origin: string; code: number }): Promise<void>;
  consumeUpdateTap(): Promise<{ code?: number }>;
  addListener(name: "clubUpdate", callback: () => void): Promise<PluginListenerHandle>;
  installUpdate(options: Pick<ClubhouseBuild, "versionCode" | "sha256">): Promise<{ status: InstallStatus }>;
}>("Table121Local");

let connection = { available: false, origin: "" };
let initialization: Promise<void> | undefined;
export const localConnectionState = () => ({ ...connection });

export const checkClubhouseUpdate = () => LocalServer.checkUpdate();
export const checkUpdateNotice = (notify: boolean) => LocalServer.checkUpdate({ notify });
export const updatePresented = (origin: string, code: number) => LocalServer.updatePresented({ origin, code });
export const consumeUpdateTap = () => LocalServer.consumeUpdateTap();
export const listenForUpdateTap = (handler: () => void) => LocalServer.addListener("clubUpdate", handler);
export const installClubhouseUpdate = ({ versionCode, sha256 }: ClubhouseBuild) =>
  LocalServer.installUpdate({ versionCode, sha256 });

export async function localExportFile(token: string) {
  if (!connection.available || !connection.origin || !/^dev:[a-zA-Z0-9_-]{1,40}$/.test(token))
    throw new Error("Sign in to your local server to export your account.");
  return LocalServer.exportAccount({ origin: connection.origin, token });
}

/** Native code independently rejects production builds and non-bundled origins. */
export function initializeLocalConnection(): Promise<void> {
  return initialization ??= (async () => {
    const env = (import.meta as ImportMeta & { env?: Record<string, string | boolean | undefined> }).env;
    if (env?.VITE_LOCAL_NATIVE !== "true" || !Capacitor.isNativePlatform()) return;
    try {
      const settings = await LocalServer.settings();
      connection = { available: settings.enabled, origin: privateLanOrigin(settings.origin) ?? "" };
    } catch {
      // A normal build or unavailable bridge must keep offline practice usable.
      connection = { available: false, origin: "" };
    }
  })();
}

export async function probeLocalServer(value: string): Promise<{ status: "ok"; service: "table121"; auth: "development" }> {
  if (!connection.available) throw new Error("Local server settings are available in the local Android edition.");
  const origin = privateLanOrigin(value.trim());
  if (!origin) throw new Error("Enter the PC’s private address, such as http://192.168.1.20:5173.");
  let result: NativeResponse;
  try { result = await LocalServer.probe({ origin }); }
  catch { throw new Error("Cannot reach that server. Check the address, Wi-Fi, and that the PC is awake."); }
  let health: Record<string, unknown>;
  try { health = JSON.parse(result.body); }
  catch { throw new Error("Check the ClubHouse server address on your computer."); }
  if (result.status !== 200 || health?.status !== "ok" || health?.service !== "table121" || health?.auth !== "development" || health?.storage !== "firestore")
    throw new Error("Check the ClubHouse server address on your computer.");
  return { status: "ok", service: "table121", auth: "development" };
}

/** Probe before replacing the saved server; failures leave the current connection intact. */
export async function saveLocalServer(value: string, signal?: AbortSignal, beforeReload?: () => void): Promise<void> {
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  if (!connection.available) throw new Error("Local server settings are unavailable.");
  const clean = value.trim();
  const origin = clean ? privateLanOrigin(clean) : "";
  if (origin === undefined) throw new Error("Enter a private IPv4 server address without a path.");
  if (origin) await probeLocalServer(origin);
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  await LocalServer.configure({ origin });
  try { sessionStorage.removeItem("table121.online.table"); } catch { /* optional navigation */ }
  beforeReload?.();
  window.location.reload();
}

/** Restricted native transport; it never carries production credentials. */
export const localNativeFetch: typeof fetch = async (input, options) => {
  if (!connection.available || !connection.origin) throw new Error("Choose a local server first.");
  const url = new URL(String(input));
  if (url.origin !== connection.origin || url.hash || url.username || url.password || !url.pathname.startsWith("/api/"))
    throw new Error("The request does not belong to the selected local server.");
  const authorization = new Headers(options?.headers).get("Authorization") ?? "";
  if (!/^Bearer dev:[a-zA-Z0-9_-]{1,40}$/.test(authorization)) throw new Error("Enter your player name to join this clubhouse.");
  const signal = options?.signal;
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  let abort: (() => void) | undefined;
  try {
    const result = await Promise.race([
      LocalServer.request({
        path: `${url.pathname}${url.search}`,
        method: options?.method ?? "GET",
        token: authorization.slice(7),
        ...(options?.body === undefined ? {} : { body: String(options.body) }),
      }),
      new Promise<never>((_, reject) => {
        abort = () => reject(new DOMException("Aborted", "AbortError"));
        signal?.addEventListener("abort", abort, { once: true });
      }),
    ]);
    return new Response(result.status === 204 ? null : result.body, {
      status: result.status, headers: { "Content-Type": "application/json" },
    });
  } finally {
    if (abort) signal?.removeEventListener("abort", abort);
  }
};
