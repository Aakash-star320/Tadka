import { createRemoteJWKSet, jwtVerify } from "jose";
import type { RequestHandler } from "express";
import { AppError } from "../errors.js";

/**
 * Production adapter for Supabase Auth asymmetric JWTs. The rest of the API
 * sees only request.auth.userId and is independent of Supabase.
 */
export function createSupabaseAuthenticator(config: {
  issuer: string;
  jwksUrl: string;
  audience: string;
}): RequestHandler {
  const jwks = createRemoteJWKSet(new URL(config.jwksUrl));
  return async (request, _response, next) => {
    try {
      const token = request.header("authorization")?.replace(/^Bearer\s+/i, "");
      if (!token) throw new AppError(401, "UNAUTHENTICATED", "A bearer token is required");
      const { payload } = await jwtVerify(token, jwks, { issuer: config.issuer, audience: config.audience });
      if (typeof payload.sub !== "string") throw new AppError(401, "UNAUTHENTICATED", "Token has no user subject");
      request.auth = { userId: payload.sub, sessionId: typeof payload.session_id === "string" ? payload.session_id : undefined };
      next();
    } catch (error) {
      next(error instanceof AppError ? error : new AppError(401, "UNAUTHENTICATED", "Invalid or expired access token"));
    }
  };
}
