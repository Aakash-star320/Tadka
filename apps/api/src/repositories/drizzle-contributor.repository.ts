import type {
  AuthContext,
  Contributor,
  ContributorRepository,
  CreateContributorInput,
  Id,
  PageQuery,
  UpdateContributorInput,
} from "@tadka/contracts";
import { contributors, type Database } from "@tadka/db";
import { and, asc, count, eq, isNull, sql } from "drizzle-orm";
import { ensureUser } from "./user-bootstrap.js";
import { MissingResourceError } from "../errors.js";
import { findOwnedAsset } from "./database.js";

type ContributorRow = typeof contributors.$inferSelect;

function toContributor(row: ContributorRow): Contributor {
  return {
    id: row.id,
    ownerUserId: row.ownerUserId,
    displayName: row.displayName,
    relationshipLabel: row.relationshipLabel ?? undefined,
    description: row.description ?? undefined,
    profileImageAssetId: row.profileImageAssetId ?? undefined,
    archivedAt: row.archivedAt?.toISOString(),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const activeForOwner = (auth: AuthContext, contributorId?: Id) =>
  and(
    eq(contributors.ownerUserId, auth.userId),
    isNull(contributors.archivedAt),
    contributorId ? eq(contributors.id, contributorId) : undefined,
  );

export class DrizzleContributorRepository implements ContributorRepository {
  public constructor(private readonly db: Database) {}

  public async create(auth: AuthContext, input: CreateContributorInput): Promise<Contributor> {
    await ensureUser(this.db, auth);
    if (input.profileImageAssetId) await findOwnedAsset(this.db, auth, input.profileImageAssetId);
    const [row] = await this.db.insert(contributors).values({
      ownerUserId: auth.userId,
      displayName: input.displayName,
      relationshipLabel: input.relationshipLabel,
      description: input.description,
      profileImageAssetId: input.profileImageAssetId,
    }).returning();
    return toContributor(row);
  }

  public async findById(auth: AuthContext, contributorId: Id): Promise<Contributor | null> {
    const [row] = await this.db.select().from(contributors).where(activeForOwner(auth, contributorId)).limit(1);
    return row ? toContributor(row) : null;
  }

  public async list(auth: AuthContext, query: PageQuery): Promise<{ items: Contributor[]; total: number }> {
    const where = activeForOwner(auth);
    const [{ total }] = await this.db.select({ total: count() }).from(contributors).where(where);
    const rows = await this.db.select().from(contributors).where(where).orderBy(asc(contributors.displayName)).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    return { items: rows.map(toContributor), total };
  }

  public async update(auth: AuthContext, contributorId: Id, input: UpdateContributorInput): Promise<Contributor> {
    if (input.profileImageAssetId) await findOwnedAsset(this.db, auth, input.profileImageAssetId);
    const [row] = await this.db.update(contributors).set({ ...input, updatedAt: sql`now()` }).where(activeForOwner(auth, contributorId)).returning();
    if (!row) throw new MissingResourceError("Contributor");
    return toContributor(row);
  }

  public async archive(auth: AuthContext, contributorId: Id): Promise<void> {
    const rows = await this.db.update(contributors).set({ archivedAt: sql`now()`, updatedAt: sql`now()` }).where(activeForOwner(auth, contributorId)).returning({ id: contributors.id });
    if (!rows.length) throw new MissingResourceError("Contributor");
  }
}
