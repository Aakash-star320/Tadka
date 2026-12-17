import type { Request, RequestHandler } from "express";
import { idSchema, type AuthContext, type Id } from "@tadka/contracts";
import type { ZodType, ZodTypeDef } from "zod";
import { AppError } from "../errors.js";

/** PostgreSQL text cannot hold NUL, so reject it before it reaches a repository. */
function containsNul(value: unknown): boolean {
  if (typeof value === "string") return value.includes("\0");
  if (value && typeof value === "object")
    return Object.values(value).some(containsNul);
  return false;
}

export function parseInput<T>(
  schema: ZodType<T, ZodTypeDef, unknown>,
  input: unknown,
): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw new AppError(
      422,
      "VALIDATION_ERROR",
      "Request validation failed",
      parsed.error.flatten(),
    );
  }
  if (containsNul(parsed.data)) {
    throw new AppError(
      422,
      "VALIDATION_ERROR",
      "Text must not contain NUL characters",
    );
  }
  return parsed.data;
}

export function validateBody<T>(
  schema: ZodType<T, ZodTypeDef, unknown>,
): RequestHandler {
  return (request, _response, next) => {
    request.body = parseInput(schema, request.body);
    next();
  };
}

export function parseId(value: unknown, resource: string): Id {
  const parsed = idSchema.safeParse(value);
  if (!parsed.success)
    throw new AppError(422, "VALIDATION_ERROR", `Invalid ${resource} ID`);
  return parsed.data;
}

export function requireAuth(request: Request): AuthContext {
  if (!request.auth)
    throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
  return request.auth;
}