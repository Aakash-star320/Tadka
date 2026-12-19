import {
  RepositoryError,
  type AuthContext,
  type Collection,
  type CollectionRepository,
  type CreateCollectionInput,
  type Id,
  type PageQuery,
  type UpdateCollectionInput,
} from "@tadka/contracts";
import {
  collectionRecipeVersions,
  collections,
  recipeVersions,
} from "@tadka/db";
import { and, asc, count, eq, isNull } from "drizzle-orm";
import { MissingResourceError } from "../errors.js";
import {
  ensureOwner,
  findOwnedAsset,
  hasChanges,
  pageOffset,
  type Database,
} from "./database.js";

function toCollection(row: typeof collections.$inferSelect): Collection {
  return {
    id: row.id,
    ownerUserId: row.ownerUserId,
    name: row.name,
    description: row.description ?? undefined,
    coverImageAssetId: row.coverImageAssetId ?? undefined,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const active = (auth: AuthContext) =>
  and(eq(collections.ownerUserId, auth.userId), isNull(collections.archivedAt));

/** The unique index also covers archived collections. */
function nameConflict(error: unknown): never {
  if ((error as { code?: string }).code === "23505") {
    throw new RepositoryError(
      "CONFLICT",
      "This collection name is already in use",
    );
  }
  throw error;
}

export class DrizzleCollectionRepository implements CollectionRepository {
  public constructor(private readonly db: Database) {}

  public async create(auth: AuthContext, input: CreateCollectionInput) {
    await ensureOwner(this.db, auth);
    if (input.coverImageAssetId)
      await findOwnedAsset(this.db, auth, input.coverImageAssetId);
    const [row] = await this.db
      .insert(collections)
      .values({ ...input, ownerUserId: auth.userId })
      .returning()
      .catch(nameConflict);
    return toCollection(row!);
  }

  public async findById(auth: AuthContext, collectionId: Id) {
    const [row] = await this.db
      .select()
      .from(collections)
      .where(and(active(auth), eq(collections.id, collectionId)));
    if (!row) return null;
    const members = await this.db.select({ id: recipeVersions.id })
      .from(collectionRecipeVersions)
      .innerJoin(recipeVersions, eq(collectionRecipeVersions.recipeVersionId, recipeVersions.id))
      .where(and(eq(collectionRecipeVersions.collectionId, collectionId), eq(recipeVersions.ownerUserId, auth.userId), isNull(recipeVersions.archivedAt)))
      .orderBy(asc(recipeVersions.id));
    return { ...toCollection(row), recipeIds: members.map((member) => member.id) };
  }

  public async list(auth: AuthContext, query: PageQuery) {
    const rows = await this.db
      .select()
      .from(collections)
      .where(active(auth))
      .orderBy(asc(collections.name), asc(collections.id))
      .limit(query.pageSize)
      .offset(pageOffset(query));
    const [total] = await this.db
      .select({ value: count() })
      .from(collections)
      .where(active(auth));
    return { items: rows.map(toCollection), total: total!.value };
  }

  public async update(
    auth: AuthContext,
    collectionId: Id,
    input: UpdateCollectionInput,
  ) {
    const current = await this.require(auth, collectionId);
    if (!hasChanges(input)) return current;
    if (input.coverImageAssetId)
      await findOwnedAsset(this.db, auth, input.coverImageAssetId);
    const [row] = await this.db
      .update(collections)
      .set({ ...input, updatedAt: new Date() })
      .where(and(active(auth), eq(collections.id, collectionId)))
      .returning()
      .catch(nameConflict);
    if (!row) throw new MissingResourceError("Collection");
    return toCollection(row);
  }

  public async archive(auth: AuthContext, collectionId: Id) {
    const rows = await this.db
      .update(collections)
      .set({ archivedAt: new Date(), updatedAt: new Date() })
      .where(and(active(auth), eq(collections.id, collectionId)))
      .returning({ id: collections.id });
    if (!rows.length) throw new MissingResourceError("Collection");
  }

  public async addRecipe(auth: AuthContext, collectionId: Id, recipeId: Id) {
    await this.require(auth, collectionId);
    await this.requireRecipe(auth, recipeId, { activeOnly: true });
    const rows = await this.db
      .insert(collectionRecipeVersions)
      .values({ collectionId, recipeVersionId: recipeId })
      .onConflictDoNothing()
      .returning();
    if (!rows.length) {
      throw new RepositoryError(
        "CONFLICT",
        "The recipe is already in this collection",
      );
    }
  }

  /** Deletes only the association row, never the recipe. */
  public async removeRecipe(auth: AuthContext, collectionId: Id, recipeId: Id) {
    await this.require(auth, collectionId);
    await this.requireRecipe(auth, recipeId, { activeOnly: false });
    const rows = await this.db
      .delete(collectionRecipeVersions)
      .where(
        and(
          eq(collectionRecipeVersions.collectionId, collectionId),
          eq(collectionRecipeVersions.recipeVersionId, recipeId),
        ),
      )
      .returning();
    if (!rows.length) throw new MissingResourceError("Collection recipe");
  }

  private async require(auth: AuthContext, collectionId: Id) {
    const collection = await this.findById(auth, collectionId);
    if (!collection) throw new MissingResourceError("Collection");
    return collection;
  }

  private async requireRecipe(
    auth: AuthContext,
    recipeId: Id,
    { activeOnly = true },
  ) {
    const [row] = await this.db
      .select({ archivedAt: recipeVersions.archivedAt })
      .from(recipeVersions)
      .where(
        and(
          eq(recipeVersions.id, recipeId),
          eq(recipeVersions.ownerUserId, auth.userId),
        ),
      );
    if (!row || (activeOnly && row.archivedAt))
      throw new MissingResourceError("Recipe");
  }
}
