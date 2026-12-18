import { RepositoryError, type RepositoryErrorCode } from "@tadka/contracts";
import type { ErrorRequestHandler } from "express";

export class AppError extends Error {
  public constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

/** A resource that does not exist within the caller's scope. */
export class MissingResourceError extends RepositoryError {
  public constructor(public readonly resource: string) {
    super("NOT_FOUND", `${resource} not found`);
  }
}

const repositoryStatus: Record<RepositoryErrorCode, number> = {
  NOT_FOUND: 404,
  FORBIDDEN: 403,
  CONFLICT: 409,
  INVALID_STATE: 409,
};

function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof MissingResourceError) {
    const code = `${error.resource.toUpperCase().replaceAll(" ", "_")}_NOT_FOUND`;
    return new AppError(404, code, error.message);
  }
  if (error instanceof RepositoryError) {
    return new AppError(
      repositoryStatus[error.code],
      error.code,
      error.message,
    );
  }
  const { type, status, code } = (error ?? {}) as {
    type?: unknown;
    status?: unknown;
    code?: unknown;
  };
  // Body-parser failures (malformed or oversized JSON).
  if (typeof type === "string" && typeof status === "number" && status < 500) {
    return new AppError(
      422,
      "VALIDATION_ERROR",
      "Request body could not be read",
    );
  }
  // PostgreSQL SQLSTATE: unique violation, and class 22 (value out of range etc.).
  if (code === "23505") {
    return new AppError(409, "CONFLICT", "The resource already exists");
  }
  if (typeof code === "string" && /^22[0-9A-Z]{3}$/.test(code)) {
    return new AppError(
      422,
      "VALIDATION_ERROR",
      "Request contains an unsupported value",
    );
  }
  return new AppError(500, "INTERNAL_ERROR", "An unexpected error occurred");
}

export const errorHandler: ErrorRequestHandler = (
  error,
  request,
  response,
  _next,
) => {
  const appError = toAppError(error);
  if (request.path.endsWith("/assistant") && appError.status === 422) {
    const parserError = error as { type?: unknown; status?: unknown; length?: unknown; limit?: unknown };
    console.error("[assistant] Request rejected:", JSON.stringify({
      code: appError.code, message: appError.message, details: appError.details,
      parserType: parserError?.type, parserStatus: parserError?.status,
      bodyLength: parserError?.length, bodyLimit: parserError?.limit,
    }, null, 2));
  }
  response.status(appError.status).json({
    success: false,
    error: {
      code: appError.code,
      message: appError.message,
      details: appError.details,
    },
  });
};
