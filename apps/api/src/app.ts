import cors from "cors";
import express, { type RequestHandler } from "express";
import type { ContributorRepository } from "@tadka/contracts";
import { errorHandler } from "./errors.js";
import { ContributorService } from "./modules/contributors/contributor.service.js";
import { createContributorRouter } from "./modules/contributors/contributor.routes.js";

export function createApp(dependencies: { authenticate: RequestHandler; contributorRepository: ContributorRepository }): express.Express {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: "1mb" }));
  app.get("/health", (_request, response) => response.json({ success: true, data: { status: "ok" } }));
  app.use("/api/contributors", dependencies.authenticate, createContributorRouter(new ContributorService(dependencies.contributorRepository)));
  app.use(errorHandler);
  return app;
}
