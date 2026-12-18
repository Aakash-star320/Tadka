import { Router } from "express";
import { assistantRequestSchema } from "@tadka/contracts";
import { parseId, requireAuth, validateBody } from "../../middleware/validate.js";
import type { AssistantService } from "./assistant.service.js";

export function createAssistantRouter(service: AssistantService) {
  const router = Router();
  router.post("/:recipeId/assistant", (request, _response, next) => {
    const body = request.body;
    const result = assistantRequestSchema.safeParse(body);
    if (!result.success) {
      // Log schema errors and sizes, never the microphone recording or headers.
      const input = body && typeof body === "object" ? body as Record<string, unknown> : {};
      console.error("[assistant] Request validation failed:", JSON.stringify({
        action: typeof input.voiceAction === "string" ? input.voiceAction : "question",
        fields: Object.keys(input),
        audioLength: typeof input.audio === "string" ? input.audio.length : undefined,
        textLength: typeof input.text === "string" ? input.text.length : undefined,
        questionLength: typeof input.question === "string" ? input.question.length : undefined,
        issues: result.error.issues,
      }, null, 2));
    }
    next();
  }, validateBody(assistantRequestSchema), async (request, response) => {
    const auth = requireAuth(request);
    const recipeId = parseId(request.params.recipeId, "recipe");
    const body = assistantRequestSchema.parse(request.body);
    if ("voiceAction" in body) {
      const data = body.voiceAction === "transcribe" ? await service.transcribe(auth, recipeId, body.audio) : await service.synthesize(auth, recipeId, body.text);
      response.json({ success: true, data });
      return;
    }
    response.json({ success: true, data: await service.ask(auth, recipeId, body.question) });
  });
  return router;
}
