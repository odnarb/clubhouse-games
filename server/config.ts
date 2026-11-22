export type Config = {
  port: number;
  host: string;
  auth0Issuer: string;
  auth0Audience: string;
  corsOrigins: string[];
  devAuth: boolean;
  storageDriver: "memory" | "firestore";
  production: boolean;
  adminSubjects: string[];
};
export function readConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const deployed = Boolean(env.K_SERVICE || env.FUNCTION_TARGET || env.GAE_ENV);
  const production = deployed || env.NODE_ENV === "production";
  const devAuth = env.DEV_AUTH_ENABLED === "true";
  const storageDriver = env.STORAGE_DRIVER === "memory" ? "memory" : "firestore";
  if (production && (devAuth || storageDriver === "memory" || env.FIRESTORE_EMULATOR_HOST))
    throw new Error(
      "Development authentication, memory storage and Firestore emulator are forbidden in deployment/production.",
    );
  if (devAuth && storageDriver !== "memory" && !env.FIRESTORE_EMULATOR_HOST)
    throw new Error(
      "Development authentication requires memory storage or the Firestore emulator.",
    );
  let auth0Issuer =
    env.AUTH0_ISSUER ||
    (env.AUTH0_DOMAIN
      ? `https://${env.AUTH0_DOMAIN.replace(/^https:\/\//, "").replace(/\/$/, "")}/`
      : "");
  if (auth0Issuer && !auth0Issuer.endsWith("/")) auth0Issuer += "/";
  if (!devAuth && (!auth0Issuer || !env.AUTH0_AUDIENCE))
    throw new Error("Set AUTH0_DOMAIN (or AUTH0_ISSUER) and AUTH0_AUDIENCE.");
  if (auth0Issuer) {
    const issuer = new URL(auth0Issuer);
    if (issuer.protocol !== "https:" || issuer.href !== issuer.origin + "/")
      throw new Error("Auth0 issuer must be an HTTPS tenant origin.");
    auth0Issuer = issuer.href;
  }
  const corsOrigins = (
    env.CORS_ORIGINS || "http://localhost:5173,http://127.0.0.1:5173,https://localhost"
  )
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  if (corsOrigins.includes("*")) throw new Error("Use explicit CORS origins, not a wildcard.");
  for (const origin of corsOrigins)
    if (origin !== "capacitor://localhost" && new URL(origin).origin !== origin)
      throw new Error(`CORS origin must have no path: ${origin}`);
  const port = Number(env.PORT || 8080);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("PORT must be between 1 and 65535.");
  return {
    port,
    host: devAuth ? "127.0.0.1" : "0.0.0.0",
    auth0Issuer,
    auth0Audience: env.AUTH0_AUDIENCE || "",
    corsOrigins,
    devAuth,
    storageDriver,
    production,
    adminSubjects: (env.ADMIN_SUBJECTS || "").split(",").filter(Boolean),
  };
}
