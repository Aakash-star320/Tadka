import {
  RepositoryError,
  type Id,
  type UpdateRecipeInput,
} from "@tadka/contracts";
import { ingredients, instructions } from "@tadka/db";
import { asc, eq, inArray, sql } from "drizzle-orm";
import type { Database } from "./database.js";

type SubmittedIngredient = NonNullable<
  UpdateRecipeInput["ingredients"]
>[number];
type SubmittedInstruction = NonNullable<
  UpdateRecipeInput["instructions"]
>[number];

/**
 * Pairs submitted items with stored rows that have the same key, preferring the
 * same position. Request schemas carry no row IDs, so content is the identity.
 */
function match<S extends { position: number }, R extends { position: number }>(
  submitted: S[],
  existing: R[],
  submittedKey: (item: S) => string,
  existingKey: (row: R) => string,
) {
  const unused = new Set(existing);
  const pairs = new Map<S, R>();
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
    aiQuantitySuggestion: item.aiQuantitySuggestion,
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

  if (unused.size) {
    const ids = [...unused].map((row) => row.id);
    await tx.delete(ingredients).where(inArray(ingredients.id, ids));
  }
  // Move kept rows out of the way so the unique position index never collides.
  await tx
    .update(ingredients)
    .set({ position: sql`-${ingredients.position}` })
    .where(eq(ingredients.recipeVersionId, recipeId));

  for (const item of submitted) {
    const row = pairs.get(item);
    if (row) {
      await tx
        .update(ingredients)
        .set({ ...ingredientValues(item), updatedAt: new Date() })
        .where(eq(ingredients.id, row.id));
    } else {
      await tx
        .insert(ingredients)
        .values({ ...ingredientValues(item), recipeVersionId: recipeId });
    }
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

  // A wording edit in place (no step added, removed or moved) keeps the row.
  const inPlace =
    submitted.length === existing.length &&
    [...pairs].every(([item, row]) => item.position === row.position);
  if (inPlace) {
    for (const item of submitted) {
      if (pairs.has(item)) continue;
      const row = [...unused].find(
        (candidate) => candidate.position === item.position,
      );
      if (row) {
        pairs.set(item, row);
        unused.delete(row);
      }
    }
  }

  if ([...unused].some((row) => row.checkpointAssetId)) {
    throw new RepositoryError(
      "INVALID_STATE",
      "This change would discard a step's saved checkpoint image",
    );
  }
  if (unused.size) {
    const ids = [...unused].map((row) => row.id);
    await tx.delete(instructions).where(inArray(instructions.id, ids));
  }
  await tx
    .update(instructions)
    .set({ position: sql`-${instructions.position}` })
    .where(eq(instructions.recipeVersionId, recipeId));

  for (const item of submitted) {
    const row = pairs.get(item);
    if (row) {
      await tx
        .update(instructions)
        .set({ ...instructionValues(item), updatedAt: new Date() })
        .where(eq(instructions.id, row.id));
    } else {
      await tx
        .insert(instructions)
        .values({ ...instructionValues(item), recipeVersionId: recipeId });
    }
  }
}