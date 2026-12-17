import type { AuthContext, ContributorRepository } from "@tadka/contracts";
import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";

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
