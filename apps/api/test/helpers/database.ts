import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import * as schema from "@tadka/db";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { RequestHandler } from "express";
import supertest from "supertest";
import { createApp } from "../../src/app.js";
import { DrizzleCollectionRepository } from "../../src/repositories/collection.repository.js";
import { DrizzleContributorRepository } from "../../src/repositories/drizzle-contributor.repository.js";
import { DrizzleRecipeRepository } from "../../src/repositories/recipe.repository.js";

export const ALICE = "a1111111-1111-4111-8111-111111111111";
export const BOB = "a2222222-2222-4222-8222-222222222222";
export const MISSING = "ffffffff-ffff-4fff-8fff-ffffffffffff";

const migrationsFolder = fileURLToPath(
  new URL("../../../../packages/db/drizzle", import.meta.url),
);

/** Stands in for JWT verification; no header means unauthenticated. */
const fakeAuth: RequestHandler = (request, _response, next) => {
  const userId = request.header("x-test-user");
  if (userId) request.auth = { userId };
  next();
};

/** A real in-process PostgreSQL, built from the approved migration. */
export async function createTestContext() {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder });

  const recipes = new DrizzleRecipeRepository(db);
  const app = createApp({
    authenticate: fakeAuth,
    contributorRepository: new DrizzleContributorRepository(db as unknown as import("@tadka/db").Database),
    collectionRepository: new DrizzleCollectionRepository(db),
    recipeRepository: recipes,
  });

  const as = (userId: string) => ({
    get: (url: string) => supertest(app).get(url).set("x-test-user", userId),
    post: (url: string) => supertest(app).post(url).set("x-test-user", userId),
    put: (url: string) => supertest(app).put(url).set("x-test-user", userId),
    delete: (url: string) =>
      supertest(app).delete(url).set("x-test-user", userId),
  });

  return {
    app,
    db,
    recipes,
    alice: as(ALICE),
    bob: as(BOB),
    close: () => client.close(),
  };
}

export type TestContext = Awaited<ReturnType<typeof createTestContext>>;
