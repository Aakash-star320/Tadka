import { z } from "zod";
import {
  idSchema,
  ingredientSchema,
  instructionSchema,
  recipeVersionSchema,
  contributorSchema,
  collectionSchema,
  recipeLabelsSchema,
} from "./domain.js";

export const pageQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});
export type PageQuery = z.infer<typeof pageQuerySchema>;

/** Optional lightweight list mode; the default recipe list remains unchanged. */
export const recipeListQuerySchema = pageQuerySchema.extend({
  view: z.enum(["full", "summary", "labels"]).default("full"),
  source: z.literal("internet").optional(),
  contributorId: idSchema.optional(),
}).refine((query) => !(query.source && query.contributorId), "Choose one source filter");
export type RecipeListQuery = z.infer<typeof recipeListQuerySchema>;
export const recipeSummarySchema = recipeVersionSchema.pick({ id: true, title: true, description: true, contributorId: true, lifecycle: true, updatedAt: true, labels: true });
export type RecipeSummary = z.infer<typeof recipeSummarySchema>;

export const apiErrorSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  details: z.unknown().optional(),
  requestId: z.string().optional(),
});
export type ApiError = z.infer<typeof apiErrorSchema>;

export interface ApiSuccess<T> {
  success: true;
  data: T;
  meta?: { page: number; pageSize: number; total: number };
}

export interface ApiFailure {
  success: false;
  error: ApiError;
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

export const createRecipeSchema = z.object({
  title: z.string().min(1).max(200),
  labels: recipeLabelsSchema.optional(),
  description: z.string().max(5_000).optional(),
  contributorId: idSchema.optional(),
  dishFamilyId: idSchema.optional(),
  collectionIds: z.array(idSchema).max(20).default([]),
  preparationDurationText: z.string().max(300).optional(),
  cookingDurationText: z.string().max(300).optional(),
  originalVideoAssetId: idSchema.optional(),
  ingredients: z.array(ingredientSchema.omit({ id: true })).default([]),
  instructions: z.array(instructionSchema.omit({ id: true })).default([]),
});
export type CreateRecipeInput = z.infer<typeof createRecipeSchema>;

/** PUT replaces user-editable recipe content only; media and provenance survive unless explicitly changed. */
export const updateRecipeSchema = createRecipeSchema.partial().extend({
  ingredients: z.array(ingredientSchema).optional(),
  instructions: z.array(instructionSchema).optional(),
});
export type UpdateRecipeInput = z.infer<typeof updateRecipeSchema>;

export const recipeSearchQuerySchema = pageQuerySchema.extend({
  q: z.string().trim().min(1).max(120),
  contributorId: idSchema.optional(),
  collectionId: idSchema.optional(),
  sort: z.enum(["updatedAt", "createdAt", "title"]).default("updatedAt"),
  direction: z.enum(["asc", "desc"]).default("desc"),
});
export type RecipeSearchQuery = z.infer<typeof recipeSearchQuerySchema>;

export const createContributorSchema = z.object({
  displayName: z.string().trim().min(1).max(160),
  relationshipLabel: z.string().trim().max(120).optional(),
  description: z.string().trim().max(2_000).optional(),
  profileImageAssetId: idSchema.optional(),
});
export type CreateContributorInput = z.infer<typeof createContributorSchema>;
export const updateContributorSchema = createContributorSchema.partial();
export type UpdateContributorInput = z.infer<typeof updateContributorSchema>;

export const createCollectionSchema = z.object({
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().max(2_000).optional(),
  coverImageAssetId: idSchema.optional(),
});
export type CreateCollectionInput = z.infer<typeof createCollectionSchema>;
export const updateCollectionSchema = createCollectionSchema.partial();
export type UpdateCollectionInput = z.infer<typeof updateCollectionSchema>;

export const addRecipeToCollectionSchema = z.object({ recipeId: idSchema });
export type AddRecipeToCollectionInput = z.infer<typeof addRecipeToCollectionSchema>;

export const recipeDetailSchema = recipeVersionSchema;
export type RecipeDetail = z.infer<typeof recipeDetailSchema>;
export type ContributorDetail = z.infer<typeof contributorSchema>;
export type CollectionDetail = z.infer<typeof collectionSchema>;

export const createUploadIntentSchema = z.object({
  filename: z.string().trim().min(1).max(255),
  contentType: z.string().regex(/^video\//, "A video content type is required"),
  byteSize: z.number().int().positive().max(2_000_000_000),
});
export type CreateUploadIntentInput = z.infer<typeof createUploadIntentSchema>;

export const uploadIntentResponseSchema = z.object({
  assetId: idSchema,
  uploadUrl: z.string().url(),
  requiredHeaders: z.record(z.string()),
  expiresAt: z.string().datetime(),
});
export type UploadIntentResponse = z.infer<typeof uploadIntentResponseSchema>;
