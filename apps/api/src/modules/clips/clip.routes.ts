import { Router } from "express";
import { stepClipRequestSchema, stepClipTokenSchema, stepClipQuerySchema } from "@tadka/contracts";
import { AppError } from "../../errors.js";
import { parseId, parseInput, requireAuth, validateBody } from "../../middleware/validate.js";
import type { ClipService } from "./clip.service.js";

export function createClipRequestRouter(service: ClipService) {
  const router = Router();
  router.post("/:recipeId/steps/:stepId/clip", validateBody(stepClipRequestSchema), async (request, response) => {
    const auth = requireAuth(request);
    const recipeId = parseId(request.params.recipeId, "recipe");
    const stepId = parseId(request.params.stepId, "step");
    parseInput(stepClipQuerySchema, request.query);
    response.set("Cache-Control", "no-store").json({ success: true, data: await service.create(auth, recipeId, stepId) });
  });
  return router;
}

/** The random short-lived token is a bearer capability, as with a signed URL. */
export function createClipPlaybackRouter(service: ClipService) {
  const router = Router();
  router.get("/:token", (request, response) => {
    const token = parseInput(stepClipTokenSchema, request.params.token);
    parseInput(stepClipQuerySchema, request.query);
    const bytes = service.get(token);
    if (!bytes) throw new AppError(404, "CLIP_EXPIRED", "Video moment expired or is unavailable.");
    response.set({ "Content-Type": "video/mp4", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Accept-Ranges": "bytes" });
    const range = request.get("range");
    if (!range) { response.status(200).set("Content-Length", String(bytes.length)).send(bytes); return; }
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match || (!match[1] && !match[2])) { response.status(416).set("Content-Range", `bytes */${bytes.length}`).end(); return; }
    let start: number; let end: number;
    if (!match[1]) { const suffix = Number(match[2]); start = Math.max(0, bytes.length - suffix); end = bytes.length - 1; }
    else { start = Number(match[1]); end = match[2] ? Number(match[2]) : bytes.length - 1; }
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start >= bytes.length || end < start) { response.status(416).set("Content-Range", `bytes */${bytes.length}`).end(); return; }
    end = Math.min(end, bytes.length - 1);
    response.status(206).set({ "Content-Range": `bytes ${start}-${end}/${bytes.length}`, "Content-Length": String(end - start + 1) }).send(bytes.subarray(start, end + 1));
  });
  return router;
}
