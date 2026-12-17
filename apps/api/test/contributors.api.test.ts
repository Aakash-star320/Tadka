import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  ALICE,
  BOB,
  createTestContext,
  MISSING,
  type TestContext,
} from "./helpers/database.js";

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestContext();
});
afterAll(() => ctx.close());

describe("contributors", () => {
  it("creates, reads, lists and updates only submitted fields", async () => {
    const created = await ctx.alice.post("/api/contributors").send({
      displayName: "Mummy",
      relationshipLabel: "Mother",
      ownerUserId: BOB,
      userId: BOB,
    });
    expect(created.status).toBe(201);
    expect(created.body.data.ownerUserId).toBe(ALICE);
    const url = `/api/contributors/${created.body.data.id}`;

    const updated = await ctx.alice.put(url).send({ description: "Makes dal" });
    expect(updated.status).toBe(200);
    expect(updated.body.data).toMatchObject({
      displayName: "Mummy",
      relationshipLabel: "Mother",
      description: "Makes dal",
    });
    expect((await ctx.alice.get(url)).body.data.description).toBe("Makes dal");

    const list = await ctx.alice.get("/api/contributors?pageSize=1");
    expect(list.body.meta).toEqual({ page: 1, pageSize: 1, total: 1 });
  });

  it("hides another owner's contributor from every operation", async () => {
    const { body } = await ctx.alice
      .post("/api/contributors")
      .send({ displayName: "Nani" });
    const url = `/api/contributors/${body.data.id}`;
    for (const response of [
      await ctx.bob.get(url),
      await ctx.bob.put(url).send({ displayName: "Mine" }),
      await ctx.bob.delete(url),
    ]) {
      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe("CONTRIBUTOR_NOT_FOUND");
    }
    expect((await ctx.bob.get("/api/contributors")).body.data).toEqual([]);
    expect((await ctx.alice.get(url)).body.data.displayName).toBe("Nani");
  });

  it("archives without erasing attribution", async () => {
    const { body } = await ctx.alice
      .post("/api/contributors")
      .send({ displayName: "Dadi" });
    const id = body.data.id;
    const recipe = await ctx.alice
      .post("/api/recipes")
      .send({ title: "Kadhi", contributorId: id });

    expect((await ctx.alice.delete(`/api/contributors/${id}`)).status).toBe(
      204,
    );
    expect((await ctx.alice.delete(`/api/contributors/${id}`)).status).toBe(
      204,
    );

    const names = (await ctx.alice.get("/api/contributors")).body.data.map(
      (c: { displayName: string }) => c.displayName,
    );
    expect(names).not.toContain("Dadi");
    expect(
      (await ctx.alice.get(`/api/contributors/${id}`)).body.data.archivedAt,
    ).toBeDefined();
    const after = await ctx.alice.get(`/api/recipes/${recipe.body.data.id}`);
    expect(after.body.data.contributorId).toBe(id);

    expect(
      (
        await ctx.alice
          .put(`/api/contributors/${id}`)
          .send({ displayName: "x" })
      ).status,
    ).toBe(409);
    const reuse = await ctx.alice
      .post("/api/recipes")
      .send({ title: "New", contributorId: id });
    expect(reuse.status).toBe(409);
    // A full-form save that resends the existing attribution still works.
    const resave = await ctx.alice
      .put(`/api/recipes/${recipe.body.data.id}`)
      .send({ title: "Kadhi 2", contributorId: id });
    expect(resave.status).toBe(200);
  });

  it("validates bodies, IDs and pagination", async () => {
    for (const response of [
      await ctx.alice.post("/api/contributors").send({ displayName: "  " }),
      await ctx.alice
        .post("/api/contributors")
        .send({ displayName: "a\u0000b" }),
      await ctx.alice
        .post("/api/contributors")
        .set("content-type", "application/json")
        .send("{"),
      await ctx.alice.get("/api/contributors/not-a-uuid"),
      await ctx.alice.get("/api/contributors?pageSize=51"),
      await ctx.alice.get("/api/contributors?page=0"),
    ]) {
      expect(response.status).toBe(422);
      expect(response.body).toMatchObject({
        success: false,
        error: { code: "VALIDATION_ERROR" },
      });
    }
    const asset = await ctx.alice
      .post("/api/contributors")
      .send({ displayName: "A", profileImageAssetId: MISSING });
    expect(asset.body.error.code).toBe("MEDIA_ASSET_NOT_FOUND");
  });
});