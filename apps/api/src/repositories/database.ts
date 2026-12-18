import type { AuthContext, Id, PageQuery } from "@tadka/contracts";
import * as schema from "@tadka/db";
import { and, eq } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { MissingResourceError } from "../errors.js";

/** Any Drizzle PostgreSQL driver (node-postgres in production, PGlite in tests). */
export type Database = PgDatabase<PgQueryResultHKT, Omit<typeof schema, "createDatabase">>;

/** Every owned table references users.id, so mirror the auth subject before the first write. */
export async function ensureOwner(
  db: Database,
  auth: AuthContext,
): Promise<void> {
  await db
    .insert(schema.users)
    .values({ id: auth.userId })
    .onConflictDoNothing();
}

/** Store reusable names under this owner and return the registry's canonical spelling. */
export async function registerLabels(db: Database, auth: AuthContext, names: string[]): Promise<string[]> {
  if (!names.length) return [];
  await db.insert(schema.recipeLabels).values(names.map((name) => ({ ownerUserId: auth.userId, name }))).onConflictDoNothing();
  const all = await db.select({ name: schema.recipeLabels.name }).from(schema.recipeLabels).where(eq(schema.recipeLabels.ownerUserId, auth.userId));
  return names.map((name) => all.find((item) => item.name.toLowerCase() === name.toLowerCase())?.name ?? name);
}

export async function findOwnedAsset(
  db: Database,
  auth: AuthContext,
  assetId: Id,
) {
  const { mediaAssets } = schema;
  const [asset] = await db
    .select({ kind: mediaAssets.kind })
    .from(mediaAssets)
    .where(
      and(
        eq(mediaAssets.id, assetId),
        eq(mediaAssets.ownerUserId, auth.userId),
      ),
    );
  if (!asset) throw new MissingResourceError("Media asset");
  return asset;
}

export function pageOffset({ page, pageSize }: PageQuery): number {
  return Math.min((page - 1) * pageSize, Number.MAX_SAFE_INTEGER);
}

export function hasChanges(input: object): boolean {
  return Object.values(input).some((value) => value !== undefined);
}
