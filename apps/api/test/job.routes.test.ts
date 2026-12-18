import type { AuthContext, ContributorRepository } from "@tadka/contracts";
import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { JobService, type JobRepository } from "../src/modules/jobs/job.service.js";
import { S3ObjectVerifier } from "../src/modules/jobs/s3-object-verifier.js";

const auth: AuthContext = { userId: "owner-subject" };
const assetId = "a1111111-1111-4111-8111-111111111111";
const contributorId = "b1111111-1111-4111-8111-111111111111";
const jobId = "c1111111-1111-4111-8111-111111111111";
const authenticate: express.RequestHandler = (req, _res, next) => { req.auth = auth; next(); };
const job = { id: jobId, sourceVideoAssetId: assetId, contributorId, status: "queued" as const, progressPercent: 0, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
function setup() {
  const repository: JobRepository = { findOwnedOriginal: vi.fn().mockResolvedValue({ storageKey: "private/key", byteSize: 100, mimeType: "video/mp4" }), hasActiveContributor: vi.fn().mockResolvedValue(true), create: vi.fn().mockResolvedValue(job), findById: vi.fn().mockResolvedValue(job) };
  const verifier = { verify: vi.fn().mockResolvedValue(undefined) };
  const app = createApp({ authenticate, contributorRepository: {} as ContributorRepository, jobService: new JobService(repository, verifier) });
  return { app, repository, verifier };
}
describe("processing jobs", () => {
  it("validates before repository access and rejects client-supplied user IDs", async () => {
    const { app, repository } = setup();
    expect((await request(app).post(`/api/media/${assetId}/jobs`).send({ contributorId, userId: "other" })).status).toBe(422);
    expect((await request(app).post("/api/media/invalid/jobs").send({ contributorId })).status).toBe(422);
    expect((await request(app).get("/api/jobs/invalid")).status).toBe(422);
    expect(repository.findOwnedOriginal).not.toHaveBeenCalled();
  });
  it("creates and reads only through owner context and verifies private upload", async () => {
    const { app, repository, verifier } = setup();
    const response = await request(app).post(`/api/media/${assetId}/jobs`).send({ contributorId });
    expect(response.status).toBe(201);
    expect(response.body.data).toEqual(job);
    expect(JSON.stringify(response.body)).not.toContain("private/key");
    expect(repository.findOwnedOriginal).toHaveBeenCalledWith(auth, assetId);
    expect(repository.hasActiveContributor).toHaveBeenCalledWith(auth, contributorId);
    expect(verifier.verify).toHaveBeenCalledWith("private/key", 100, "video/mp4");
    expect((await request(app).get(`/api/jobs/${jobId}`)).status).toBe(200);
    expect(repository.findById).toHaveBeenCalledWith(auth, jobId);
  });
  it("allows an unspecified source or an internet recipe without a contributor", async () => {
    const { app, repository } = setup();
    expect((await request(app).post(`/api/media/${assetId}/jobs`).send({})).status).toBe(201);
    expect(repository.create).toHaveBeenCalledWith(auth, assetId, undefined, undefined, undefined);
    expect(repository.hasActiveContributor).not.toHaveBeenCalled();
    expect((await request(app).post(`/api/media/${assetId}/jobs`).send({ sourceKind: "internet" })).status).toBe(201);
    expect(repository.create).toHaveBeenCalledWith(auth, assetId, undefined, "internet", undefined);
    expect((await request(app).post(`/api/media/${assetId}/jobs`).send({ contributorId, sourceKind: "internet" })).status).toBe(422);
  });
  it("hides other owners' assets, contributors and jobs and reports duplicate active jobs", async () => {
    const { app, repository } = setup();
    vi.mocked(repository.findOwnedOriginal).mockResolvedValueOnce(null);
    expect((await request(app).post(`/api/media/${assetId}/jobs`).send({ contributorId })).status).toBe(404);
    vi.mocked(repository.hasActiveContributor).mockResolvedValueOnce(false);
    expect((await request(app).post(`/api/media/${assetId}/jobs`).send({ contributorId })).status).toBe(404);
    vi.mocked(repository.create).mockResolvedValueOnce(null);
    expect((await request(app).post(`/api/media/${assetId}/jobs`).send({ contributorId })).status).toBe(409);
    vi.mocked(repository.findById).mockResolvedValueOnce(null);
    expect((await request(app).get(`/api/jobs/${jobId}`)).status).toBe(404);
  });
  it("maps S3 failures to safe responses and detects mismatched upload metadata", async () => {
    const send = vi.fn().mockRejectedValueOnce(Object.assign(new Error("secret private key"), { $metadata: { httpStatusCode: 404 } })).mockRejectedValueOnce(new Error("secret provider error")).mockResolvedValueOnce({ ContentLength: 99, ContentType: "video/mp4" });
    const verifier = new S3ObjectVerifier({ send } as never, "private-bucket");
    await expect(verifier.verify("private/key", 100, "video/mp4")).rejects.toMatchObject({ code: "UPLOAD_NOT_COMPLETE" });
    await expect(verifier.verify("private/key", 100, "video/mp4")).rejects.toMatchObject({ code: "MEDIA_UNAVAILABLE", message: "Video storage is temporarily unavailable" });
    await expect(verifier.verify("private/key", 100, "video/mp4")).rejects.toMatchObject({ code: "UPLOAD_MISMATCH" });
  });
});

describe("contributor list", () => {
  it("validates pagination and scopes the repository call to the authenticated user", async () => {
    const list = vi.fn().mockResolvedValue({ items: [], total: 0 });
    const app = createApp({ authenticate, contributorRepository: { list } as unknown as ContributorRepository });
    const response = await request(app).get("/api/contributors?page=2&pageSize=10");
    expect(response.body).toEqual({ success: true, data: [], meta: { page: 2, pageSize: 10, total: 0 } });
    expect(list).toHaveBeenCalledWith(auth, { page: 2, pageSize: 10 });
    expect((await request(app).get("/api/contributors?pageSize=51")).status).toBe(422);
    expect(list).toHaveBeenCalledTimes(1);
  });
});
