import { CognitoJwtVerifier } from "aws-jwt-verify";
import type { RequestHandler } from "express";
import type { AuthContext } from "@tadka/contracts";
import { AppError } from "../errors.js";

/**
 * Production adapter for Cognito access tokens. The rest of the API
 * sees only request.auth.userId and is independent of Cognito.
 */
export function createCognitoAuthenticator(config: {
  userPoolId: string;
  appClientId: string;
}): RequestHandler {
  const verifier = CognitoJwtVerifier.create({
    userPoolId: config.userPoolId,
    tokenUse: "access",
    clientId: config.appClientId,
  });
  return async (request, _response, next) => {
    try {
      const token = bearerToken(request.header("authorization"));
      if (!token) throw new AppError(401, "UNAUTHENTICATED", "A bearer token is required");
      const payload = await verifier.verify(token);
      if (typeof payload.sub !== "string" || payload.sub.length === 0) {
        throw new AppError(401, "UNAUTHENTICATED", "Token has an invalid user subject");
      }
      request.auth = { userId: payload.sub };
      next();
    } catch (error) {
      next(error instanceof AppError ? error : new AppError(401, "UNAUTHENTICATED", "Invalid or expired access token"));
    }
  };
}

/** Test-only adapter: production code must use verified Cognito bearer tokens. */
export function createTestAuthenticator(auth: AuthContext): RequestHandler {
  return (request, _response, next) => {
    request.auth = auth;
    next();
  };
}

function bearerToken(authorization: string | undefined): string | undefined {
  const match = /^Bearer\s+(.+)$/i.exec(authorization ?? "");
  return match?.[1].trim() || undefined;
}
