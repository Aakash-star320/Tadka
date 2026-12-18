import {
  RepositoryError,
  type AuthContext,
  type CreateRecipeInput,
  type Id,
  type Ingredient,
  type Instruction,
  type PageQuery,
  type RecipeRepository,
  type RecipeSearchQuery,
  type RecipeListQuery,
  type RecipeVersion,
  type UpdateRecipeInput,
} from "@tadka/contracts";
import {
  collectionRecipeVersions,
  collections,
  contributors,
  dishFamilies,
  evidenceItems,
  ingredients,
  ingredientEvidenceLinks,
  instructionEvidenceLinks,
  instructionObservationLinks,
  instructions,
  recipeVersions,
  recipeLabels,
  visualObservations,
} from "@tadka/db";
import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  ilike,
  inArray,
  isNull,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { MissingResourceError } from "../errors.js";
import {
  ensureOwner,
  registerLabels,
  findOwnedAsset,
  hasChanges,
  pageOffset,
  type Database,
} from "./database.js";
import { replaceIngredients, replaceInstructions } from "./recipe.content.js";

type RecipeRow = typeof recipeVersions.$inferSelect;

function toIngredient(row: typeof ingredients.$inferSelect): Ingredient {
  const { quantityDisplayText, quantitySource, quantityCertainty } = row;
  return {
    id: row.id,
    position: row.position,
    name: row.name,
    preparationNote: row.preparationNote ?? undefined,
    quantity:
      quantityDisplayText && quantitySource && quantityCertainty
        ? {
            displayText: quantityDisplayText,
            originalSpokenText: row.quantityOriginalSpokenText ?? undefined,
            source: quantitySource,
            certainty: quantityCertainty,
            evidenceIds: [],
          }
        : undefined,
    aiQuantitySuggestion:
      (row.aiQuantitySuggestion as Ingredient["aiQuantitySuggestion"] | null) ??
      undefined,
    evidenceIds: [],
  };
}

function toInstruction(row: typeof instructions.$inferSelect): Instruction {
  const { startSeconds, endSeconds, timestampCertainty } = row;
  return {
    id: row.id,
    position: row.position,
    text: row.text,
    tip: row.tip ?? undefined,
    visualCue: row.visualCue ?? undefined,
    // Only report a timestamp that is fully recorded; never fill in the gaps.
    timestamp:
      startSeconds !== null && endSeconds !== null && timestampCertainty
        ? { startSeconds, endSeconds, certainty: timestampCertainty }
        : undefined,
    visualObservationIds: [],
    evidenceIds: [],
  };
}

const active = (auth: AuthContext) =>
  and(
    eq(recipeVersions.ownerUserId, auth.userId),
    isNull(recipeVersions.archivedAt),
  )!;

/** Treats %, _ and \ in user input as literal characters. */
const containsPattern = (text: string) =>
  `%${text.replace(/[\\%_]/g, "\\$&")}%`;

export class DrizzleRecipeRepository implements RecipeRepository {
  public constructor(private readonly db: Database) {}

  public async create(auth: AuthContext, input: CreateRecipeInput) {
    return this.db.transaction(async (tx) => {
      await ensureOwner(tx, auth);
      const {
        collectionIds,
        ingredients: items,
        instructions: steps,
        ...fields
      } = input;
      await this.assertReferences(tx, auth, input);
      if (fields.labels) fields.labels = await registerLabels(tx, auth, fields.labels);
      const [row] = await tx
        .insert(recipeVersions)
        .values({ ...fields, ownerUserId: auth.userId })
        .returning();
      await replaceIngredients(tx, row!.id, items);
      await replaceInstructions(tx, row!.id, steps);
      await this.setCollections(tx, auth, row!.id, collectionIds);
      const [recipe] = await this.hydrate(tx, [row!]);
      return recipe!;
    });
  }

  public async findById(auth: AuthContext, recipeId: Id) {
    const rows = await this.db
      .select()
      .from(recipeVersions)
      .where(and(active(auth), eq(recipeVersions.id, recipeId)));
    const [recipe] = await this.hydrate(this.db, rows);
    return recipe ?? null;
  }

  public async list(auth: AuthContext, query: PageQuery) {
    return this.page(active(auth), [desc(recipeVersions.updatedAt)], query);
  }

  public async listLabels(auth: AuthContext) {
    const rows = await this.db.select({ name: recipeLabels.name }).from(recipeLabels).where(eq(recipeLabels.ownerUserId, auth.userId)).orderBy(asc(recipeLabels.name));
    return rows.map((row) => row.name);
  }

  public async listSummaries(auth: AuthContext, query: RecipeListQuery) {
    const where = and(active(auth), query.source === "internet" ? eq(recipeVersions.description, "Source: Internet") : undefined,
      query.contributorId ? eq(recipeVersions.contributorId, query.contributorId) : undefined)!;
    const [rows, totals] = await Promise.all([
      this.db.select({ id: recipeVersions.id, title: recipeVersions.title, description: recipeVersions.description,
        contributorId: recipeVersions.contributorId, lifecycle: recipeVersions.lifecycle, updatedAt: recipeVersions.updatedAt, labels: recipeVersions.labels })
        .from(recipeVersions).where(where).orderBy(desc(recipeVersions.updatedAt), asc(recipeVersions.id))
        .limit(query.pageSize).offset(pageOffset(query)),
      this.db.select({ value: count() }).from(recipeVersions).where(where),
    ]);
    return { items: rows.map((row) => ({ ...row, description: row.description ?? undefined,
      contributorId: row.contributorId ?? undefined, updatedAt: row.updatedAt.toISOString() })), total: totals[0]!.value };
  }

  public async search(auth: AuthContext, query: RecipeSearchQuery) {
    const db = this.db;
    const pattern = containsPattern(query.q);
    const one = sql`1`;

    const ownedCollectionLink = (condition: SQL) =>
      exists(
        db
          .select({ one })
          .from(collectionRecipeVersions)
          .innerJoin(
            collections,
            eq(collections.id, collectionRecipeVersions.collectionId),
          )
          .where(
            and(
              eq(collectionRecipeVersions.recipeVersionId, recipeVersions.id),
              eq(collections.ownerUserId, auth.userId),
              isNull(collections.archivedAt),
              condition,
            ),
          ),
      );

    const matches = or(
      ilike(recipeVersions.title, pattern),
      sql`EXISTS (SELECT 1 FROM unnest(${recipeVersions.labels}) AS recipe_label WHERE recipe_label ILIKE ${pattern})`,
      exists(
        db
          .select({ one })
          .from(ingredients)
          .where(
            and(
              eq(ingredients.recipeVersionId, recipeVersions.id),
              ilike(ingredients.name, pattern),
            ),
          ),
      ),
      // Archived contributors still match: the attribution is retained.
      exists(
        db
          .select({ one })
          .from(contributors)
          .where(
            and(
              eq(contributors.id, recipeVersions.contributorId),
              eq(contributors.ownerUserId, auth.userId),
              ilike(contributors.displayName, pattern),
            ),
          ),
      ),
      ownedCollectionLink(ilike(collections.name, pattern)),
    );

    const where = and(
      active(auth),
      matches,
      query.contributorId
        ? eq(recipeVersions.contributorId, query.contributorId)
        : undefined,
      query.collectionId
        ? ownedCollectionLink(eq(collections.id, query.collectionId))
        : undefined,
    )!;

    const column = {
      updatedAt: recipeVersions.updatedAt,
      createdAt: recipeVersions.createdAt,
      title: sql`lower(${recipeVersions.title})`,
    }[query.sort];
    const order = query.direction === "asc" ? asc(column) : desc(column);
    return this.page(where, [order], query);
  }

  public async update(
    auth: AuthContext,
    recipeId: Id,
    input: UpdateRecipeInput,
  ) {
    return this.db.transaction(async (tx) => {
      const current = await this.lock(tx, auth, recipeId);
      let row = current;
      if (hasChanges(input)) {
        const {
          collectionIds,
          ingredients: items,
          instructions: steps,
          ...fields
        } = input;
        await this.assertReferences(tx, auth, input, current);
        if (fields.labels) fields.labels = await registerLabels(tx, auth, fields.labels);
        // Only submitted columns change; media and evidence rows are never touched.
        [row = current] = await tx
          .update(recipeVersions)
          .set({ ...fields, updatedAt: new Date() })
          .where(and(active(auth), eq(recipeVersions.id, recipeId)))
          .returning();
        if (items) await replaceIngredients(tx, recipeId, items);
        if (steps) await replaceInstructions(tx, recipeId, steps);
        if (collectionIds)
          await this.setCollections(tx, auth, recipeId, collectionIds);
      }
      const [recipe] = await this.hydrate(tx, [row]);
      return recipe!;
    });
  }

  /** Part of the repository contract; no HTTP route is approved for it. */
  public async reorderInstructions(
    auth: AuthContext,
    recipeId: Id,
    idsInOrder: Id[],
  ) {
    await this.db.transaction(async (tx) => {
      await this.lock(tx, auth, recipeId);
      const rows = await tx
        .select({ id: instructions.id })
        .from(instructions)
        .where(eq(instructions.recipeVersionId, recipeId));
      const known = new Set(rows.map((row) => row.id));
      const submitted = new Set(idsInOrder);
      if (
        submitted.size !== idsInOrder.length ||
        submitted.size !== known.size ||
        !idsInOrder.every((id) => known.has(id))
      ) {
        throw new RepositoryError(
          "CONFLICT",
          "Reordering needs every instruction exactly once",
        );
      }
      await tx
        .update(instructions)
        .set({ position: sql`-${instructions.position}` })
        .where(eq(instructions.recipeVersionId, recipeId));
      for (const [index, id] of idsInOrder.entries()) {
        await tx
          .update(instructions)
          .set({ position: index + 1, updatedAt: new Date() })
          .where(
            and(
              eq(instructions.id, id),
              eq(instructions.recipeVersionId, recipeId),
            ),
          );
      }
      await tx
        .update(recipeVersions)
        .set({ updatedAt: new Date() })
        .where(and(active(auth), eq(recipeVersions.id, recipeId)));
    });
  }

  /** Soft delete: content, media, evidence and collection links are retained. */
  public async archive(auth: AuthContext, recipeId: Id) {
    const rows = await this.db
      .update(recipeVersions)
      .set({
        archivedAt: new Date(),
        lifecycle: "archived",
        updatedAt: new Date(),
      })
      .where(and(active(auth), eq(recipeVersions.id, recipeId)))
      .returning({ id: recipeVersions.id });
    if (!rows.length) throw new MissingResourceError("Recipe");
  }

  private async lock(tx: Database, auth: AuthContext, recipeId: Id) {
    const [row] = await tx
      .select()
      .from(recipeVersions)
      .where(and(active(auth), eq(recipeVersions.id, recipeId)))
      .for("update");
    if (!row) throw new MissingResourceError("Recipe");
    return row;
  }

  private async page(where: SQL, order: SQL[], query: PageQuery) {
    const [rows, totals] = await Promise.all([this.db
      .select()
      .from(recipeVersions)
      .where(where)
      .orderBy(...order, asc(recipeVersions.id))
      .limit(query.pageSize)
      .offset(pageOffset(query)), this.db
      .select({ value: count() })
      .from(recipeVersions)
      .where(where)]);
    return { items: await this.hydrate(this.db, rows), total: totals[0]!.value };
  }

  private async hydrate(
    db: Database,
    rows: RecipeRow[],
  ): Promise<RecipeVersion[]> {
    if (!rows.length) return [];
    const ids = rows.map((row) => row.id);
    // Pool-backed reads overlap; a transactional connection safely queues them.
    const [ingredientRows, instructionRows, evidenceRows] = await Promise.all([db
      .select()
      .from(ingredients)
      .where(inArray(ingredients.recipeVersionId, ids))
      .orderBy(asc(ingredients.position)), db
      .select()
      .from(instructions)
      .where(inArray(instructions.recipeVersionId, ids))
      .orderBy(asc(instructions.position)), db.select().from(evidenceItems).where(inArray(evidenceItems.recipeVersionId, ids))]);

    const ingredientIds = ingredientRows.map((row) => row.id);
    const instructionIds = instructionRows.map((row) => row.id);
    const [ingredientLinks, instructionLinks, observationLinks] = await Promise.all([
      ingredientIds.length ? db.select().from(ingredientEvidenceLinks).where(inArray(ingredientEvidenceLinks.ingredientId, ingredientIds)) : [],
      instructionIds.length ? db.select().from(instructionEvidenceLinks).where(inArray(instructionEvidenceLinks.instructionId, instructionIds)) : [],
      instructionIds.length ? db.select().from(instructionObservationLinks).where(inArray(instructionObservationLinks.instructionId, instructionIds)) : [],
    ]);
    const observationIds = [...new Set(observationLinks.map((link) => link.observationId))];
    const observationRows = observationIds.length ? await db.select().from(visualObservations).where(inArray(visualObservations.id, observationIds)) : [];

    return rows.map((row) => ({
      id: row.id,
      ownerUserId: row.ownerUserId,
      dishFamilyId: row.dishFamilyId ?? undefined,
      contributorId: row.contributorId ?? undefined,
      title: row.title,
      labels: row.labels,
      description: row.description ?? undefined,
      lifecycle: row.lifecycle,
      preparationDurationText: row.preparationDurationText ?? undefined,
      cookingDurationText: row.cookingDurationText ?? undefined,
      originalVideoAssetId: row.originalVideoAssetId ?? undefined,
      ingredients: ingredientRows
        .filter((i) => i.recipeVersionId === row.id)
        .map((ingredient) => {
          const item = toIngredient(ingredient);
          const links = ingredientLinks.filter((link) => link.ingredientId === ingredient.id && evidenceRows.some((evidence) => evidence.id === link.evidenceId && evidence.recipeVersionId === row.id));
          item.evidenceIds = links.filter((link) => link.role === "ingredient").map((link) => link.evidenceId);
          if (item.quantity) item.quantity.evidenceIds = links.filter((link) => link.role === "quantity").map((link) => link.evidenceId);
          if (item.aiQuantitySuggestion) item.aiQuantitySuggestion.evidenceIds = links.filter((link) => link.role === "suggestion").map((link) => link.evidenceId);
          return item;
        }),
      instructions: instructionRows
        .filter((i) => i.recipeVersionId === row.id)
        .map((step) => ({ ...toInstruction(step),
          evidenceIds: instructionLinks.filter((link) => link.instructionId === step.id && evidenceRows.some((item) => item.id === link.evidenceId && item.recipeVersionId === row.id)).map((link) => link.evidenceId),
          visualObservationIds: observationLinks.filter((link) => link.instructionId === step.id && observationRows.some((item) => item.id === link.observationId && item.videoAssetId === row.originalVideoAssetId)).map((link) => link.observationId),
        })),
      evidence: evidenceRows.filter((item) => item.recipeVersionId === row.id).map((item) => ({
        id: item.id,
        kind: item.kind,
        certainty: item.certainty,
        excerpt: item.excerpt ?? undefined,
        videoAssetId: item.videoAssetId && item.videoAssetId === row.originalVideoAssetId ? item.videoAssetId : undefined,
        timestamp: item.startSeconds !== null && item.endSeconds !== null && item.startSeconds >= 0 && item.endSeconds > item.startSeconds
          ? { startSeconds: item.startSeconds, endSeconds: item.endSeconds, certainty: "uncertain" as const }
          : undefined,
      })),
      visualObservations: observationRows.filter((item) => item.videoAssetId === row.originalVideoAssetId && observationLinks.some((link) => link.observationId === item.id && instructionRows.some((step) => step.recipeVersionId === row.id && step.id === link.instructionId))).map((item) => ({
        id: item.id,
        videoAssetId: item.videoAssetId,
        description: item.description,
        startSeconds: item.startSeconds !== null && item.startSeconds >= 0 ? item.startSeconds : undefined,
        endSeconds: item.endSeconds !== null && item.endSeconds >= 0 ? item.endSeconds : undefined,
        confidence: item.confidence !== null && item.confidence >= 0 && item.confidence <= 1 ? item.confidence : undefined,
      })),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }));
  }

  /** Foreign keys do not check ownership, so every referenced ID is checked here. */
  private async assertReferences(
    tx: Database,
    auth: AuthContext,
    input: UpdateRecipeInput,
    current?: RecipeRow,
  ) {
    const { contributorId, dishFamilyId, originalVideoAssetId, collectionIds } =
      input;
    if (contributorId) {
      const [contributor] = await tx
        .select({ archivedAt: contributors.archivedAt })
        .from(contributors)
        .where(
          and(
            eq(contributors.id, contributorId),
            eq(contributors.ownerUserId, auth.userId),
          ),
        );
      if (!contributor) throw new MissingResourceError("Contributor");
      if (contributor.archivedAt && contributorId !== current?.contributorId) {
        throw new RepositoryError(
          "INVALID_STATE",
          "Archived contributors cannot get new recipes",
        );
      }
    }
    if (dishFamilyId) {
      const [family] = await tx
        .select({ id: dishFamilies.id })
        .from(dishFamilies)
        .where(
          and(
            eq(dishFamilies.id, dishFamilyId),
            eq(dishFamilies.ownerUserId, auth.userId),
          ),
        );
      if (!family) throw new MissingResourceError("Dish family");
    }
    if (originalVideoAssetId) {
      const asset = await findOwnedAsset(tx, auth, originalVideoAssetId);
      if (asset.kind !== "original_video") {
        throw new RepositoryError(
          "INVALID_STATE",
          "The media asset is not an original video",
        );
      }
    }
    if (collectionIds?.length) {
      const unique = [...new Set(collectionIds)];
      const found = await tx
        .select({ id: collections.id })
        .from(collections)
        .where(
          and(
            inArray(collections.id, unique),
            eq(collections.ownerUserId, auth.userId),
            isNull(collections.archivedAt),
          ),
        );
      if (found.length !== unique.length)
        throw new MissingResourceError("Collection");
    }
  }

  /** Replaces links to active collections; links to archived ones are history and stay. */
  private async setCollections(
    tx: Database,
    auth: AuthContext,
    recipeId: Id,
    ids: Id[],
  ) {
    const activeIds = tx
      .select({ id: collections.id })
      .from(collections)
      .where(
        and(
          eq(collections.ownerUserId, auth.userId),
          isNull(collections.archivedAt),
        ),
      );
    await tx
      .delete(collectionRecipeVersions)
      .where(
        and(
          eq(collectionRecipeVersions.recipeVersionId, recipeId),
          inArray(collectionRecipeVersions.collectionId, activeIds),
        ),
      );
    const unique = [...new Set(ids)];
    if (unique.length) {
      await tx.insert(collectionRecipeVersions).values(
        unique.map((collectionId) => ({
          collectionId,
          recipeVersionId: recipeId,
        })),
      );
    }
  }
}
