import { users, type Database } from "@tadka/db";
import { sql } from "drizzle-orm";
import type { AuthContext } from "@tadka/contracts";

/** Ensures every authenticated subject has a local owner record before writes. */
export async function ensureUser(db: Database, auth: AuthContext): Promise<void> {
  await db
    .insert(users)
    .values({ id: auth.userId })
    .onConflictDoUpdate({
      target: users.id,
      set: { updatedAt: sql`now()` },
    });
}
