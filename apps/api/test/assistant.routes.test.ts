import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import type { AuthContext, ContributorRepository, RecipeRepository } from "@tadka/contracts";
import type { Database } from "@tadka/db";
import { createApp } from "../src/app.js";
import { AssistantService } from "../src/modules/assistant/assistant.service.js";

const owner: AuthContext = { userId: "owner" };
const recipeId = "a1111111-1111-4111-8111-111111111111";
const assetId = "b1111111-1111-4111-8111-111111111111";
const stepId = "c1111111-1111-4111-8111-111111111111";
const evidenceId = "d1111111-1111-4111-8111-111111111111";
const ingredientId = "e1111111-1111-4111-8111-111111111111";
const auth: express.RequestHandler = (req, _res, next) => { req.auth = owner; next(); };

function setup() {
  const findById = vi.fn().mockResolvedValue({ originalVideoAssetId: assetId, ingredients: [{ id: ingredientId, position: 1, name: "Salt", quantity: { displayText: "thoda sa", source: "contributor_speech", certainty: "confirmed", evidenceIds: [evidenceId] }, aiQuantitySuggestion: { displayText: "1/4 tsp", rationale: "On-screen text", certainty: "probable", evidenceIds: [evidenceId] }, evidenceIds: [evidenceId] }], instructions: [{ id: stepId, position: 1, text: "Mix", tip: "", visualCue: "", timestamp: { startSeconds: 1, endSeconds: 2, certainty: "probable" }, evidenceIds: [evidenceId], visualObservationIds: [] }], evidence: [{ id: evidenceId, kind: "contributor_speech", excerpt: "Mix", certainty: "probable" }] });
  const recipes = { findById } as unknown as RecipeRepository;
  const where = vi.fn().mockResolvedValue([{ storageKey: "private/video" }]);
  const db = { select: vi.fn(() => ({ from: () => ({ where }) })) } as unknown as Database;
  const runner = vi.fn().mockResolvedValue({ status: "answered", answer: "The recipe says thoda sa.", sources: [{ kind: "recipe_field", recipe_item_type: "ingredient", item_id: ingredientId, field: "quantity", label: "Salt", value: "thoda sa", provenance: "contributor_speech", certainty: "confirmed", evidence_ids: [evidenceId] }, { kind: "speech", evidence_id: evidenceId }] });
  const app = createApp({ authenticate: auth, contributorRepository: {} as ContributorRepository, assistantService: new AssistantService(recipes, db, runner) });
  return { app, findById, runner, where };
}

describe("recipe assistant", () => {
  it("validates input, scopes access to owner, and keeps storage keys private", async () => {
    const { app, findById, runner } = setup();
    const res = await request(app).post(`/api/recipes/${recipeId}/assistant`).send({ question: "What does she say?" });
    expect(res.status).toBe(200);
    expect(findById).toHaveBeenCalledWith(owner, recipeId);
    expect(runner.mock.calls[0]![0].storage_key).toBe("private/video");
    expect(runner.mock.calls[0]![0].ingredients[0]).toMatchObject({ id: ingredientId, name: "Salt", quantity: { displayText: "thoda sa" }, aiQuantitySuggestion: { displayText: "1/4 tsp" } });
    expect(runner.mock.calls[0]![0].instructions[0]).toMatchObject({ id: stepId, text: "Mix", timestamp: { startSeconds: 1, endSeconds: 2 } });
    expect(res.body.data.sources[0]).toMatchObject({ kind: "recipe_field", field: "quantity", value: "thoda sa" });
    expect(JSON.stringify(res.body)).not.toContain("private/video");
    expect((await request(app).post(`/api/recipes/${recipeId}/assistant`).send({ question: "  " })).status).toBe(422);
    expect((await request(app).post(`/api/recipes/${recipeId}/assistant`).send({ question: "x", userId: "other" })).status).toBe(422);
  });
  it("does not run the assistant for a recipe outside the owner scope", async () => {
    const { app, findById, runner } = setup();
    findById.mockResolvedValue(null);
    expect((await request(app).post(`/api/recipes/${recipeId}/assistant`).send({ question: "Question?" })).status).toBe(404);
    expect(runner).not.toHaveBeenCalled();
  });
  it("returns a safe error on provider failure", async () => {
    const { app, runner } = setup();
    runner.mockRejectedValue(new Error("private/video secret"));
    const res = await request(app).post(`/api/recipes/${recipeId}/assistant`).send({ question: "Question?" });
    expect(res.status).toBe(503);
    expect(JSON.stringify(res.body)).not.toContain("private/video");
  });
});
