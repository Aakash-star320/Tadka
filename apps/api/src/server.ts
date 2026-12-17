import "dotenv/config";
import * as schema from "@tadka/db";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { createApp } from "./app.js";
import { createSupabaseAuthenticator } from "./middleware/authenticate.js";
import { DrizzleCollectionRepository } from "./repositories/collection.repository.js";
import { DrizzleContributorRepository } from "./repositories/contributor.repository.js";
import { DrizzleRecipeRepository } from "./repositories/recipe.repository.js";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is required");
const db = drizzle(new pg.Pool({ connectionString: databaseUrl }), { schema });

const app = createApp({
  authenticate: createSupabaseAuthenticator({
    issuer: process.env.AUTH_ISSUER ?? "",
    jwksUrl: process.env.AUTH_JWKS_URL ?? "",
    audience: process.env.AUTH_AUDIENCE ?? "authenticated",
  }),
  contributorRepository: new DrizzleContributorRepository(db),
  collectionRepository: new DrizzleCollectionRepository(db),
  recipeRepository: new DrizzleRecipeRepository(db),
});
app.listen(Number(process.env.PORT ?? 3001));