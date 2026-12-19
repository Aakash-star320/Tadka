import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestContext, type TestContext } from "./helpers/database.js";

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestContext();
});
afterAll(() => ctx.close());

async function make(name: string) {
  const collection = await ctx.alice.post("/api/collections").send({ name });
  const recipe = await ctx.alice
    .post("/api/recipes")
    .send({ title: `${name} dish` });
  return {
    url: `/api/collections/${collection.body.data.id}`,
    recipeId: recipe.body.data.id as string,
  };
}

describe("collections", () => {
  it("supports create, read, update, list and archive", async () => {
    const { url, recipeId } = await make("Festive");
    const updated = await ctx.alice.put(url).send({ description: "Diwali" });
    expect(updated.body.data).toMatchObject({
      name: "Festive",
      description: "Diwali",
    });
    expect((await ctx.alice.get("/api/collections")).body.meta.total).toBe(1);
    expect(
      (await ctx.alice.post(`${url}/recipes`).send({ recipeId })).status,
    ).toBe(204);
    expect((await ctx.alice.get(url)).body.data.recipeIds).toEqual([recipeId]);
    expect((await ctx.bob.get(url)).status).toBe(404);

    expect((await ctx.alice.delete(url)).status).toBe(204);
    expect((await ctx.alice.get(url)).status).toBe(404);
    expect((await ctx.alice.get("/api/collections")).body.data).toEqual([]);
    expect((await ctx.alice.get(`/api/recipes/${recipeId}`)).status).toBe(200);
  });

  it("removes an association without deleting the recipe", async () => {
    const { url, recipeId } = await make("Daily");
    await ctx.alice.post(`${url}/recipes`).send({ recipeId });
    const duplicate = await ctx.alice.post(`${url}/recipes`).send({ recipeId });
    expect(duplicate.status).toBe(409);

    expect((await ctx.alice.delete(`${url}/recipes/${recipeId}`)).status).toBe(
      204,
    );
    expect((await ctx.alice.get(url)).body.data.recipeIds).toEqual([]);
    expect((await ctx.alice.delete(`${url}/recipes/${recipeId}`)).status).toBe(
      404,
    );
    expect((await ctx.alice.get(`/api/recipes/${recipeId}`)).status).toBe(200);
  });

  it("rejects duplicate names per owner only", async () => {
    await ctx.alice.post("/api/collections").send({ name: "Sweets" });
    const again = await ctx.alice
      .post("/api/collections")
      .send({ name: "Sweets" });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe("CONFLICT");
    expect(JSON.stringify(again.body)).not.toMatch(/unique|constraint|insert/i);
    expect(
      (await ctx.bob.post("/api/collections").send({ name: "Sweets" })).status,
    ).toBe(201);
  });

  it("blocks cross-owner reads, writes and associations", async () => {
    const { url, recipeId } = await make("Private");
    const bobs = await ctx.bob.post("/api/collections").send({ name: "Bob's" });
    const bobUrl = `/api/collections/${bobs.body.data.id}`;
    for (const response of [
      await ctx.bob.get(url),
      await ctx.bob.put(url).send({ name: "x" }),
      await ctx.bob.delete(url),
      await ctx.bob.post(`${url}/recipes`).send({ recipeId }),
      await ctx.bob.post(`${bobUrl}/recipes`).send({ recipeId }),
      await ctx.alice.post(`${bobUrl}/recipes`).send({ recipeId }),
      await ctx.bob.delete(`${url}/recipes/${recipeId}`),
    ]) {
      expect(response.status).toBe(404);
    }
  });

  it("validates input", async () => {
    const { url } = await make("Checks");
    for (const response of [
      await ctx.alice.post("/api/collections").send({ name: "" }),
      await ctx.alice.post(`${url}/recipes`).send({ recipeId: "1" }),
      await ctx.alice.delete(`${url}/recipes/1`),
      await ctx.alice.get("/api/collections/1"),
    ]) {
      expect(response.status).toBe(422);
    }
  });
});
