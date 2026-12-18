import dotenv from "dotenv";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createApp } from "./app.js";
import { createCognitoAuthenticator } from "./middleware/authenticate.js";
import { readCognitoAuthConfig } from "./config/cognito-auth.js";
import { createDatabase } from "@tadka/db";
import { DrizzleContributorRepository } from "./repositories/drizzle-contributor.repository.js";
import { S3Client } from "@aws-sdk/client-s3";
import { MediaService } from "./modules/media/media.service.js";
import { createUserBootstrapMiddleware } from "./middleware/bootstrap-user.js";
import { UserBootstrapService } from "./modules/users/user-bootstrap.service.js";
import { ensureUser } from "./repositories/user-bootstrap.js";
import { DrizzleJobRepository } from "./repositories/drizzle-job.repository.js";
import { JobService } from "./modules/jobs/job.service.js";
import { S3ObjectVerifier } from "./modules/jobs/s3-object-verifier.js";
import { DrizzleRecipeRepository } from "./repositories/recipe.repository.js";
import { DrizzleCollectionRepository } from "./repositories/collection.repository.js";
import { AssistantService, pythonAssistantRunner } from "./modules/assistant/assistant.service.js";
import { ClipService, pythonClipRunner } from "./modules/clips/clip.service.js";

dotenv.config({ path: resolve(dirname(fileURLToPath(import.meta.url)), "../../../.env") });

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is required");
if (!process.env.AWS_REGION || !process.env.S3_MEDIA_BUCKET) throw new Error("AWS_REGION and S3_MEDIA_BUCKET are required");
if (!process.env.WEB_ORIGIN) throw new Error("WEB_ORIGIN is required");
const { db } = createDatabase(databaseUrl);
const authConfig = readCognitoAuthConfig(process.env);
const s3 = new S3Client({ region: process.env.AWS_REGION });
const recipes = new DrizzleRecipeRepository(db);
const app = createApp({
  authenticate: createCognitoAuthenticator(authConfig),
  bootstrapUser: createUserBootstrapMiddleware(new UserBootstrapService({ ensureUser: (auth) => ensureUser(db, auth) })),
  contributorRepository: new DrizzleContributorRepository(db),
  recipeRepository: recipes,
  assistantService: new AssistantService(recipes, db, pythonAssistantRunner()),
  clipService: new ClipService(recipes, db, pythonClipRunner()),
  collectionRepository: new DrizzleCollectionRepository(db),
  mediaService: new MediaService(db, s3, process.env.S3_MEDIA_BUCKET),
  jobService: new JobService(new DrizzleJobRepository(db), new S3ObjectVerifier(s3, process.env.S3_MEDIA_BUCKET)),
  corsOrigin: process.env.WEB_ORIGIN,
});
app.listen(Number(process.env.PORT ?? 3001));
