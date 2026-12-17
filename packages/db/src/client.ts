import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as schema from "./schema.js";

export type Database = NodePgDatabase<typeof schema>;

export function createDatabase(databaseUrl: string) {
  const ca = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "../certs/ap-southeast-2-bundle.pem"), "utf8");
  const pool = new Pool({ connectionString: databaseUrl, ssl: { ca, rejectUnauthorized: true } });
  return {
    db: drizzle(pool, { schema }),
    close: () => pool.end(),
  };
}
