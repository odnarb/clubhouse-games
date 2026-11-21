export type ClientEnvironment = Record<string, string | boolean | undefined>;
export type ClientConfig = {
  domain: string;
  clientId: string;
  audience: string;
  apiUrl: string;
  redirectUri: string;
  ready: boolean;
  development: boolean;
};
export const APP_ID = "com.table121.cribbage";

/** Explicit LAN testing accepts private IPv4 hosts, never a public website. */
function privateLanHost(hostname: string): boolean {
  if (!/^(?:\d{1,3}\.){3}\d{1,3}$/.test(hostname)) return false;
  const octets = hostname.split(".").map(Number);
  if (octets.some((octet) => octet > 255)) return false;
  return octets[0] === 10 ||
    (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
    (octets[0] === 192 && octets[1] === 168);
}

export function clientConfig(
  env: ClientEnvironment,
  location: { origin: string; hostname: string },
  native: boolean,
): ClientConfig {
  const domain = String(env.VITE_AUTH0_DOMAIN ?? "")
    .replace(/^https?:\/\//, "")
    .replace(/\/$/, "");
  const clientId = String(env.VITE_AUTH0_CLIENT_ID ?? "");
  const audience = String(env.VITE_AUTH0_AUDIENCE ?? "");
  const localNetwork = env.VITE_DEV_LAN === "true";
  const development =
    env.DEV === true &&
    env.VITE_DEV_AUTH === "true" &&
    !native &&
    (["localhost", "127.0.0.1", "[::1]"].includes(location.hostname) ||
      (localNetwork && privateLanHost(location.hostname)));
  // LAN players use the Vite proxy. A stale deployed API setting must never receive test identities.
  const apiUrl = development && localNetwork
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
    ready: Boolean(domain && clientId && audience && apiUrl),
    development,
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
