import type { ContributorRepository, RecipeRepository, CollectionRepository } from "@tadka/contracts";
import type { RequestHandler } from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";

const userId = "a1111111-1111-4111-8111-111111111111";
const recipeId = "b1111111-1111-4111-8111-111111111111";
const itemId = "c1111111-1111-4111-8111-111111111111";
const authenticate: RequestHandler = (req, _res, next) => { req.auth = { userId }; next(); };

function setup() {
  const recipes = {
    search: vi.fn(async () => ({ items: [], total: 0 })),
    update: vi.fn(async (_auth, _id, input) => input),
    findById: vi.fn(async () => null),
  };
  const collections = { list: vi.fn(async () => ({ items: [], total: 0 })) };
  const app = createApp({
    authenticate,
    contributorRepository: {} as ContributorRepository,
    recipeRepository: recipes as unknown as RecipeRepository,
    collectionRepository: collections as unknown as CollectionRepository,
  });
  return { app, recipes, collections };
}

describe("integrated recipe and collection routes", () => {
  it("routes search before recipe IDs and passes authenticated owner", async () => {
    const { app, recipes } = setup();
    const response = await request(app).get("/api/recipes/search?q=halwa");
    expect(response.status).toBe(200);
    expect(recipes.search).toHaveBeenCalledWith({ userId }, expect.objectContaining({ q: "halwa" }));
    expect(recipes.findById).not.toHaveBeenCalled();
  });

  it("passes stable IDs through for ingredient and step edits", async () => {
    const { app, recipes } = setup();
    const response = await request(app).put(`/api/recipes/${recipeId}`).send({
      ingredients: [{ id: itemId, position: 1, name: "salt" }],
      instructions: [{ id: itemId, position: 1, text: "Add salt" }],
    });
    expect(response.status).toBe(200);
    expect(recipes.update).toHaveBeenCalledWith({ userId }, recipeId, expect.objectContaining({
      ingredients: [expect.objectContaining({ id: itemId })],
      instructions: [expect.objectContaining({ id: itemId })],
    }));
  });

  it("passes evidence links to the owner-scoped repository", async () => {
    const { app, recipes } = setup();
    const response = await request(app).put(`/api/recipes/${recipeId}`).send({
      ingredients: [{ position: 1, name: "salt", evidenceIds: [itemId] }],
    });
    expect(response.status).toBe(200);
    expect(recipes.update).toHaveBeenCalledWith({ userId }, recipeId, expect.objectContaining({ ingredients: [expect.objectContaining({ evidenceIds: [itemId] })] }));
  });

  it("lists collections for the authenticated owner", async () => {
    const { app, collections } = setup();
    const response = await request(app).get("/api/collections");
    expect(response.status).toBe(200);
    expect(collections.list).toHaveBeenCalledWith({ userId }, { page: 1, pageSize: 20 });
  });
});
