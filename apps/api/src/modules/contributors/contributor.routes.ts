import {
  createContributorSchema,
  pageQuerySchema,
  updateContributorSchema,
} from "@tadka/contracts";
import { Router, type Router as ExpressRouter } from "express";
import {
  parseId,
  parseInput,
  requireAuth,
  validateBody,
} from "../../middleware/validate.js";
import { ContributorService } from "./contributor.service.js";

// Express 5 forwards rejected promises to the error handler.
export function createContributorRouter(
  service: ContributorService,
): ExpressRouter {
  const router = Router();

  router.post(
    "/",
    validateBody(createContributorSchema),
    async (request, response) => {
      const contributor = await service.create(
        requireAuth(request),
        request.body,
      );
      response.status(201).json({ success: true, data: contributor });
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
    const id = parseId(request.params.id, "contributor");
    response.json({ success: true, data: await service.get(auth, id) });
  });

  router.put(
    "/:id",
    validateBody(updateContributorSchema),
    async (request, response) => {
      const auth = requireAuth(request);
      const id = parseId(request.params.id, "contributor");
      response.json({
        success: true,
        data: await service.update(auth, id, request.body),
      });
    },
  );

  router.delete("/:id", async (request, response) => {
    const auth = requireAuth(request);
    await service.archive(auth, parseId(request.params.id, "contributor"));
    response.status(204).end();
  });

  return router;
}