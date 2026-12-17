import cors from "cors";
import express, { type RequestHandler } from "express";
import type { ContributorRepository } from "@tadka/contracts";
import { errorHandler } from "./errors.js";
import { ContributorService } from "./modules/contributors/contributor.service.js";
import { createContributorRouter } from "./modules/contributors/contributor.routes.js";
import { createMediaRouter } from "./modules/media/media.routes.js";
import type { MediaService } from "./modules/media/media.service.js";

export function createApp(dependencies: { authenticate: RequestHandler; bootstrapUser?: RequestHandler; contributorRepository: ContributorRepository; mediaService?: MediaService; corsOrigin?: string }): express.Express {
  const app = express();
  app.use(cors({ origin: dependencies.corsOrigin ?? false }));
  app.use(express.json({ limit: "1mb" }));
  app.get("/health", (_request, response) => response.json({ success: true, data: { status: "ok" } }));
  const protectedMiddleware = dependencies.bootstrapUser ? [dependencies.authenticate, dependencies.bootstrapUser] : [dependencies.authenticate];
  app.use("/api/contributors", ...protectedMiddleware, createContributorRouter(new ContributorService(dependencies.contributorRepository)));
  if (dependencies.mediaService) app.use("/api/media", ...protectedMiddleware, createMediaRouter(dependencies.mediaService));
  app.use(errorHandler);
  return app;
}
