import type { AuthContext, ContributorRepository } from "@tadka/contracts";
import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { MediaService } from "../src/modules/media/media.service.js";

const auth: AuthContext = { userId: "a1111111-1111-4111-8111-111111111111" };
const authenticate: express.RequestHandler = (req, _res, next) => { req.auth = auth; next(); };
const contributors = {} as ContributorRepository;

describe("media routes", () => {
  it("returns an upload intent only for a valid video request", async () => {
    const createUploadIntent = vi.fn().mockResolvedValue({ assetId: "b1111111-1111-4111-8111-111111111111", uploadUrl: "https://example.test/upload", requiredHeaders: { "content-type": "video/mp4" }, expiresAt: new Date().toISOString() });
    const app = createApp({ authenticate, contributorRepository: contributors, mediaService: { createUploadIntent, confirmUpload: vi.fn() } as never });
    const response = await request(app).post("/api/media/upload-intents").send({ filename: "recipe.mp4", contentType: "video/mp4", byteSize: 100 });
    expect(response.status).toBe(201);
    expect(createUploadIntent).toHaveBeenCalledWith(auth, expect.any(Object));
  });

  it("rejects a non-video upload and validates completion IDs", async () => {
    const app = createApp({ authenticate, contributorRepository: contributors, mediaService: { createUploadIntent: vi.fn(), confirmUpload: vi.fn() } as never });
    expect((await request(app).post("/api/media/upload-intents").send({ filename: "x", contentType: "image/png", byteSize: 1 })).status).toBe(422);
    expect((await request(app).post("/api/media/not-an-id/complete")).status).toBe(422);
  });
});

describe("upload completion", () => {
  it("persists completion only after the owned original object metadata is verified", async () => {
    const whereUpdate = vi.fn().mockResolvedValue(undefined);
    const set = vi.fn().mockReturnValue({ where: whereUpdate });
    const db = { select: vi.fn().mockReturnValue({ from: () => ({ where: () => ({ limit: vi.fn().mockResolvedValue([{ storageKey: "secret/key", byteSize: 100, mimeType: "video/mp4" }]) }) }) }), update: vi.fn().mockReturnValue({ set }) };
    const send = vi.fn().mockResolvedValueOnce({ ContentLength: 99, ContentType: "video/mp4" }).mockResolvedValueOnce({ ContentLength: 100, ContentType: "video/mp4" });
    const service = new MediaService(db as never, { send } as never, "bucket");
    await expect(service.confirmUpload(auth, "b1111111-1111-4111-8111-111111111111")).rejects.toMatchObject({ code: "UPLOAD_MISMATCH" });
    expect(db.update).not.toHaveBeenCalled();
    await service.confirmUpload(auth, "b1111111-1111-4111-8111-111111111111");
    expect(set).toHaveBeenCalledWith({ uploadCompletedAt: expect.any(Date) });
    expect(whereUpdate).toHaveBeenCalled();
  });
});
