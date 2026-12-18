import cors from "cors";
import express, { type RequestHandler } from "express";
import type { ContributorRepository, RecipeRepository, CollectionRepository } from "@tadka/contracts";
import { errorHandler } from "./errors.js";
import { ContributorService } from "./modules/contributors/contributor.service.js";
import { createContributorRouter } from "./modules/contributors/contributor.routes.js";
import { createMediaRouter } from "./modules/media/media.routes.js";
import type { MediaService } from "./modules/media/media.service.js";
import { createJobRouter } from "./modules/jobs/job.routes.js";
import type { JobService } from "./modules/jobs/job.service.js";
import { createRecipeRouter } from "./modules/recipes/recipe.routes.js";
import { RecipeService } from "./modules/recipes/recipe.service.js";
import { createCollectionRouter } from "./modules/collections/collection.routes.js";
import { CollectionService } from "./modules/collections/collection.service.js";
import { createAssistantRouter } from "./modules/assistant/assistant.routes.js";
import type { AssistantService } from "./modules/assistant/assistant.service.js";
import { createClipPlaybackRouter, createClipRequestRouter } from "./modules/clips/clip.routes.js";
import type { ClipService } from "./modules/clips/clip.service.js";

export function createApp(dependencies: { authenticate: RequestHandler; bootstrapUser?: RequestHandler; contributorRepository: ContributorRepository; recipeRepository?: RecipeRepository; collectionRepository?: CollectionRepository; mediaService?: MediaService; jobService?: JobService; assistantService?: AssistantService; clipService?: ClipService; corsOrigin?: string }): express.Express {
  const app = express();
  app.use(cors({ origin: dependencies.corsOrigin ?? false }));
  app.use(express.json({ limit: "1mb" }));
  app.get("/health", (_request, response) => response.json({ success: true, data: { status: "ok" } }));
  const protectedMiddleware = dependencies.bootstrapUser ? [dependencies.authenticate, dependencies.bootstrapUser] : [dependencies.authenticate];
  if (dependencies.clipService) app.use("/api/step-clips/play", createClipPlaybackRouter(dependencies.clipService));
  app.use("/api/contributors", ...protectedMiddleware, createContributorRouter(new ContributorService(dependencies.contributorRepository)));
  if (dependencies.assistantService) app.use("/api/recipes", ...protectedMiddleware, createAssistantRouter(dependencies.assistantService));
  if (dependencies.clipService) app.use("/api/recipes", ...protectedMiddleware, createClipRequestRouter(dependencies.clipService));
  if (dependencies.recipeRepository) app.use("/api/recipes", ...protectedMiddleware, createRecipeRouter(new RecipeService(dependencies.recipeRepository)));
  if (dependencies.collectionRepository) app.use("/api/collections", ...protectedMiddleware, createCollectionRouter(new CollectionService(dependencies.collectionRepository)));
  if (dependencies.mediaService) app.use("/api/media", ...protectedMiddleware, createMediaRouter(dependencies.mediaService));
  if (dependencies.jobService) app.use("/api", ...protectedMiddleware, createJobRouter(dependencies.jobService));
  app.use(errorHandler);
  return app;
}
