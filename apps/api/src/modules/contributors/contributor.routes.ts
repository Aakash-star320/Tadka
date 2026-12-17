import { createContributorSchema, idSchema } from "@tadka/contracts";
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

  router.get("/:id", async (request, response, next) => {
    try {
      if (!request.auth) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
      const parsed = idSchema.safeParse(request.params.id);
      if (!parsed.success) throw new AppError(422, "VALIDATION_ERROR", "Invalid contributor ID");
      response.json({ success: true, data: await service.get(request.auth, parsed.data) });
    } catch (error) { next(error); }
  });
  return router;
}
