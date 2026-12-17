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

/** The contributor belongs to the authenticated owner; clients never submit a user ID. */
export const createProcessingJobSchema = z.object({ contributorId: idSchema }).strict();
export type CreateProcessingJobInput = z.infer<typeof createProcessingJobSchema>;

/** Public job status deliberately excludes owner identifiers and private media locations. */
export const processingJobResponseSchema = z.object({
  id: idSchema,
  sourceVideoAssetId: idSchema,
  contributorId: idSchema,
  status: processingStatusSchema,
  progressPercent: z.number().int().min(0).max(100),
  recipeCandidateId: idSchema.optional(),
  failureCode: z.string().optional(),
  failureMessage: z.string().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type ProcessingJobResponse = z.infer<typeof processingJobResponseSchema>;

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
