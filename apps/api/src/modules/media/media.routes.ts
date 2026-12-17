import { createUploadIntentSchema, idSchema } from "@tadka/contracts";
import { Router } from "express";
import { AppError } from "../../errors.js";
import { validateBody } from "../../middleware/validate.js";
import { MediaService } from "./media.service.js";

export function createMediaRouter(service: MediaService) {
  const router = Router();
  router.post("/upload-intents", validateBody(createUploadIntentSchema), async (request, response, next) => {
    try { if (!request.auth) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required"); response.status(201).json({ success: true, data: await service.createUploadIntent(request.auth, request.body) }); } catch (error) { next(error); }
  });
  router.post("/:assetId/complete", async (request, response, next) => {
    try { if (!request.auth) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required"); const id = idSchema.safeParse(request.params.assetId); if (!id.success) throw new AppError(422, "VALIDATION_ERROR", "Invalid media asset ID"); await service.confirmUpload(request.auth, id.data); response.status(204).send(); } catch (error) { next(error); }
  });
  return router;
}
