import {
  createRecipeSchema,
  recipeListQuerySchema,
  recipeSearchQuerySchema,
  updateRecipeSchema,
} from "@tadka/contracts";
import { Router, type Router as ExpressRouter } from "express";
import {
  parseId,
  parseInput,
  requireAuth,
  validateBody,
} from "../../middleware/validate.js";
import { RecipeService } from "./recipe.service.js";

export function createRecipeRouter(service: RecipeService): ExpressRouter {
  const router = Router();

  router.post(
    "/",
    validateBody(createRecipeSchema),
    async (request, response) => {
      const recipe = await service.create(requireAuth(request), request.body);
      response.status(201).json({ success: true, data: recipe });
    },
  );

  router.get("/", async (request, response) => {
    const auth = requireAuth(request);
    const query = parseInput(recipeListQuerySchema, request.query);
    if (query.view === "labels") {
      if (query.source || query.contributorId) { response.status(422).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Source filters require summary view" } }); return; }
      response.json({ success: true, data: await service.listLabels(auth) });
      return;
    }
    if (query.view === "full" && (query.source || query.contributorId)) {
      response.status(422).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Source filters require summary view" } });
      return;
    }
    const { items, total } = query.view === "summary" ? await service.listSummaries(auth, query) : await service.list(auth, query);
    const meta = { page: query.page, pageSize: query.pageSize, total };
    response.json({ success: true, data: items, meta });
  });

  // Must stay above "/:recipeId".
  router.get("/search", async (request, response) => {
    const auth = requireAuth(request);
    const query = parseInput(recipeSearchQuerySchema, request.query);
    const { items, total } = await service.search(auth, query);
    const meta = { page: query.page, pageSize: query.pageSize, total };
    response.json({ success: true, data: items, meta });
  });

  router.get("/:recipeId", async (request, response) => {
    const auth = requireAuth(request);
    const id = parseId(request.params.recipeId, "recipe");
    response.json({ success: true, data: await service.get(auth, id) });
  });

  router.put(
    "/:recipeId",
    validateBody(updateRecipeSchema),
    async (request, response) => {
      const auth = requireAuth(request);
      const id = parseId(request.params.recipeId, "recipe");
      response.json({
        success: true,
        data: await service.update(auth, id, request.body),
      });
    },
  );

  router.delete("/:recipeId", async (request, response) => {
    const auth = requireAuth(request);
    await service.archive(auth, parseId(request.params.recipeId, "recipe"));
    response.status(204).end();
  });

  return router;
}
