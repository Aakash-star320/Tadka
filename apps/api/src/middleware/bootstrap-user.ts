import type { RequestHandler } from "express";
import { AppError } from "../errors.js";
import type { UserBootstrapService } from "../modules/users/user-bootstrap.service.js";

/** Must be registered after the authentication middleware. */
export function createUserBootstrapMiddleware(users: UserBootstrapService): RequestHandler {
  return async (request, _response, next) => {
    try {
      if (!request.auth) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
      // Reads are already owner-scoped and do not require creating or updating
      // a local user row. Writes still bootstrap before their foreign keys run.
      if (request.method === "GET" || request.method === "HEAD") { next(); return; }
      await users.bootstrap(request.auth);
      next();
    } catch (error) {
      next(error);
    }
  };
}
