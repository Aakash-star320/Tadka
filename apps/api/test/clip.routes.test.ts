import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import type { AuthContext, ContributorRepository, RecipeRepository } from "@tadka/contracts";
import type { Database } from "@tadka/db";
import { createApp } from "../src/app.js";
import { ClipService } from "../src/modules/clips/clip.service.js";

const recipeId = "a1111111-1111-4111-8111-111111111111";
const stepId = "b1111111-1111-4111-8111-111111111111";
const assetId = "c1111111-1111-4111-8111-111111111111";
const owner: AuthContext = { userId: "owner" };

function setup() {
  const findById = vi.fn().mockResolvedValue({ originalVideoAssetId: assetId, instructions: [{ id: stepId, timestamp: { startSeconds: 10, endSeconds: 12, certainty: "confirmed" } }] });
  const limit = vi.fn().mockResolvedValue([{ storageKey: "private/secret-storage-key" }]);
  const db = { select: () => ({ from: () => ({ where: () => ({ limit }) }) }) } as unknown as Database;
  const runner = vi.fn().mockResolvedValue(Buffer.from("fake-mp4-data"));
  const clipService = new ClipService({ findById } as unknown as RecipeRepository, db, runner);
  const auth: express.RequestHandler = (req, _res, next) => { req.auth = owner; next(); };
  const app = createApp({ authenticate: auth, contributorRepository: {} as ContributorRepository, clipService });
  return { app, findById, limit, runner, clipService };
}

describe("private step clips", () => {
  it("uses an owner-scoped recipe and returns an opaque expiring playback URL with range support", async () => {
    const { app, findById, runner } = setup();
    const response = await request(app).post(`/api/recipes/${recipeId}/steps/${stepId}/clip`).send({});
    expect(response.status).toBe(200);
    expect(findById).toHaveBeenCalledWith(owner, recipeId);
    expect(runner).toHaveBeenCalledWith({ storage_key: "private/secret-storage-key", start: 10, end: 12 });
    expect(JSON.stringify(response.body)).not.toContain("secret-storage-key");
    const path = response.body.data.playbackUrl as string;
    expect(new Date(response.body.data.expiresAt).getTime()).toBeGreaterThan(Date.now());
    const audio = await request(app).get(path).set("Range", "bytes=0-3");
    expect(audio.status).toBe(206);
    expect(audio.headers["content-range"]).toBe("bytes 0-3/13");
    expect(audio.headers["content-type"]).toContain("video/mp4");
    expect(audio.headers["cache-control"]).toContain("no-store");
    const parts = path.split(".");
    const signature = parts.pop()!;
    const tampered = `${parts.join(".")}.${signature[0] === "A" ? "B" : "A"}${signature.slice(1)}`;
    expect((await request(app).get(tampered)).status).toBe(404);
  });
  it("rejects missing timestamps and unowned recipes without calling the processor", async () => {
    const { app, findById, runner } = setup();
    findById.mockResolvedValueOnce(null).mockResolvedValueOnce({ originalVideoAssetId: assetId, instructions: [{ id: stepId }] });
    expect((await request(app).post(`/api/recipes/${recipeId}/steps/${stepId}/clip`).send({})).status).toBe(404);
    expect((await request(app).post(`/api/recipes/${recipeId}/steps/${stepId}/clip`).send({})).status).toBe(404);
    expect(runner).not.toHaveBeenCalled();
  });
  it("requires authentication before generating a clip", async () => {
    const { clipService, runner } = setup();
    const app = createApp({ authenticate: (_request, response) => { response.status(401).end(); }, contributorRepository: {} as ContributorRepository, clipService });
    expect((await request(app).post(`/api/recipes/${recipeId}/steps/${stepId}/clip`).send({})).status).toBe(401);
    expect(runner).not.toHaveBeenCalled();
  });
  it("uses the earliest linked speech from the same video when a step has no timestamp", async () => {
    const { app, findById, runner } = setup();
    const evidenceId = "d1111111-1111-4111-8111-111111111111";
    findById.mockResolvedValue({ originalVideoAssetId: assetId, instructions: [{ id: stepId, evidenceIds: [evidenceId] }], evidence: [
      { id: evidenceId, kind: "contributor_speech", videoAssetId: assetId, timestamp: { startSeconds: 22, endSeconds: 25, certainty: "probable" } },
    ] });
    expect((await request(app).post(`/api/recipes/${recipeId}/steps/${stepId}/clip`).send({})).status).toBe(200);
    expect(runner).toHaveBeenCalledWith({ storage_key: "private/secret-storage-key", start: 22, end: 25 });
    findById.mockResolvedValue({ originalVideoAssetId: assetId, instructions: [{ id: stepId, evidenceIds: [evidenceId] }], evidence: [
      { id: evidenceId, kind: "contributor_speech", videoAssetId: "other-video", timestamp: { startSeconds: 22, endSeconds: 25, certainty: "probable" } },
    ] });
    expect((await request(app).post(`/api/recipes/${recipeId}/steps/${stepId}/clip`).send({})).status).toBe(404);
    expect(runner).toHaveBeenCalledTimes(1);
  });
  it("expires capabilities and rejects client supplied timing or storage keys", async () => {
    const { app, clipService, runner } = setup();
    const bad = await request(app).post(`/api/recipes/${recipeId}/steps/${stepId}/clip`).send({ start: 1, storage_key: "x" });
    expect(bad.status).toBe(422);
    expect(runner).not.toHaveBeenCalled();
    const response = await request(app).post(`/api/recipes/${recipeId}/steps/${stepId}/clip`).send({});
    const token = (response.body.data.playbackUrl as string).split("/").pop()!;
    const now = vi.spyOn(Date, "now").mockReturnValue(new Date(response.body.data.expiresAt).getTime());
    expect(clipService.get(token)).toBeUndefined();
    now.mockRestore();
  });
});
