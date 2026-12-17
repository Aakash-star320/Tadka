import { createContributorSchema, updateContributorSchema, idSchema, pageQuerySchema } from "@tadka/contracts";
import { Router, type Router as ExpressRouter } from "express";
import { AppError } from "../../errors.js";
import { validateBody } from "../../middleware/validate.js";
import { ContributorService } from "./contributor.service.js";

export function createContributorRouter(service: ContributorService): ExpressRouter {
  const router = Router();

  router.post("/", validateBody(createContributorSchema), async (request, response, next) => {
    try {
      if (!request.auth) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
      const contributor = await service.create(request.auth, request.body);
      response.status(201).json({ success: true, data: contributor });
    } catch (error) { next(error); }
  });

  router.get("/", async (request, response, next) => {
    try {
      if (!request.auth) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
      const query = pageQuerySchema.safeParse(request.query);
      if (!query.success) throw new AppError(422, "VALIDATION_ERROR", "Invalid pagination query");
      const { items, total } = await service.list(request.auth, query.data);
      response.json({ success: true, data: items, meta: { ...query.data, total } });
    } catch (error) { next(error); }
  });

  router.get("/:id", async (request, response, next) => {
    try {
      if (!request.auth) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
      const parsed = idSchema.safeParse(request.params.id);
      if (!parsed.success) throw new AppError(422, "VALIDATION_ERROR", "Invalid contributor ID");
      response.json({ success: true, data: await service.get(request.auth, parsed.data) });
    } catch (error) { next(error); }
  });
  router.put("/:id", validateBody(updateContributorSchema), async (request, response, next) => {
    try {
      if (!request.auth) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
      const parsed = idSchema.safeParse(request.params.id);
      if (!parsed.success) throw new AppError(422, "VALIDATION_ERROR", "Invalid contributor ID");
      response.json({ success: true, data: await service.update(request.auth, parsed.data, request.body) });
    } catch (error) { next(error); }
  });
  router.delete("/:id", async (request, response, next) => {
    try {
      if (!request.auth) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
      const parsed = idSchema.safeParse(request.params.id);
      if (!parsed.success) throw new AppError(422, "VALIDATION_ERROR", "Invalid contributor ID");
      await service.archive(request.auth, parsed.data);
      response.status(204).end();
    } catch (error) { next(error); }
  });
  return router;
}
