CREATE TABLE "recipe_labels" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "owner_user_id" varchar(255) NOT NULL REFERENCES "users"("id"),
  "name" varchar(80) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "recipe_labels_owner_name_unique" ON "recipe_labels" ("owner_user_id", lower("name"));
--> statement-breakpoint
ALTER TABLE "recipe_versions" ADD COLUMN "labels" text[] DEFAULT '{}'::text[] NOT NULL;
--> statement-breakpoint
ALTER TABLE "processing_jobs" ADD COLUMN "labels" text[] DEFAULT '{}'::text[] NOT NULL;
