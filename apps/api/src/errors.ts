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

export const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
  const appError = error instanceof AppError ? error : new AppError(500, "INTERNAL_ERROR", "An unexpected error occurred");
  response.status(appError.status).json({
    success: false,
    error: { code: appError.code, message: appError.message, details: appError.details },
  });
};
