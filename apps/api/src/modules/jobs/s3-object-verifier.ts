import { HeadObjectCommand, type S3Client } from "@aws-sdk/client-s3";
import { AppError } from "../../errors.js";
import type { UploadedObjectVerifier } from "./job.service.js";

export class S3ObjectVerifier implements UploadedObjectVerifier {
  public constructor(private readonly s3: S3Client, private readonly bucket: string) {}
  public async verify(key: string, byteSize: number, mimeType: string): Promise<void> {
    try {
      const object = await this.s3.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      if (object.ContentLength !== byteSize || object.ContentType !== mimeType) throw new AppError(409, "UPLOAD_MISMATCH", "Uploaded video does not match the upload request");
    } catch (error) {
      if (error instanceof AppError) throw error;
      const status = (error as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;
      if (status === 404 || (error as { name?: string })?.name === "NotFound") throw new AppError(409, "UPLOAD_NOT_COMPLETE", "The upload is not available yet");
      throw new AppError(503, "MEDIA_UNAVAILABLE", "Video storage is temporarily unavailable");
    }
  }
}
