import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as schema from "./schema.js";

export type Database = NodePgDatabase<typeof schema>;

export function createDatabase(databaseUrl: string) {
  const ca = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "../certs/ap-southeast-2-bundle.pem"), "utf8");
  // pg-connection-string otherwise replaces the explicit CA when sslmode is
  // present in the URL. Enforce the checked-in RDS CA and hostname validation.
  const connection = new URL(databaseUrl);
  for (const key of ["sslmode", "sslrootcert", "sslcert", "sslkey", "ssl"]) connection.searchParams.delete(key);
  const pool = new Pool({ connectionString: connection.toString(), ssl: { ca, rejectUnauthorized: true } });
  return {
    db: drizzle(pool, { schema }),
    close: () => pool.end(),
  };
}
