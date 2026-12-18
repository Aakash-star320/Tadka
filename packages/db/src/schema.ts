import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const id = (name: string) => uuid(name).defaultRandom().primaryKey();
const createdAt = timestamp("created_at", { withTimezone: true }).defaultNow().notNull();
const updatedAt = timestamp("updated_at", { withTimezone: true }).defaultNow().notNull();

export const recipeLifecycle = pgEnum("recipe_lifecycle", ["candidate", "in_review", "approved", "archived"]);
export const processingStatus = pgEnum("processing_status", ["uploaded", "queued", "preprocessing", "transcribing", "analyzing", "generating_candidate", "candidate_ready", "failed"]);
export const mediaKind = pgEnum("media_kind", ["original_video", "blurred_frame", "audio_extract", "visual_checkpoint", "generated_clip"]);
export const evidenceKind = pgEnum("evidence_kind", ["contributor_speech", "visual_observation", "ai_inference", "user_edit", "general_cooking_advice"]);
export const certainty = pgEnum("certainty", ["confirmed", "probable", "uncertain"]);

/** Mirrors the selected auth provider's immutable subject ID. */
export const users = pgTable("users", {
  /** Immutable opaque subject issued by the configured identity provider. */
  id: varchar("id", { length: 255 }).primaryKey(),
  email: varchar("email", { length: 320 }),
  createdAt,
  updatedAt,
});

export const contributors = pgTable("contributors", {
  id: id("id"),
  ownerUserId: varchar("owner_user_id", { length: 255 }).notNull().references(() => users.id),
  displayName: varchar("display_name", { length: 160 }).notNull(),
  relationshipLabel: varchar("relationship_label", { length: 120 }),
  description: text("description"),
  profileImageAssetId: uuid("profile_image_asset_id"),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  createdAt,
  updatedAt,
}, (table) => [index("contributors_owner_idx").on(table.ownerUserId)]);

export const dishFamilies = pgTable("dish_families", {
  id: id("id"),
  ownerUserId: varchar("owner_user_id", { length: 255 }).notNull().references(() => users.id),
  canonicalName: varchar("canonical_name", { length: 200 }).notNull(),
  createdAt,
  updatedAt,
}, (table) => [index("dish_families_owner_name_idx").on(table.ownerUserId, table.canonicalName)]);

/** Reusable user-created labels; labels on recipes remain specific to each version. */
export const recipeLabels = pgTable("recipe_labels", {
  id: id("id"),
  ownerUserId: varchar("owner_user_id", { length: 255 }).notNull().references(() => users.id),
  name: varchar("name", { length: 80 }).notNull(),
  createdAt,
}, (table) => [uniqueIndex("recipe_labels_owner_name_unique").on(table.ownerUserId, sql`lower(${table.name})`)]);

export const mediaAssets = pgTable("media_assets", {
  id: id("id"),
  ownerUserId: varchar("owner_user_id", { length: 255 }).notNull().references(() => users.id),
  kind: mediaKind("kind").notNull(),
  /** Server-only S3 object key: never expose this column to HTTP clients. */
  storageKey: varchar("storage_key", { length: 1_024 }).notNull().unique(),
  mimeType: varchar("mime_type", { length: 120 }).notNull(),
  byteSize: integer("byte_size").notNull(),
  durationSeconds: real("duration_seconds"),
  sourceAssetId: uuid("source_asset_id"),
  /** Marked only after the owner confirms a verified private upload. */
  uploadCompletedAt: timestamp("upload_completed_at", { withTimezone: true }),
  createdAt,
}, (table) => [index("media_assets_owner_kind_idx").on(table.ownerUserId, table.kind)]);

export const recipeVersions = pgTable("recipe_versions", {
  id: id("id"),
  ownerUserId: varchar("owner_user_id", { length: 255 }).notNull().references(() => users.id),
  dishFamilyId: uuid("dish_family_id").references(() => dishFamilies.id),
  contributorId: uuid("contributor_id").references(() => contributors.id),
  title: varchar("title", { length: 200 }).notNull(),
  description: text("description"),
  lifecycle: recipeLifecycle("lifecycle").default("candidate").notNull(),
  preparationDurationText: varchar("preparation_duration_text", { length: 300 }),
  cookingDurationText: varchar("cooking_duration_text", { length: 300 }),
  originalVideoAssetId: uuid("original_video_asset_id").references(() => mediaAssets.id),
  labels: text("labels").array().notNull().default(sql`'{}'::text[]`),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  createdAt,
  updatedAt,
}, (table) => [
  index("recipe_versions_owner_updated_idx").on(table.ownerUserId, table.updatedAt),
  index("recipe_versions_contributor_idx").on(table.contributorId),
]);

export const collections = pgTable("collections", {
  id: id("id"),
  ownerUserId: varchar("owner_user_id", { length: 255 }).notNull().references(() => users.id),
  name: varchar("name", { length: 160 }).notNull(),
  description: text("description"),
  coverImageAssetId: uuid("cover_image_asset_id").references(() => mediaAssets.id),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  createdAt,
  updatedAt,
}, (table) => [uniqueIndex("collections_owner_name_unique").on(table.ownerUserId, table.name)]);

export const collectionRecipeVersions = pgTable("collection_recipe_versions", {
  collectionId: uuid("collection_id").notNull().references(() => collections.id),
  recipeVersionId: uuid("recipe_version_id").notNull().references(() => recipeVersions.id),
  createdAt,
}, (table) => [primaryKey({ columns: [table.collectionId, table.recipeVersionId] })]);

export const ingredients = pgTable("ingredients", {
  id: id("id"),
  recipeVersionId: uuid("recipe_version_id").notNull().references(() => recipeVersions.id),
  position: integer("position").notNull(),
  name: varchar("name", { length: 200 }).notNull(),
  preparationNote: text("preparation_note"),
  quantityDisplayText: varchar("quantity_display_text", { length: 300 }),
  quantityOriginalSpokenText: varchar("quantity_original_spoken_text", { length: 300 }),
  quantitySource: evidenceKind("quantity_source"),
  quantityCertainty: certainty("quantity_certainty"),
  aiQuantitySuggestion: jsonb("ai_quantity_suggestion"),
  createdAt,
  updatedAt,
}, (table) => [uniqueIndex("ingredients_recipe_position_unique").on(table.recipeVersionId, table.position)]);

export const instructions = pgTable("instructions", {
  id: id("id"),
  recipeVersionId: uuid("recipe_version_id").notNull().references(() => recipeVersions.id),
  position: integer("position").notNull(),
  text: text("text").notNull(),
  tip: text("tip"),
  visualCue: text("visual_cue"),
  startSeconds: real("start_seconds"),
  endSeconds: real("end_seconds"),
  timestampCertainty: certainty("timestamp_certainty"),
  checkpointAssetId: uuid("checkpoint_asset_id").references(() => mediaAssets.id),
  createdAt,
  updatedAt,
}, (table) => [uniqueIndex("instructions_recipe_position_unique").on(table.recipeVersionId, table.position)]);

export const transcriptSegments = pgTable("transcript_segments", {
  id: id("id"),
  videoAssetId: uuid("video_asset_id").notNull().references(() => mediaAssets.id),
  startSeconds: real("start_seconds").notNull(),
  endSeconds: real("end_seconds").notNull(),
  text: text("text").notNull(),
  language: varchar("language", { length: 40 }),
  createdAt,
});

export const visualObservations = pgTable("visual_observations", {
  id: id("id"),
  videoAssetId: uuid("video_asset_id").notNull().references(() => mediaAssets.id),
  frameAssetId: uuid("frame_asset_id").references(() => mediaAssets.id),
  startSeconds: real("start_seconds"),
  endSeconds: real("end_seconds"),
  description: text("description").notNull(),
  confidence: real("confidence"),
  createdAt,
});

export const evidenceItems = pgTable("evidence_items", {
  id: id("id"),
  recipeVersionId: uuid("recipe_version_id").notNull().references(() => recipeVersions.id),
  kind: evidenceKind("kind").notNull(),
  certainty: certainty("certainty").notNull(),
  excerpt: text("excerpt"),
  videoAssetId: uuid("video_asset_id").references(() => mediaAssets.id),
  startSeconds: real("start_seconds"),
  endSeconds: real("end_seconds"),
  createdAt,
});

/** Each role keeps the kind of supported ingredient claim separate. */
export const ingredientEvidenceLinks = pgTable("ingredient_evidence_links", {
  ingredientId: uuid("ingredient_id").notNull().references(() => ingredients.id),
  evidenceId: uuid("evidence_id").notNull().references(() => evidenceItems.id),
  role: varchar("role", { length: 20 }).notNull(),
}, (table) => [
  primaryKey({ columns: [table.ingredientId, table.evidenceId, table.role] }),
  check("ingredient_evidence_role_check", sql`${table.role} IN ('ingredient', 'quantity', 'suggestion')`),
]);

export const instructionEvidenceLinks = pgTable("instruction_evidence_links", {
  instructionId: uuid("instruction_id").notNull().references(() => instructions.id),
  evidenceId: uuid("evidence_id").notNull().references(() => evidenceItems.id),
}, (table) => [primaryKey({ columns: [table.instructionId, table.evidenceId] })]);

export const instructionObservationLinks = pgTable("instruction_observation_links", {
  instructionId: uuid("instruction_id").notNull().references(() => instructions.id),
  observationId: uuid("observation_id").notNull().references(() => visualObservations.id),
}, (table) => [primaryKey({ columns: [table.instructionId, table.observationId] })]);

export const processingJobs = pgTable("processing_jobs", {
  id: id("id"),
  ownerUserId: varchar("owner_user_id", { length: 255 }).notNull().references(() => users.id),
  sourceVideoAssetId: uuid("source_video_asset_id").notNull().references(() => mediaAssets.id),
  /** Nullable for legacy jobs; new candidate jobs require an owner-scoped contributor. */
  contributorId: uuid("contributor_id").references(() => contributors.id),
  sourceKind: varchar("source_kind", { length: 20 }),
  labels: text("labels").array().notNull().default(sql`'{}'::text[]`),
  status: processingStatus("status").default("uploaded").notNull(),
  progressPercent: integer("progress_percent").default(0).notNull(),
  recipeCandidateId: uuid("recipe_candidate_id").references(() => recipeVersions.id),
  failureCode: varchar("failure_code", { length: 100 }),
  failureMessage: varchar("failure_message", { length: 1_000 }),
  createdAt,
  updatedAt,
}, (table) => [
  index("processing_jobs_owner_status_idx").on(table.ownerUserId, table.status),
  uniqueIndex("processing_jobs_active_asset_unique").on(table.sourceVideoAssetId)
    .where(sql`${table.status} IN ('queued', 'preprocessing', 'transcribing', 'analyzing', 'generating_candidate')`),
]);

export const generatedClips = pgTable("generated_clips", {
  id: id("id"),
  ownerUserId: varchar("owner_user_id", { length: 255 }).notNull().references(() => users.id),
  sourceVideoAssetId: uuid("source_video_asset_id").notNull().references(() => mediaAssets.id),
  clipAssetId: uuid("clip_asset_id").notNull().references(() => mediaAssets.id),
  startSeconds: real("start_seconds").notNull(),
  endSeconds: real("end_seconds").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  createdAt,
});
