import type { RequestHandler } from "express";
import type { ZodType } from "zod";
import { AppError } from "../errors.js";

export function validateBody<T>(schema: ZodType<T>): RequestHandler {
  return (request, _response, next) => {
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return next(new AppError(422, "VALIDATION_ERROR", "Request validation failed", parsed.error.flatten()));
    request.body = parsed.data;
    next();
  };
}
