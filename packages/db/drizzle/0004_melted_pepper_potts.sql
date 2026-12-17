CREATE TABLE "ingredient_evidence_links" (
	"ingredient_id" uuid NOT NULL,
	"evidence_id" uuid NOT NULL,
	"role" varchar(20) NOT NULL,
	CONSTRAINT "ingredient_evidence_links_ingredient_id_evidence_id_role_pk" PRIMARY KEY("ingredient_id","evidence_id","role"),
	CONSTRAINT "ingredient_evidence_role_check" CHECK ("ingredient_evidence_links"."role" IN ('ingredient', 'quantity', 'suggestion'))
);
--> statement-breakpoint
CREATE TABLE "instruction_evidence_links" (
	"instruction_id" uuid NOT NULL,
	"evidence_id" uuid NOT NULL,
	CONSTRAINT "instruction_evidence_links_instruction_id_evidence_id_pk" PRIMARY KEY("instruction_id","evidence_id")
);
--> statement-breakpoint
CREATE TABLE "instruction_observation_links" (
	"instruction_id" uuid NOT NULL,
	"observation_id" uuid NOT NULL,
	CONSTRAINT "instruction_observation_links_instruction_id_observation_id_pk" PRIMARY KEY("instruction_id","observation_id")
);
--> statement-breakpoint
ALTER TABLE "ingredient_evidence_links" ADD CONSTRAINT "ingredient_evidence_links_ingredient_id_ingredients_id_fk" FOREIGN KEY ("ingredient_id") REFERENCES "public"."ingredients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ingredient_evidence_links" ADD CONSTRAINT "ingredient_evidence_links_evidence_id_evidence_items_id_fk" FOREIGN KEY ("evidence_id") REFERENCES "public"."evidence_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instruction_evidence_links" ADD CONSTRAINT "instruction_evidence_links_instruction_id_instructions_id_fk" FOREIGN KEY ("instruction_id") REFERENCES "public"."instructions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instruction_evidence_links" ADD CONSTRAINT "instruction_evidence_links_evidence_id_evidence_items_id_fk" FOREIGN KEY ("evidence_id") REFERENCES "public"."evidence_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instruction_observation_links" ADD CONSTRAINT "instruction_observation_links_instruction_id_instructions_id_fk" FOREIGN KEY ("instruction_id") REFERENCES "public"."instructions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instruction_observation_links" ADD CONSTRAINT "instruction_observation_links_observation_id_visual_observations_id_fk" FOREIGN KEY ("observation_id") REFERENCES "public"."visual_observations"("id") ON DELETE no action ON UPDATE no action;