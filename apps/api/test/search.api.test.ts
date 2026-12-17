import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestContext, type TestContext } from "./helpers/database.js";

let ctx: TestContext;
let contributorId: string;
let collectionId: string;

beforeAll(async () => {
  ctx = await createTestContext();
  const contributor = await ctx.alice
    .post("/api/contributors")
    .send({ displayName: "Nani Ji" });
  contributorId = contributor.body.data.id;
  const collection = await ctx.alice
    .post("/api/collections")
    .send({ name: "Monsoon" });
  collectionId = collection.body.data.id;
  for (const recipe of [
    { title: "banana chips", contributorId },
    {
      title: "Aloo 100% spicy_one",
      ingredients: [{ position: 1, name: "Jeera" }],
    },
    { title: "Chai", collectionIds: [collectionId] },
  ]) {
    await ctx.alice.post("/api/recipes").send(recipe);
  }
  await ctx.bob.post("/api/recipes").send({ title: "Bob banana" });
});
afterAll(() => ctx.close());

async function search(params: Record<string, string>) {
  const response = await ctx.alice.get(
    `/api/recipes/search?${new URLSearchParams(params)}`,
  );
  expect(response.status).toBe(200);
  return response.body.data.map((recipe: { title: string }) => recipe.title);
}

describe("recipe search", () => {
  it("matches title, ingredient, contributor and collection, ignoring case", async () => {
    expect(await search({ q: "  BANANA " })).toEqual(["banana chips"]);
    expect(await search({ q: "jeera" })).toEqual(["Aloo 100% spicy_one"]);
    expect(await search({ q: "nani" })).toEqual(["banana chips"]);
    expect(await search({ q: "monsoon" })).toEqual(["Chai"]);
  });

  it("treats special characters literally and is injection-safe", async () => {
    expect(await search({ q: "%" })).toEqual(["Aloo 100% spicy_one"]);
    expect(await search({ q: "_" })).toEqual(["Aloo 100% spicy_one"]);
    for (const q of [
      "\\",
      "'",
      "'; DROP TABLE recipe_versions; --",
      "%' OR '1'='1",
    ]) {
      expect(await search({ q })).toEqual([]);
    }
    expect((await ctx.alice.get("/api/recipes")).body.meta.total).toBe(3);
  });

  it("sorts, paginates and filters", async () => {
    expect(await search({ q: "a", sort: "title", direction: "asc" })).toEqual([
      "Aloo 100% spicy_one",
      "banana chips",
      "Chai",
    ]);
    expect(await search({ q: "a", sort: "createdAt" })).toEqual([
      "Chai",
      "Aloo 100% spicy_one",
      "banana chips",
    ]);
    const page = await ctx.alice.get(
      "/api/recipes/search?q=a&sort=title&direction=asc&page=2&pageSize=1",
    );
    expect(page.body.meta).toEqual({ page: 2, pageSize: 1, total: 3 });
    expect(page.body.data[0].title).toBe("banana chips");
    expect(await search({ q: "a", contributorId })).toEqual(["banana chips"]);
    expect(await search({ q: "a", collectionId })).toEqual(["Chai"]);
  });

  it("never crosses owners, including through filters", async () => {
    const response = await ctx.bob.get(
      `/api/recipes/search?q=a&collectionId=${collectionId}`,
    );
    expect(response.body.data).toEqual([]);
    expect((await ctx.bob.get("/api/recipes/search?q=nani")).body.data).toEqual(
      [],
    );
  });

  it("validates the query", async () => {
    for (const query of [
      "",
      "q=%20%20",
      `q=${"a".repeat(121)}`,
      "q=a&q=b",
      "q=%00",
      "q=a&sort=id",
      "q=a&direction=up",
      "q=a&pageSize=0",
      "q=a&contributorId=1",
    ]) {
      expect(
        (await ctx.alice.get(`/api/recipes/search?${query}`)).status,
        query,
      ).toBe(422);
    }
  });
});