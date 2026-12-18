import { createProcessingJobSchema, idSchema } from "@tadka/contracts";
import { Router } from "express";
import { AppError } from "../../errors.js";
import { validateBody } from "../../middleware/validate.js";
import type { JobService } from "./job.service.js";

export function createJobRouter(service: JobService) {
  const router = Router();
  router.post("/media/:assetId/jobs", validateBody(createProcessingJobSchema), async (request, response, next) => {
    try {
      if (!request.auth) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
      const assetId = idSchema.safeParse(request.params.assetId);
      if (!assetId.success) throw new AppError(422, "VALIDATION_ERROR", "Invalid media asset ID");
      response.status(201).json({ success: true, data: await service.create(request.auth, assetId.data, request.body.contributorId, request.body.sourceKind, request.body.labels) });
    } catch (error) { next(error); }
  });
  router.get("/jobs/:jobId", async (request, response, next) => {
    try {
      if (!request.auth) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
      const jobId = idSchema.safeParse(request.params.jobId);
      if (!jobId.success) throw new AppError(422, "VALIDATION_ERROR", "Invalid job ID");
      response.json({ success: true, data: await service.get(request.auth, jobId.data) });
    } catch (error) { next(error); }
  });
  return router;
}
