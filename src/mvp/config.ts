export type ClientEnvironment = Record<string, string | boolean | undefined>;
export type ClientConfig = {
  domain: string;
  clientId: string;
  audience: string;
  apiUrl: string;
  redirectUri: string;
  ready: boolean;
  development: boolean;
  localNative: boolean;
};
export const APP_ID = "com.table121.cribbage";

/** Explicit LAN testing accepts private IPv4 hosts, never a public website. */
export function privateLanHost(hostname: string): boolean {
  if (!/^(?:\d{1,3}\.){3}\d{1,3}$/.test(hostname)) return false;
  const octets = hostname.split(".").map(Number);
  if (octets.some((octet) => octet > 255) || octets.join(".") !== hostname) return false;
  return (
    octets[0] === 10 ||
    (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
    (octets[0] === 192 && octets[1] === 168)
  );
}

/** A local native build may load only a canonical private IPv4 HTTP(S) origin. */
export function privateLanOrigin(value: string): string | undefined {
  const match = /^(https?):\/\/((?:\d{1,3}\.){3}\d{1,3})(?::([0-9]{1,5}))?\/?$/.exec(value);
  if (!match || match[0] !== value || !privateLanHost(match[2])) return undefined;
  if (match[3] && (Number(match[3]) < 1 || Number(match[3]) > 65535)) return undefined;
  try {
    return new URL(value).origin;
  } catch {
    return undefined;
  }
}

export function clientConfig(
  env: ClientEnvironment,
  location: { origin: string; hostname: string },
  native: boolean,
  local?: { available: boolean; origin: string },
): ClientConfig {
  const domain = String(env.VITE_AUTH0_DOMAIN ?? "")
    .replace(/^https?:\/\//, "")
    .replace(/\/$/, "");
  const clientId = String(env.VITE_AUTH0_CLIENT_ID ?? "");
  const audience = String(env.VITE_AUTH0_AUDIENCE ?? "");
  const localNetwork = env.VITE_DEV_LAN === "true";
  const lanOrigin = privateLanOrigin(location.origin);
  const onPrivateLan = Boolean(lanOrigin && new URL(lanOrigin).hostname === location.hostname);
  // This capability is obtained from the debug-only native bridge, never storage or URL parameters.
  const localNative = Boolean(native && env.VITE_LOCAL_NATIVE === "true" && local?.available);
  const nativeOrigin = localNative ? privateLanOrigin(local?.origin ?? "") : undefined;
  const development = Boolean(nativeOrigin) || (
    env.DEV === true &&
    env.VITE_DEV_AUTH === "true" &&
    (!native || (env.VITE_DEV_NATIVE_LAN === "true" && localNetwork && onPrivateLan)) &&
    (["localhost", "127.0.0.1", "[::1]"].includes(location.hostname) ||
      (localNetwork && onPrivateLan)));
  // LAN players use the Vite proxy. A stale deployed API setting must never receive test identities.
  const apiUrl =
    localNative ? nativeOrigin ?? "" : development && localNetwork
      ? location.origin
      : String(env.VITE_API_URL ?? "").replace(/\/$/, "") || (native ? "" : location.origin);
  const redirectUri = native
    ? `${APP_ID}://${domain}/capacitor/${APP_ID}/callback`
    : `${location.origin}/`;
  return {
    domain,
    clientId,
    audience,
    apiUrl,
    redirectUri,
    ready: !localNative && Boolean(domain && clientId && audience && apiUrl),
    development,
    localNative,
  };
}

export function isAuthCallback(url: string, redirectUri: string): boolean {
  try {
    const actual = new URL(url);
    const expected = new URL(redirectUri);
    return (
      !actual.username &&
      !actual.password &&
      actual.protocol === expected.protocol &&
      actual.host === expected.host &&
      actual.pathname === expected.pathname
    );
  } catch {
    return false;
  }
}
