import type { AuthContext, ProcessingJobResponse } from "@tadka/contracts";
import { AppError } from "../../errors.js";

export interface JobRepository {
  findOwnedOriginal(auth: AuthContext, assetId: string): Promise<{ storageKey: string; byteSize: number; mimeType: string } | null>;
  hasActiveContributor(auth: AuthContext, contributorId: string): Promise<boolean>;
  create(auth: AuthContext, assetId: string, contributorId?: string, sourceKind?: "internet", labels?: string[]): Promise<ProcessingJobResponse | null>;
  findById(auth: AuthContext, jobId: string): Promise<ProcessingJobResponse | null>;
}

export interface UploadedObjectVerifier {
  verify(key: string, byteSize: number, mimeType: string): Promise<void>;
}

export class JobService {
  public constructor(private readonly repository: JobRepository, private readonly verifier: UploadedObjectVerifier) {}

  public async create(auth: AuthContext, assetId: string, contributorId?: string, sourceKind?: "internet", labels?: string[]): Promise<ProcessingJobResponse> {
    const asset = await this.repository.findOwnedOriginal(auth, assetId);
    if (!asset) throw new AppError(404, "MEDIA_NOT_FOUND", "Media asset not found");
    if (contributorId && !await this.repository.hasActiveContributor(auth, contributorId)) throw new AppError(404, "CONTRIBUTOR_NOT_FOUND", "Contributor not found");
    await this.verifier.verify(asset.storageKey, asset.byteSize, asset.mimeType);
    const job = await this.repository.create(auth, assetId, contributorId, sourceKind, labels);
    if (!job) throw new AppError(409, "JOB_ALREADY_ACTIVE", "A processing job is already active for this video");
    return job;
  }

  public async get(auth: AuthContext, jobId: string): Promise<ProcessingJobResponse> {
    const job = await this.repository.findById(auth, jobId);
    if (!job) throw new AppError(404, "JOB_NOT_FOUND", "Processing job not found");
    return job;
  }
}
