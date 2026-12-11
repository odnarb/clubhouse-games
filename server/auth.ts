import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import type { Config } from "./config";
import { ApiFailure } from "./errors";

export type Identity = { subject: string; name?: string; emailVerified?: boolean };
export type Authenticate = (authorization: string | undefined) => Promise<Identity>;
export function createAuthenticator(config: Config, testKey?: JWTVerifyGetKey): Authenticate {
  const keys = config.devAuth
    ? null
    : (testKey ?? createRemoteJWKSet(new URL(".well-known/jwks.json", config.auth0Issuer)));
  return async (authorization) => {
    if (!authorization?.startsWith("Bearer "))
      throw new ApiFailure(401, "AUTH_REQUIRED", "Sign in to continue.");
    const token = authorization.slice(7);
    if (config.devAuth) {
      if (!/^dev:[a-zA-Z0-9_-]{1,40}$/.test(token))
        throw new ApiFailure(401, "INVALID_TOKEN", "Enter your player name to join this clubhouse.");
      return { subject: token, name: token.slice(4) };
    }
    try {
      const { payload } = await jwtVerify(token, keys!, {
        issuer: config.auth0Issuer,
        audience: config.auth0Audience,
        algorithms: ["RS256"],
        requiredClaims: ["sub", "exp", "iat"],
      });
      if (typeof payload.sub !== "string" || !payload.sub.trim() || payload.sub.length > 256)
        throw new Error("Invalid subject");
      return {
        subject: payload.sub,
        ...(typeof payload.name === "string" ? { name: payload.name } : {}),
        ...(typeof payload.email_verified === "boolean"
          ? { emailVerified: payload.email_verified }
          : {}),
      };
    } catch {
      throw new ApiFailure(
        401,
        "INVALID_TOKEN",
        "Your session has expired or is invalid. Sign in again.",
      );
    }
  };
}
