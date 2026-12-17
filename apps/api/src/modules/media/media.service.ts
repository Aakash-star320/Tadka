import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { mediaAssets, type Database } from "@tadka/db";
import type { AuthContext, CreateUploadIntentInput, UploadIntentResponse } from "@tadka/contracts";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { AppError } from "../../errors.js";
import { S3ObjectVerifier } from "../jobs/s3-object-verifier.js";

export class MediaService {
  public constructor(private readonly db: Database, private readonly s3: S3Client, private readonly bucket: string) {}

  public async createUploadIntent(auth: AuthContext, input: CreateUploadIntentInput): Promise<UploadIntentResponse> {
    const assetId = randomUUID();
    const storageKey = `users/${auth.userId}/originals/${assetId}/source-video`;
    await this.db.insert(mediaAssets).values({ id: assetId, ownerUserId: auth.userId, kind: "original_video", storageKey, mimeType: input.contentType, byteSize: input.byteSize });
    const uploadUrl = await getSignedUrl(this.s3, new PutObjectCommand({ Bucket: this.bucket, Key: storageKey, ContentType: input.contentType, ContentLength: input.byteSize }), { expiresIn: 900 });
    return { assetId, uploadUrl, requiredHeaders: { "content-type": input.contentType }, expiresAt: new Date(Date.now() + 900_000).toISOString() };
  }

  public async confirmUpload(auth: AuthContext, assetId: string): Promise<void> {
    const [asset] = await this.db.select().from(mediaAssets).where(and(eq(mediaAssets.id, assetId), eq(mediaAssets.ownerUserId, auth.userId), eq(mediaAssets.kind, "original_video"))).limit(1);
    if (!asset) throw new AppError(404, "MEDIA_NOT_FOUND", "Media asset not found");
    await new S3ObjectVerifier(this.s3, this.bucket).verify(asset.storageKey, asset.byteSize, asset.mimeType);
    await this.db.update(mediaAssets).set({ uploadCompletedAt: new Date() }).where(and(eq(mediaAssets.id, assetId), eq(mediaAssets.ownerUserId, auth.userId), eq(mediaAssets.kind, "original_video")));
  }
}
