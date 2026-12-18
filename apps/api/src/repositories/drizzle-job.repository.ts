import type { AuthContext, ProcessingJobResponse } from "@tadka/contracts";
import { contributors, mediaAssets, processingJobs, type Database } from "@tadka/db";
import { and, eq, isNull, isNotNull } from "drizzle-orm";
import type { JobRepository } from "../modules/jobs/job.service.js";
import { registerLabels } from "./database.js";

function toResponse(row: typeof processingJobs.$inferSelect): ProcessingJobResponse | null {
  const failed = row.status === "failed";
  return {
    id: row.id,
    sourceVideoAssetId: row.sourceVideoAssetId,
    contributorId: row.contributorId ?? undefined,
    sourceKind: row.sourceKind === "internet" ? "internet" : undefined,
    status: row.status,
    progressPercent: row.progressPercent,
    recipeCandidateId: row.recipeCandidateId ?? undefined,
    failureCode: failed ? "PROCESSING_FAILED" : undefined,
    failureMessage: failed ? "Processing could not be completed. Please try again." : undefined,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class DrizzleJobRepository implements JobRepository {
  public constructor(private readonly db: Database) {}
  public async findOwnedOriginal(auth: AuthContext, assetId: string) {
    const [row] = await this.db.select({ storageKey: mediaAssets.storageKey, byteSize: mediaAssets.byteSize, mimeType: mediaAssets.mimeType }).from(mediaAssets).where(and(eq(mediaAssets.id, assetId), eq(mediaAssets.ownerUserId, auth.userId), eq(mediaAssets.kind, "original_video"), isNotNull(mediaAssets.uploadCompletedAt))).limit(1);
    return row ?? null;
  }
  public async hasActiveContributor(auth: AuthContext, contributorId: string) {
    const [row] = await this.db.select({ id: contributors.id }).from(contributors).where(and(eq(contributors.id, contributorId), eq(contributors.ownerUserId, auth.userId), isNull(contributors.archivedAt))).limit(1);
    return !!row;
  }
  public async create(auth: AuthContext, assetId: string, contributorId?: string, sourceKind?: "internet", labels: string[] = []) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx.insert(processingJobs).values({ ownerUserId: auth.userId, sourceVideoAssetId: assetId, contributorId, sourceKind, status: "queued", progressPercent: 0 }).onConflictDoNothing().returning();
      if (!row) return null;
      const canonical = await registerLabels(tx, auth, labels);
      if (canonical.length) await tx.update(processingJobs).set({ labels: canonical }).where(eq(processingJobs.id, row.id));
      return toResponse(row);
    });
  }
  public async findById(auth: AuthContext, jobId: string) {
    const [row] = await this.db.select().from(processingJobs).where(and(eq(processingJobs.id, jobId), eq(processingJobs.ownerUserId, auth.userId))).limit(1);
    return row ? toResponse(row) : null;
  }
}
