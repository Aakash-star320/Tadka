import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { readCognitoAuthConfig } from "../src/config/cognito-auth.js";
import { createTestAuthenticator } from "../src/middleware/authenticate.js";
import { createUserBootstrapMiddleware } from "../src/middleware/bootstrap-user.js";
import { UserBootstrapService } from "../src/modules/users/user-bootstrap.service.js";

const auth = { userId: "a1111111-1111-4111-8111-111111111111", sessionId: "session-1" };

describe("authentication foundation", () => {
  it("bootstraps users for writes but does not write on authenticated reads", async () => {
    const ensureUser = vi.fn().mockResolvedValue(undefined);
    const app = express();
    app.use(createTestAuthenticator(auth), createUserBootstrapMiddleware(new UserBootstrapService({ ensureUser })));
    app.get("/resource", (_req, res) => res.sendStatus(200));
    app.post("/resource", (_req, res) => res.sendStatus(201));
    expect((await request(app).get("/resource")).status).toBe(200);
    expect(ensureUser).not.toHaveBeenCalled();
    expect((await request(app).post("/resource")).status).toBe(201);
    expect(ensureUser).toHaveBeenCalledWith(auth);
  });
  it("adds the isolated auth context through the test adapter", async () => {
    const app = express();
    app.get("/protected", createTestAuthenticator(auth), (req, res) => res.json(req.auth));
    const response = await request(app).get("/protected");
    expect(response.status).toBe(200);
    expect(response.body).toEqual(auth);
  });

  it("reads valid Cognito configuration", () => {
    expect(readCognitoAuthConfig({
      COGNITO_REGION: "ap-south-1",
      COGNITO_USER_POOL_ID: "ap-south-1_example",
      COGNITO_APP_CLIENT_ID: "example-client-id",
    })).toEqual({
      region: "ap-south-1",
      userPoolId: "ap-south-1_example",
      appClientId: "example-client-id",
    });
  });

  it("rejects incomplete Cognito configuration", () => {
    expect(() => readCognitoAuthConfig({ COGNITO_REGION: "ap-south-1" }))
      .toThrow("Invalid Cognito authentication configuration");
  });
});
