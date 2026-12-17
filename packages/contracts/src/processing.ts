import { z } from "zod";
import { idSchema, recipeVersionSchema } from "./domain.js";

export const processingStatusSchema = z.enum([
  "uploaded",
  "queued",
  "preprocessing",
  "transcribing",
  "analyzing",
  "generating_candidate",
  "candidate_ready",
  "failed",
]);
export type ProcessingStatus = z.infer<typeof processingStatusSchema>;

export const processingJobSchema = z.object({
  id: idSchema,
  ownerUserId: idSchema,
  sourceVideoAssetId: idSchema,
  status: processingStatusSchema,
  progressPercent: z.number().int().min(0).max(100),
  recipeCandidateId: idSchema.optional(),
  failureCode: z.string().optional(),
  failureMessage: z.string().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type ProcessingJob = z.infer<typeof processingJobSchema>;

/** Output accepted only after schema validation; the user must still approve it. */
export const generatedRecipeCandidateSchema = recipeVersionSchema.extend({
  lifecycle: z.literal("candidate"),
});
export type GeneratedRecipeCandidate = z.infer<typeof generatedRecipeCandidateSchema>;
