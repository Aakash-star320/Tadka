import type {
  AuthContext,
  ContributorRepository,
  CreateContributorInput,
} from "@tadka/contracts";
import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

const userId = "a1111111-1111-4111-8111-111111111111";
const auth: AuthContext = { userId };
const fakeAuth: express.RequestHandler = (req, _res, next) => {
  req.auth = auth;
  next();
};

const repository: ContributorRepository = {
  async create(context: AuthContext, input: CreateContributorInput) {
    return {
      id: "b1111111-1111-4111-8111-111111111111",
      ownerUserId: context.userId,
      ...input,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  },
  async findById() {
    return null;
  },
  async list() {
    return { items: [], total: 0 };
  },
  async update() {
    throw new Error("not used");
  },
  async archive() {},
};

// Not exercised by these contributor tests.
const others = {
  collectionRepository: {} as never,
  recipeRepository: {} as never,
};

describe("POST /api/contributors", () => {
  it("creates an authenticated contributor using the shared schema", async () => {
    const response = await request(
      createApp({
        authenticate: fakeAuth,
        contributorRepository: repository,
        ...others,
      }),
    )
      .post("/api/contributors")
      .send({ displayName: "Mummy", relationshipLabel: "Mother" });
    expect(response.status).toBe(201);
    expect(response.body.data.ownerUserId).toBe(userId);
  });

  it("rejects invalid input before the repository", async () => {
    const response = await request(
      createApp({
        authenticate: fakeAuth,
        contributorRepository: repository,
        ...others,
      }),
    )
      .post("/api/contributors")
      .send({ displayName: "" });
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });
});