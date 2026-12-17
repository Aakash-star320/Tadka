import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createSupabaseAuthenticator } from "../src/middleware/authenticate.js";

const failing = new Proxy(
  {},
  {
    get: () => async () => {
      throw new Error(
        "SELECT storage_key FROM media_assets -- password=hunter2",
      );
    },
  },
) as never;

const app = (authenticate: express.RequestHandler) =>
  createApp({
    authenticate,
    contributorRepository: failing,
    collectionRepository: failing,
    recipeRepository: failing,
  });

const id = "b1111111-1111-4111-8111-111111111111";
const routes = [
  ["post", "/api/recipes"],
  ["get", "/api/recipes"],
  ["get", "/api/recipes/search?q=a"],
  ["get", `/api/recipes/${id}`],
  ["put", `/api/recipes/${id}`],
  ["delete", `/api/recipes/${id}`],
  ["post", "/api/collections"],
  ["get", "/api/collections"],
  ["get", `/api/collections/${id}`],
  ["put", `/api/collections/${id}`],
  ["delete", `/api/collections/${id}`],
  ["post", `/api/collections/${id}/recipes`],
  ["delete", `/api/collections/${id}/recipes/${id}`],
  ["post", "/api/contributors"],
  ["get", "/api/contributors"],
  ["get", `/api/contributors/${id}`],
  ["put", `/api/contributors/${id}`],
  ["delete", `/api/contributors/${id}`],
] as const;

describe("HTTP behaviour", () => {
  it("returns 401 on every route without a bearer token", async () => {
    const secured = app(
      createSupabaseAuthenticator({
        issuer: "https://example.test",
        jwksUrl: "https://example.test/jwks",
        audience: "authenticated",
      }),
    );
    for (const [method, url] of routes) {
      const response = await request(secured)[method](url);
      expect(response.status, `${method} ${url}`).toBe(401);
      expect(response.body.error.code).toBe("UNAUTHENTICATED");
    }
  });

  it("does not leak internal error details", async () => {
    const response = await request(
      app((req, _res, next) => {
        req.auth = { userId: id };
        next();
      }),
    ).get("/api/recipes");
    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected error occurred",
      },
    });
  });
});