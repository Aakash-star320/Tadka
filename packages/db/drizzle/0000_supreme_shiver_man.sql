CREATE TYPE "public"."certainty" AS ENUM('confirmed', 'probable', 'uncertain');--> statement-breakpoint
CREATE TYPE "public"."evidence_kind" AS ENUM('contributor_speech', 'visual_observation', 'ai_inference', 'user_edit', 'general_cooking_advice');--> statement-breakpoint
CREATE TYPE "public"."media_kind" AS ENUM('original_video', 'blurred_frame', 'audio_extract', 'visual_checkpoint', 'generated_clip');--> statement-breakpoint
CREATE TYPE "public"."processing_status" AS ENUM('uploaded', 'queued', 'preprocessing', 'transcribing', 'analyzing', 'generating_candidate', 'candidate_ready', 'failed');--> statement-breakpoint
CREATE TYPE "public"."recipe_lifecycle" AS ENUM('candidate', 'in_review', 'approved', 'archived');--> statement-breakpoint
CREATE TABLE "collection_recipe_versions" (
	"collection_id" uuid NOT NULL,
	"recipe_version_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "collection_recipe_versions_collection_id_recipe_version_id_pk" PRIMARY KEY("collection_id","recipe_version_id")
);
--> statement-breakpoint
CREATE TABLE "collections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_user_id" varchar(255) NOT NULL,
	"name" varchar(160) NOT NULL,
	"description" text,
	"cover_image_asset_id" uuid,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contributors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_user_id" varchar(255) NOT NULL,
	"display_name" varchar(160) NOT NULL,
	"relationship_label" varchar(120),
	"description" text,
	"profile_image_asset_id" uuid,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dish_families" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_user_id" varchar(255) NOT NULL,
	"canonical_name" varchar(200) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "evidence_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recipe_version_id" uuid NOT NULL,
	"kind" "evidence_kind" NOT NULL,
	"certainty" "certainty" NOT NULL,
	"excerpt" text,
	"video_asset_id" uuid,
	"start_seconds" real,
	"end_seconds" real,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "generated_clips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_user_id" varchar(255) NOT NULL,
	"source_video_asset_id" uuid NOT NULL,
	"clip_asset_id" uuid NOT NULL,
	"start_seconds" real NOT NULL,
	"end_seconds" real NOT NULL,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ingredients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recipe_version_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"name" varchar(200) NOT NULL,
	"preparation_note" text,
	"quantity_display_text" varchar(300),
	"quantity_original_spoken_text" varchar(300),
	"quantity_source" "evidence_kind",
	"quantity_certainty" "certainty",
	"ai_quantity_suggestion" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "instructions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recipe_version_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"text" text NOT NULL,
	"tip" text,
	"visual_cue" text,
	"start_seconds" real,
	"end_seconds" real,
	"timestamp_certainty" "certainty",
	"checkpoint_asset_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "media_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_user_id" varchar(255) NOT NULL,
	"kind" "media_kind" NOT NULL,
	"storage_key" varchar(1024) NOT NULL,
	"mime_type" varchar(120) NOT NULL,
	"byte_size" integer NOT NULL,
	"duration_seconds" real,
	"source_asset_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_assets_storage_key_unique" UNIQUE("storage_key")
);
--> statement-breakpoint
CREATE TABLE "processing_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_user_id" varchar(255) NOT NULL,
	"source_video_asset_id" uuid NOT NULL,
	"status" "processing_status" DEFAULT 'uploaded' NOT NULL,
	"progress_percent" integer DEFAULT 0 NOT NULL,
	"recipe_candidate_id" uuid,
	"failure_code" varchar(100),
	"failure_message" varchar(1000),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recipe_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_user_id" varchar(255) NOT NULL,
	"dish_family_id" uuid,
	"contributor_id" uuid,
	"title" varchar(200) NOT NULL,
	"description" text,
	"lifecycle" "recipe_lifecycle" DEFAULT 'candidate' NOT NULL,
	"preparation_duration_text" varchar(300),
	"cooking_duration_text" varchar(300),
	"original_video_asset_id" uuid,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transcript_segments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"video_asset_id" uuid NOT NULL,
	"start_seconds" real NOT NULL,
	"end_seconds" real NOT NULL,
	"text" text NOT NULL,
	"language" varchar(40),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" varchar(255) PRIMARY KEY NOT NULL,
	"email" varchar(320),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "visual_observations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"video_asset_id" uuid NOT NULL,
	"frame_asset_id" uuid,
	"start_seconds" real,
	"end_seconds" real,
	"description" text NOT NULL,
	"confidence" real,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "collection_recipe_versions" ADD CONSTRAINT "collection_recipe_versions_collection_id_collections_id_fk" FOREIGN KEY ("collection_id") REFERENCES "public"."collections"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_recipe_versions" ADD CONSTRAINT "collection_recipe_versions_recipe_version_id_recipe_versions_id_fk" FOREIGN KEY ("recipe_version_id") REFERENCES "public"."recipe_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collections" ADD CONSTRAINT "collections_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collections" ADD CONSTRAINT "collections_cover_image_asset_id_media_assets_id_fk" FOREIGN KEY ("cover_image_asset_id") REFERENCES "public"."media_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contributors" ADD CONSTRAINT "contributors_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dish_families" ADD CONSTRAINT "dish_families_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_items" ADD CONSTRAINT "evidence_items_recipe_version_id_recipe_versions_id_fk" FOREIGN KEY ("recipe_version_id") REFERENCES "public"."recipe_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_items" ADD CONSTRAINT "evidence_items_video_asset_id_media_assets_id_fk" FOREIGN KEY ("video_asset_id") REFERENCES "public"."media_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "generated_clips" ADD CONSTRAINT "generated_clips_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "generated_clips" ADD CONSTRAINT "generated_clips_source_video_asset_id_media_assets_id_fk" FOREIGN KEY ("source_video_asset_id") REFERENCES "public"."media_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "generated_clips" ADD CONSTRAINT "generated_clips_clip_asset_id_media_assets_id_fk" FOREIGN KEY ("clip_asset_id") REFERENCES "public"."media_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ingredients" ADD CONSTRAINT "ingredients_recipe_version_id_recipe_versions_id_fk" FOREIGN KEY ("recipe_version_id") REFERENCES "public"."recipe_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instructions" ADD CONSTRAINT "instructions_recipe_version_id_recipe_versions_id_fk" FOREIGN KEY ("recipe_version_id") REFERENCES "public"."recipe_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instructions" ADD CONSTRAINT "instructions_checkpoint_asset_id_media_assets_id_fk" FOREIGN KEY ("checkpoint_asset_id") REFERENCES "public"."media_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "processing_jobs" ADD CONSTRAINT "processing_jobs_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "processing_jobs" ADD CONSTRAINT "processing_jobs_source_video_asset_id_media_assets_id_fk" FOREIGN KEY ("source_video_asset_id") REFERENCES "public"."media_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "processing_jobs" ADD CONSTRAINT "processing_jobs_recipe_candidate_id_recipe_versions_id_fk" FOREIGN KEY ("recipe_candidate_id") REFERENCES "public"."recipe_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_versions" ADD CONSTRAINT "recipe_versions_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_versions" ADD CONSTRAINT "recipe_versions_dish_family_id_dish_families_id_fk" FOREIGN KEY ("dish_family_id") REFERENCES "public"."dish_families"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_versions" ADD CONSTRAINT "recipe_versions_contributor_id_contributors_id_fk" FOREIGN KEY ("contributor_id") REFERENCES "public"."contributors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_versions" ADD CONSTRAINT "recipe_versions_original_video_asset_id_media_assets_id_fk" FOREIGN KEY ("original_video_asset_id") REFERENCES "public"."media_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transcript_segments" ADD CONSTRAINT "transcript_segments_video_asset_id_media_assets_id_fk" FOREIGN KEY ("video_asset_id") REFERENCES "public"."media_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visual_observations" ADD CONSTRAINT "visual_observations_video_asset_id_media_assets_id_fk" FOREIGN KEY ("video_asset_id") REFERENCES "public"."media_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visual_observations" ADD CONSTRAINT "visual_observations_frame_asset_id_media_assets_id_fk" FOREIGN KEY ("frame_asset_id") REFERENCES "public"."media_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "collections_owner_name_unique" ON "collections" USING btree ("owner_user_id","name");--> statement-breakpoint
CREATE INDEX "contributors_owner_idx" ON "contributors" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "dish_families_owner_name_idx" ON "dish_families" USING btree ("owner_user_id","canonical_name");--> statement-breakpoint
CREATE UNIQUE INDEX "ingredients_recipe_position_unique" ON "ingredients" USING btree ("recipe_version_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "instructions_recipe_position_unique" ON "instructions" USING btree ("recipe_version_id","position");--> statement-breakpoint
CREATE INDEX "media_assets_owner_kind_idx" ON "media_assets" USING btree ("owner_user_id","kind");--> statement-breakpoint
CREATE INDEX "processing_jobs_owner_status_idx" ON "processing_jobs" USING btree ("owner_user_id","status");--> statement-breakpoint
CREATE INDEX "recipe_versions_owner_updated_idx" ON "recipe_versions" USING btree ("owner_user_id","updated_at");--> statement-breakpoint
CREATE INDEX "recipe_versions_contributor_idx" ON "recipe_versions" USING btree ("contributor_id");