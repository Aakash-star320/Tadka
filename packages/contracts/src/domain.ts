import { z } from "zod";

export const idSchema = z.string().uuid();
export type Id = z.infer<typeof idSchema>;

export const evidenceKindSchema = z.enum([
  "contributor_speech",
  "visual_observation",
  "ai_inference",
  "user_edit",
  "general_cooking_advice",
]);
export type EvidenceKind = z.infer<typeof evidenceKindSchema>;

export const certaintySchema = z.enum(["confirmed", "probable", "uncertain"]);
export type Certainty = z.infer<typeof certaintySchema>;

export const timestampRangeSchema = z
  .object({
    startSeconds: z.number().nonnegative(),
    endSeconds: z.number().positive(),
    certainty: certaintySchema,
  })
  .refine((value) => value.endSeconds > value.startSeconds, {
    message: "endSeconds must be greater than startSeconds",
    path: ["endSeconds"],
  });
export type TimestampRange = z.infer<typeof timestampRangeSchema>;

/** A statement or observation that can support a displayed recipe field. */
export const evidenceReferenceSchema = z.object({
  id: idSchema,
  kind: evidenceKindSchema,
  certainty: certaintySchema,
  excerpt: z.string().min(1).max(2_000).optional(),
  timestamp: timestampRangeSchema.optional(),
  videoAssetId: idSchema.optional(),
});
export type EvidenceReference = z.infer<typeof evidenceReferenceSchema>;

/** A model observation associated with this recipe's video. */
export const visualObservationSchema = z.object({
  id: idSchema,
  videoAssetId: idSchema,
  description: z.string().min(1),
  startSeconds: z.number().nonnegative().optional(),
  endSeconds: z.number().nonnegative().optional(),
  confidence: z.number().min(0).max(1).optional(),
});
export type VisualObservation = z.infer<typeof visualObservationSchema>;

/**
 * Text is canonical for household quantities. Numeric values are deliberately
 * absent: a conversion, if ever added, must be a separately attributed AI suggestion.
 */
export const quantitySchema = z.object({
  displayText: z.string().min(1).max(300),
  originalSpokenText: z.string().min(1).max(300).optional(),
  source: evidenceKindSchema,
  certainty: certaintySchema,
  evidenceIds: z.array(idSchema).default([]),
});
export type Quantity = z.infer<typeof quantitySchema>;

export const quantitySuggestionSchema = z.object({
  displayText: z.string().min(1).max(300),
  rationale: z.string().min(1).max(1_000),
  certainty: certaintySchema,
  evidenceIds: z.array(idSchema).default([]),
});
export type QuantitySuggestion = z.infer<typeof quantitySuggestionSchema>;

export const ingredientSchema = z.object({
  id: idSchema.optional(),
  position: z.number().int().positive(),
  name: z.string().min(1).max(200),
  preparationNote: z.string().max(1_000).optional(),
  quantity: quantitySchema.optional(),
  aiQuantitySuggestion: quantitySuggestionSchema.optional(),
  evidenceIds: z.array(idSchema).default([]),
});
export type Ingredient = z.infer<typeof ingredientSchema>;

export const instructionSchema = z.object({
  id: idSchema.optional(),
  position: z.number().int().positive(),
  text: z.string().min(1).max(8_000),
  tip: z.string().max(2_000).optional(),
  visualCue: z.string().max(2_000).optional(),
  timestamp: timestampRangeSchema.optional(),
  visualObservationIds: z.array(idSchema).default([]),
  evidenceIds: z.array(idSchema).default([]),
});
export type Instruction = z.infer<typeof instructionSchema>;

export const recipeLifecycleSchema = z.enum([
  "candidate",
  "in_review",
  "approved",
  "archived",
]);
export type RecipeLifecycle = z.infer<typeof recipeLifecycleSchema>;

export const contributorSchema = z.object({
  id: idSchema,
  ownerUserId: idSchema,
  displayName: z.string().min(1).max(160),
  relationshipLabel: z.string().max(120).optional(),
  description: z.string().max(2_000).optional(),
  profileImageAssetId: idSchema.optional(),
  archivedAt: z.string().datetime().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type Contributor = z.infer<typeof contributorSchema>;

export const collectionSchema = z.object({
  id: idSchema,
  ownerUserId: idSchema,
  name: z.string().min(1).max(160),
  description: z.string().max(2_000).optional(),
  coverImageAssetId: idSchema.optional(),
  recipeIds: z.array(idSchema).optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type Collection = z.infer<typeof collectionSchema>;

export const videoAssetKindSchema = z.enum([
  "original_video",
  "blurred_frame",
  "audio_extract",
  "visual_checkpoint",
  "generated_clip",
]);
export type VideoAssetKind = z.infer<typeof videoAssetKindSchema>;

/** Storage keys are intentionally server-only and omitted from this public contract. */
export const mediaAssetSchema = z.object({
  id: idSchema,
  ownerUserId: idSchema,
  kind: videoAssetKindSchema,
  mimeType: z.string().min(1).max(120),
  byteSize: z.number().int().nonnegative(),
  durationSeconds: z.number().positive().optional(),
  createdAt: z.string().datetime(),
});
export type MediaAsset = z.infer<typeof mediaAssetSchema>;

export const recipeLabelSchema = z.string().trim().min(1).max(80).refine((value) => !value.includes("\0"), "Invalid label");
export const recipeLabelsSchema = z.array(recipeLabelSchema).max(20).refine((labels) => new Set(labels.map((label) => label.toLowerCase())).size === labels.length, "Labels must be unique");

/** A contributor-specific preparation; never a merged, inferred family recipe. */
export const recipeVersionSchema = z.object({
  id: idSchema,
  ownerUserId: idSchema,
  dishFamilyId: idSchema.optional(),
  contributorId: idSchema.optional(),
  title: z.string().min(1).max(200),
  labels: recipeLabelsSchema.optional(),
  description: z.string().max(5_000).optional(),
  lifecycle: recipeLifecycleSchema,
  preparationDurationText: z.string().max(300).optional(),
  cookingDurationText: z.string().max(300).optional(),
  originalVideoAssetId: idSchema.optional(),
  ingredients: z.array(ingredientSchema),
  instructions: z.array(instructionSchema),
  /** Evidence and observations belonging to this recipe, without media keys. */
  evidence: z.array(evidenceReferenceSchema).optional(),
  visualObservations: z.array(visualObservationSchema).optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type RecipeVersion = z.infer<typeof recipeVersionSchema>;
