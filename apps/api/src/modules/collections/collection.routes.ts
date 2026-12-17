import {
  addRecipeToCollectionSchema,
  createCollectionSchema,
  pageQuerySchema,
  updateCollectionSchema,
} from "@tadka/contracts";
import { Router, type Router as ExpressRouter } from "express";
import {
  parseId,
  parseInput,
  requireAuth,
  validateBody,
} from "../../middleware/validate.js";
import { CollectionService } from "./collection.service.js";

export function createCollectionRouter(
  service: CollectionService,
): ExpressRouter {
  const router = Router();

  router.post(
    "/",
    validateBody(createCollectionSchema),
    async (request, response) => {
      const collection = await service.create(
        requireAuth(request),
        request.body,
      );
      response.status(201).json({ success: true, data: collection });
    },
  );

  router.get("/", async (request, response) => {
    const auth = requireAuth(request);
    const query = parseInput(pageQuerySchema, request.query);
    const { items, total } = await service.list(auth, query);
    const meta = { page: query.page, pageSize: query.pageSize, total };
    response.json({ success: true, data: items, meta });
  });

  router.get("/:id", async (request, response) => {
    const auth = requireAuth(request);
    const id = parseId(request.params.id, "collection");
    response.json({ success: true, data: await service.get(auth, id) });
  });

  router.put(
    "/:id",
    validateBody(updateCollectionSchema),
    async (request, response) => {
      const auth = requireAuth(request);
      const id = parseId(request.params.id, "collection");
      response.json({
        success: true,
        data: await service.update(auth, id, request.body),
      });
    },
  );

  router.delete("/:id", async (request, response) => {
    const auth = requireAuth(request);
    await service.archive(auth, parseId(request.params.id, "collection"));
    response.status(204).end();
  });

  router.post(
    "/:id/recipes",
    validateBody(addRecipeToCollectionSchema),
    async (request, response) => {
      const auth = requireAuth(request);
      const id = parseId(request.params.id, "collection");
      await service.addRecipe(auth, id, request.body.recipeId);
      response.status(204).end();
    },
  );

  router.delete("/:id/recipes/:recipeId", async (request, response) => {
    const auth = requireAuth(request);
    const id = parseId(request.params.id, "collection");
    await service.removeRecipe(
      auth,
      id,
      parseId(request.params.recipeId, "recipe"),
    );
    response.status(204).end();
  });

  return router;
}