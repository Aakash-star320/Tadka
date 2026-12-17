import cors from "cors";
import express, { type RequestHandler } from "express";
import type {
  CollectionRepository,
  ContributorRepository,
  RecipeRepository,
} from "@tadka/contracts";
import { errorHandler } from "./errors.js";
import { createCollectionRouter } from "./modules/collections/collection.routes.js";
import { CollectionService } from "./modules/collections/collection.service.js";
import { createContributorRouter } from "./modules/contributors/contributor.routes.js";
import { ContributorService } from "./modules/contributors/contributor.service.js";
import { createRecipeRouter } from "./modules/recipes/recipe.routes.js";
import { RecipeService } from "./modules/recipes/recipe.service.js";

export function createApp(dependencies: {
  authenticate: RequestHandler;
  contributorRepository: ContributorRepository;
  collectionRepository: CollectionRepository;
  recipeRepository: RecipeRepository;
}): express.Express {
  const { authenticate } = dependencies;
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: "1mb" }));
  app.get("/health", (_request, response) =>
    response.json({ success: true, data: { status: "ok" } }),
  );
  app.use(
    "/api/contributors",
    authenticate,
    createContributorRouter(
      new ContributorService(dependencies.contributorRepository),
    ),
  );
  app.use(
    "/api/collections",
    authenticate,
    createCollectionRouter(
      new CollectionService(dependencies.collectionRepository),
    ),
  );
  app.use(
    "/api/recipes",
    authenticate,
    createRecipeRouter(new RecipeService(dependencies.recipeRepository)),
  );
  app.use(errorHandler);
  return app;
}