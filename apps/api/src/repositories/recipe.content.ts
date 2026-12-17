import {
  RepositoryError,
  type Id,
  type UpdateRecipeInput,
} from "@tadka/contracts";
import { evidenceItems, ingredientEvidenceLinks, ingredients, instructionEvidenceLinks, instructionObservationLinks, instructions, recipeVersions, visualObservations } from "@tadka/db";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { Database } from "./database.js";

type SubmittedIngredient = NonNullable<
  UpdateRecipeInput["ingredients"]
>[number];
type SubmittedInstruction = NonNullable<
  UpdateRecipeInput["instructions"]
>[number];

async function requireRecipeEvidence(tx: Database, recipeId: Id, ids: Id[]) {
  const unique = [...new Set(ids)];
  if (!unique.length) return;
  const found = await tx.select({ id: evidenceItems.id }).from(evidenceItems)
    .where(and(eq(evidenceItems.recipeVersionId, recipeId), inArray(evidenceItems.id, unique)));
  if (found.length !== unique.length) throw new RepositoryError("NOT_FOUND", "Evidence not found for this recipe");
}

async function linkIngredientEvidence(tx: Database, recipeId: Id, ingredientId: Id, item: SubmittedIngredient) {
  const links = [
    ...item.evidenceIds.map((evidenceId) => ({ ingredientId, evidenceId, role: "ingredient" })),
    ...(item.quantity?.evidenceIds ?? []).map((evidenceId) => ({ ingredientId, evidenceId, role: "quantity" })),
    ...(item.aiQuantitySuggestion?.evidenceIds ?? []).map((evidenceId) => ({ ingredientId, evidenceId, role: "suggestion" })),
  ];
  await requireRecipeEvidence(tx, recipeId, links.map((link) => link.evidenceId));
  if (links.length) await tx.insert(ingredientEvidenceLinks).values(links).onConflictDoNothing();
}

async function linkInstructionEvidence(tx: Database, recipeId: Id, instructionId: Id, item: SubmittedInstruction) {
  await requireRecipeEvidence(tx, recipeId, item.evidenceIds);
  if (item.evidenceIds.length) await tx.insert(instructionEvidenceLinks)
    .values(item.evidenceIds.map((evidenceId) => ({ instructionId, evidenceId }))).onConflictDoNothing();
  const ids = [...new Set(item.visualObservationIds)];
  if (!ids.length) return;
  const found = await tx.select({ id: visualObservations.id }).from(visualObservations)
    .innerJoin(recipeVersions, eq(recipeVersions.originalVideoAssetId, visualObservations.videoAssetId))
    .where(and(eq(recipeVersions.id, recipeId), inArray(visualObservations.id, ids)));
  if (found.length !== ids.length) throw new RepositoryError("NOT_FOUND", "Visual observation not found for this recipe video");
  await tx.insert(instructionObservationLinks).values(ids.map((observationId) => ({ instructionId, observationId }))).onConflictDoNothing();
}

/**
 * Uses submitted stable IDs first, falling back to unchanged text for older clients.
 */
function match<S extends { position: number; id?: string }, R extends { position: number; id: string }>(
  submitted: S[],
  existing: R[],
  submittedKey: (item: S) => string,
  existingKey: (row: R) => string,
) {
  const unused = new Set(existing);
  const pairs = new Map<S, R>();
  for (const item of submitted) {
    if (!item.id) continue;
    const row = [...unused].find((candidate) => candidate.id === item.id);
    if (!row) throw new RepositoryError("INVALID_STATE", "Item ID is invalid or repeated");
    pairs.set(item, row);
    unused.delete(row);
  }
  for (const samePosition of [true, false]) {
    for (const item of submitted) {
      if (pairs.has(item)) continue;
      const row = [...unused].find(
        (candidate) =>
          existingKey(candidate) === submittedKey(item) &&
          (!samePosition || candidate.position === item.position),
      );
      if (row) {
        pairs.set(item, row);
        unused.delete(row);
      }
    }
  }
  return { pairs, unused };
}

/** Omitted (undefined) columns are left untouched by Drizzle updates. */
function ingredientValues(item: SubmittedIngredient) {
  return {
    position: item.position,
    name: item.name,
    preparationNote: item.preparationNote,
    quantityDisplayText: item.quantity?.displayText,
    // Never overwritten by omission: this is the contributor's own wording.
    quantityOriginalSpokenText: item.quantity?.originalSpokenText,
    quantitySource: item.quantity?.source,
    quantityCertainty: item.quantity?.certainty,
    aiQuantitySuggestion: item.aiQuantitySuggestion ? { ...item.aiQuantitySuggestion, evidenceIds: [] } : undefined,
  };
}

function instructionValues(item: SubmittedInstruction) {
  return {
    position: item.position,
    text: item.text,
    tip: item.tip,
    visualCue: item.visualCue,
    startSeconds: item.timestamp?.startSeconds,
    endSeconds: item.timestamp?.endSeconds,
    timestampCertainty: item.timestamp?.certainty,
  };
}

export async function replaceIngredients(
  tx: Database,
  recipeId: Id,
  submitted: SubmittedIngredient[],
) {
  const existing = await tx
    .select()
    .from(ingredients)
    .where(eq(ingredients.recipeVersionId, recipeId))
    .orderBy(asc(ingredients.position));
  const { pairs, unused } = match(
    submitted,
    existing,
    (item) => item.name,
    (row) => row.name,
  );

  if (unused.size) throw new RepositoryError("INVALID_STATE", "Existing ingredients must be retained and identified by ID when edited");
  // Move kept rows out of the way so the unique position index never collides.
  await tx
    .update(ingredients)
    .set({ position: sql`-${ingredients.position}` })
    .where(eq(ingredients.recipeVersionId, recipeId));

  for (const item of submitted) {
    const row = pairs.get(item);
    let ingredientId: Id;
    if (row) {
      ingredientId = row.id;
      if (item.aiQuantitySuggestion && row.aiQuantitySuggestion) {
        const prior = row.aiQuantitySuggestion as { displayText?: string; rationale?: string; certainty?: string };
        const next = item.aiQuantitySuggestion;
        if (prior.displayText !== next.displayText || prior.rationale !== next.rationale || prior.certainty !== next.certainty) {
          const links = await tx.select({ evidenceId: ingredientEvidenceLinks.evidenceId }).from(ingredientEvidenceLinks)
            .where(and(eq(ingredientEvidenceLinks.ingredientId, row.id), eq(ingredientEvidenceLinks.role, "suggestion"))).limit(1);
          if (links.length) throw new RepositoryError("INVALID_STATE", "Cannot replace an evidence-linked AI suggestion without preserving its history");
        }
      }
      await tx
        .update(ingredients)
        .set({ ...ingredientValues(item), quantityOriginalSpokenText: row.quantityOriginalSpokenText ?? item.quantity?.originalSpokenText, updatedAt: new Date() })
        .where(eq(ingredients.id, row.id));
    } else {
      const [created] = await tx
        .insert(ingredients)
        .values({ ...ingredientValues(item), recipeVersionId: recipeId }).returning({ id: ingredients.id });
      ingredientId = created!.id;
    }
    await linkIngredientEvidence(tx, recipeId, ingredientId, item);
  }
}

export async function replaceInstructions(
  tx: Database,
  recipeId: Id,
  submitted: SubmittedInstruction[],
) {
  const existing = await tx
    .select()
    .from(instructions)
    .where(eq(instructions.recipeVersionId, recipeId))
    .orderBy(asc(instructions.position));
  const { pairs, unused } = match(
    submitted,
    existing,
    (item) => item.text,
    (row) => row.text,
  );

  if (unused.size) throw new RepositoryError("INVALID_STATE", "Existing steps must be retained and identified by ID when edited");
  await tx
    .update(instructions)
    .set({ position: sql`-${instructions.position}` })
    .where(eq(instructions.recipeVersionId, recipeId));

  for (const item of submitted) {
    const row = pairs.get(item);
    let instructionId: Id;
    if (row) {
      instructionId = row.id;
      await tx
        .update(instructions)
        .set({ ...instructionValues(item), updatedAt: new Date() })
        .where(eq(instructions.id, row.id));
    } else {
      const [created] = await tx
        .insert(instructions)
        .values({ ...instructionValues(item), recipeVersionId: recipeId }).returning({ id: instructions.id });
      instructionId = created!.id;
    }
    await linkInstructionEvidence(tx, recipeId, instructionId, item);
  }
}
