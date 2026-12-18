import {
  evidenceItems,
  ingredientEvidenceLinks,
  instructionObservationLinks,
  instructions,
  mediaAssets,
  recipeVersions,
  visualObservations,
  users,
} from "@tadka/db";
import { eq } from "drizzle-orm";
import { DrizzleJobRepository } from "../src/repositories/drizzle-job.repository.js";
import type { Database } from "@tadka/db";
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
  await ctx.db.insert(users).values([{ id: ALICE }, { id: BOB }]);
});
afterAll(() => ctx.close());

const quantity = {
  displayText: "thoda sa",
  originalSpokenText: "thoda sa",
  source: "contributor_speech",
  certainty: "confirmed",
};

const body = {
  title: "Dal",
  ingredients: [
    { position: 1, name: "haldi", quantity },
    { position: 2, name: "toor dal" },
  ],
  instructions: [
    {
      position: 1,
      text: "Wash",
      timestamp: { startSeconds: 1.5, endSeconds: 4, certainty: "probable" },
    },
    { position: 2, text: "Boil" },
  ],
};

async function asset(
  ownerUserId: string,
  kind: "original_video" | "visual_checkpoint",
) {
  const [row] = await ctx.db
    .insert(mediaAssets)
    .values({
      ownerUserId,
      kind,
      storageKey: `secret/${crypto.randomUUID()}`,
      mimeType: "video/mp4",
      byteSize: 1,
    })
    .returning();
  return row!.id;
}

async function createRecipe(extra: object = {}) {
  const response = await ctx.alice
    .post("/api/recipes")
    .send({ ...body, ...extra });
  expect(response.status).toBe(201);
  return response.body.data;
}

const texts = (recipe: { instructions: { text: string }[] }) =>
  recipe.instructions.map((step) => step.text);

describe("recipes", () => {
  it("keeps reusable labels owner scoped and searchable without changing recipe versions", async () => {
    const first = await createRecipe({ title: "Family snack", labels: ["Sweet", "North Indian"] });
    const second = await createRecipe({ title: "Other version", labels: ["sweet"] });
    expect(first.labels).toEqual(["Sweet", "North Indian"]);
    expect(second.labels).toEqual(["Sweet"]);
    const mine = await ctx.alice.get("/api/recipes?view=labels");
    expect(mine.status).toBe(200);
    expect(mine.body.data).toEqual(expect.arrayContaining(["Sweet", "North Indian"]));
    const theirs = await ctx.bob.get("/api/recipes?view=labels");
    expect(theirs.body.data).not.toContain("Sweet");
    const search = await ctx.alice.get("/api/recipes/search?q=North%20Indian");
    expect(search.body.data.map((r: { id: string }) => r.id)).toContain(first.id);
    const updated = await ctx.alice.put(`/api/recipes/${first.id}`).send({ labels: [] });
    expect(updated.body.data.labels).toEqual([]);
    expect((await ctx.alice.get("/api/recipes?view=labels")).body.data).toContain("North Indian");
    expect((await ctx.alice.get(`/api/recipes/${second.id}`)).body.data.labels).toEqual(["Sweet"]);
    await ctx.alice.delete(`/api/recipes/${first.id}`);
    await ctx.alice.delete(`/api/recipes/${second.id}`);
  });
  it("registers job labels before processing so they remain reusable if a job fails", async () => {
    const source = await asset(ALICE, "original_video");
    const jobs = new DrizzleJobRepository(ctx.db as unknown as Database);
    const created = await jobs.create({ userId: ALICE }, source, undefined, undefined, ["Monsoon specials"]);
    expect(created?.status).toBe("queued");
    expect((await ctx.alice.get("/api/recipes?view=labels")).body.data).toContain("Monsoon specials");
    expect((await ctx.bob.get("/api/recipes?view=labels")).body.data).not.toContain("Monsoon specials");
  });
  it("creates, reads and lists with wording and order intact", async () => {
    const recipe = await createRecipe({
      instructions: [...body.instructions].reverse(),
    });
    expect(texts(recipe)).toEqual(["Wash", "Boil"]);
    expect(recipe.ingredients[0].quantity).toMatchObject(quantity);
    expect(recipe.instructions[1].timestamp).toBeUndefined();
    expect(recipe.lifecycle).toBe("candidate");

    const read = await ctx.alice.get(`/api/recipes/${recipe.id}`);
    expect(read.body.data).toEqual(recipe);
    expect((await ctx.alice.get("/api/recipes")).body.meta.total).toBe(1);
  });

  it("returns lightweight owner-scoped summaries with validated source filters", async () => {
    const internet = await createRecipe({ title: "Internet test", description: "Source: Internet" });
    const family = await createRecipe({ title: "Family test" });
    const other = await ctx.bob.post("/api/recipes").send({ ...body, title: "Other owner's internet", description: "Source: Internet" });
    expect(other.status).toBe(201);
    const result = await ctx.alice.get("/api/recipes?view=summary&source=internet&pageSize=50");
    expect(result.status).toBe(200);
    expect(result.body.data.map((item: { id: string }) => item.id)).toContain(internet.id);
    expect(result.body.data.map((item: { id: string }) => item.id)).not.toContain(family.id);
    expect(result.body.data.map((item: { id: string }) => item.id)).not.toContain(other.body.data.id);
    expect(result.body.data[0]).not.toHaveProperty("ingredients");
    expect(result.body.data[0]).not.toHaveProperty("evidence");
    expect((await ctx.alice.get("/api/recipes?view=summary&contributorId=invalid")).status).toBe(422);
    expect((await ctx.alice.get("/api/recipes?source=internet")).status).toBe(422);
    expect((await ctx.alice.get(`/api/recipes?view=summary&source=internet&contributorId=${MISSING}`)).status).toBe(422);
    expect((await ctx.bob.delete(`/api/recipes/${other.body.data.id}`)).status).toBe(204);
  });

  it("preserves media, evidence, attribution, collections and content on partial update", async () => {
    const video = await asset(ALICE, "original_video");
    const contributor = await ctx.alice
      .post("/api/contributors")
      .send({ displayName: "Mummy" });
    const collection = await ctx.alice
      .post("/api/collections")
      .send({ name: "Home" });
    const recipe = await createRecipe({
      originalVideoAssetId: video,
      contributorId: contributor.body.data.id,
      collectionIds: [collection.body.data.id],
    });
    await ctx.db.insert(evidenceItems).values({
      recipeVersionId: recipe.id,
      kind: "contributor_speech",
      certainty: "confirmed",
      videoAssetId: video,
    });

    const response = await ctx.alice
      .put(`/api/recipes/${recipe.id}`)
      .send({ title: "Mummy's dal" });
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      title: "Mummy's dal",
      originalVideoAssetId: video,
      contributorId: contributor.body.data.id,
      ingredients: recipe.ingredients,
      instructions: recipe.instructions,
    });
    expect(
      await ctx.db
        .select()
        .from(evidenceItems)
        .where(eq(evidenceItems.recipeVersionId, recipe.id)),
    ).toHaveLength(1);
    const inCollection = await ctx.alice.get(
      `/api/recipes/search?q=dal&collectionId=${collection.body.data.id}`,
    );
    expect(inCollection.body.meta.total).toBe(1);
    expect(JSON.stringify(response.body)).not.toContain("secret/");
  });

  it("keeps row data when content is edited or reordered", async () => {
    const recipe = await createRecipe();
    const checkpoint = await asset(ALICE, "visual_checkpoint");
    const [wash, boil] = recipe.instructions;
    await ctx.db
      .update(instructions)
      .set({ checkpointAssetId: checkpoint })
      .where(eq(instructions.id, wash.id));
    const url = `/api/recipes/${recipe.id}`;
    const checkpointOf = async (id: string) =>
      (
        await ctx.db.select().from(instructions).where(eq(instructions.id, id))
      )[0]?.checkpointAssetId;

    // Swap the steps without resending the timestamp.
    const swapped = await ctx.alice.put(url).send({
      instructions: [
        { position: 1, text: "Boil" },
        { position: 2, text: "Wash" },
      ],
    });
    expect(texts(swapped.body.data)).toEqual(["Boil", "Wash"]);
    expect(swapped.body.data.instructions[1]).toMatchObject({
      id: wash.id,
      timestamp: wash.timestamp,
    });
    expect(await checkpointOf(wash.id)).toBe(checkpoint);

    // Reword in place.
    const reworded = await ctx.alice.put(url).send({
      instructions: [
        { position: 1, text: "Boil" },
        { id: wash.id, position: 2, text: "Wash twice" },
      ],
    });
    expect(reworded.body.data.instructions[1].id).toBe(wash.id);
    expect(await checkpointOf(wash.id)).toBe(checkpoint);

    // Dropping the step would lose the checkpoint, so nothing changes.
    const dropped = await ctx.alice.put(url).send({
      title: "Changed",
      instructions: [{ position: 1, text: "Boil" }],
    });
    expect(dropped.status).toBe(409);
    const after = await ctx.alice.get(url);
    expect(after.body.data.title).toBe("Dal");
    expect(texts(after.body.data)).toEqual(["Boil", "Wash twice"]);
    expect(after.body.data.instructions[0].id).toBe(boil.id);
  });

  it("keeps the contributor's words when an ingredient is edited or moved", async () => {
    const recipe = await createRecipe();
    const response = await ctx.alice.put(`/api/recipes/${recipe.id}`).send({
      ingredients: [
        { position: 1, name: "toor dal" },
        {
          position: 2,
          name: "haldi",
          quantity: {
            displayText: "a pinch",
            source: "user_edit",
            certainty: "confirmed",
          },
        },
        { position: 3, name: "salt" },
      ],
    });
    expect(
      response.body.data.ingredients.map((i: { name: string }) => i.name),
    ).toEqual(["toor dal", "haldi", "salt"]);
    expect(response.body.data.ingredients[1].quantity).toMatchObject({
      displayText: "a pinch",
      originalSpokenText: "thoda sa",
      source: "user_edit",
    });
  });

  it("preserves the same ingredient and spoken words when it is renamed", async () => {
    const recipe = await createRecipe();
    const [first, second] = recipe.ingredients;
    const response = await ctx.alice.put(`/api/recipes/${recipe.id}`).send({
      ingredients: [
        { id: first.id, position: 1, name: "turmeric", quantity: { displayText: "a little", source: "user_edit", certainty: "confirmed" } },
        { id: second.id, position: 2, name: second.name },
      ],
    });
    expect(response.status).toBe(200);
    expect(response.body.data.ingredients[0]).toMatchObject({ id: first.id, name: "turmeric", quantity: { originalSpokenText: "thoda sa" } });
    const unsafe = await ctx.alice.put(`/api/recipes/${recipe.id}`).send({ ingredients: [{ position: 1, name: "renamed again" }] });
    expect(unsafe.status).toBe(409);
  });

  it("reorders instructions atomically in the repository", async () => {
    const recipe = await createRecipe();
    const [first, second] = recipe.instructions.map(
      (step: { id: string }) => step.id,
    );
    const auth = { userId: ALICE };

    await ctx.recipes.reorderInstructions(auth, recipe.id, [second, first]);
    expect(texts((await ctx.recipes.findById(auth, recipe.id))!)).toEqual([
      "Boil",
      "Wash",
    ]);

    for (const ids of [[first], [first, first], [first, MISSING]]) {
      await expect(
        ctx.recipes.reorderInstructions(auth, recipe.id, ids),
      ).rejects.toMatchObject({
        code: "CONFLICT",
      });
    }
    await expect(
      ctx.recipes.reorderInstructions({ userId: BOB }, recipe.id, [
        first,
        second,
      ]),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(texts((await ctx.recipes.findById(auth, recipe.id))!)).toEqual([
      "Boil",
      "Wash",
    ]);
  });

  it("archives instead of deleting", async () => {
    const recipe = await createRecipe();
    const url = `/api/recipes/${recipe.id}`;
    expect((await ctx.alice.delete(url)).status).toBe(204);
    expect((await ctx.alice.get(url)).status).toBe(404);
    expect((await ctx.alice.put(url).send({ title: "x" })).status).toBe(404);
    expect((await ctx.alice.delete(url)).status).toBe(404);
    const [row] = await ctx.db
      .select()
      .from(recipeVersions)
      .where(eq(recipeVersions.id, recipe.id));
    expect(row?.lifecycle).toBe("archived");
  });

  it("blocks cross-owner access and references, rolling back the whole write", async () => {
    const recipe = await createRecipe();
    const url = `/api/recipes/${recipe.id}`;
    for (const response of [
      await ctx.bob.get(url),
      await ctx.bob.put(url).send({ title: "Stolen" }),
      await ctx.bob.delete(url),
    ]) {
      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe("RECIPE_NOT_FOUND");
    }
    expect((await ctx.bob.get("/api/recipes")).body.meta.total).toBe(0);

    const contributor = await ctx.bob
      .post("/api/contributors")
      .send({ displayName: "Bob mum" });
    const collection = await ctx.bob
      .post("/api/collections")
      .send({ name: "Bob's" });
    const video = await asset(BOB, "original_video");
    const before = (await ctx.alice.get("/api/recipes")).body.meta.total;
    for (const reference of [
      { contributorId: contributor.body.data.id },
      { collectionIds: [collection.body.data.id] },
      { originalVideoAssetId: video },
      { dishFamilyId: MISSING },
    ]) {
      expect(
        (
          await ctx.alice
            .post("/api/recipes")
            .send({ title: "x", ...reference })
        ).status,
      ).toBe(404);
      expect(
        (await ctx.alice.put(url).send({ title: "y", ...reference })).status,
      ).toBe(404);
    }
    expect((await ctx.alice.get("/api/recipes")).body.meta.total).toBe(before);
    expect((await ctx.alice.get(url)).body.data.title).toBe("Dal");
  });

  it("stores evidence by role, retains omitted links, and rejects other recipes' evidence", async () => {
    const video = await asset(ALICE, "original_video");
    const recipe = await createRecipe({ originalVideoAssetId: video });
    const other = await createRecipe();
    const [evidence] = await ctx.db.insert(evidenceItems).values({ recipeVersionId: recipe.id, kind: "contributor_speech", certainty: "confirmed", excerpt: "thoda sa" }).returning();
    const [foreign] = await ctx.db.insert(evidenceItems).values({ recipeVersionId: other.id, kind: "contributor_speech", certainty: "confirmed" }).returning();
    const [observation] = await ctx.db.insert(visualObservations).values({ videoAssetId: video, description: "a pinch" }).returning();
    const [first, second] = recipe.ingredients;
    const [step, next] = recipe.instructions;
    const url = `/api/recipes/${recipe.id}`;
    const saved = await ctx.alice.put(url).send({
      ingredients: [
        { id: first.id, position: 1, name: first.name, evidenceIds: [evidence!.id], quantity: { ...quantity, evidenceIds: [evidence!.id] }, aiQuantitySuggestion: { displayText: "a pinch", rationale: "visible", certainty: "probable", evidenceIds: [evidence!.id] } },
        { id: second.id, position: 2, name: second.name },
      ],
      instructions: [
        { id: step.id, position: 1, text: step.text, evidenceIds: [evidence!.id], visualObservationIds: [observation!.id] },
        { id: next.id, position: 2, text: next.text },
      ],
    });
    expect(saved.status).toBe(200);
    expect(saved.body.data.ingredients[0]).toMatchObject({ evidenceIds: [evidence!.id], quantity: { evidenceIds: [evidence!.id] }, aiQuantitySuggestion: { evidenceIds: [evidence!.id] } });
    expect(saved.body.data.instructions[0]).toMatchObject({ evidenceIds: [evidence!.id], visualObservationIds: [observation!.id] });
    expect(saved.body.data.evidence).toEqual([expect.objectContaining({ id: evidence!.id, kind: "contributor_speech", excerpt: "thoda sa" })]);
    expect(saved.body.data.visualObservations).toEqual([expect.objectContaining({ id: observation!.id, description: "a pinch", videoAssetId: video })]);
    expect(JSON.stringify(saved.body.data)).not.toContain("storageKey");
    expect((await ctx.bob.get(url)).status).toBe(404);
    const edited = await ctx.alice.put(url).send({ ingredients: [{ id: first.id, position: 1, name: "turmeric" }, { id: second.id, position: 2, name: second.name }] });
    expect(edited.status).toBe(200);
    expect(edited.body.data.ingredients[0]).toMatchObject({ evidenceIds: [evidence!.id], quantity: { evidenceIds: [evidence!.id] }, aiQuantitySuggestion: { evidenceIds: [evidence!.id] } });
    expect(edited.body.data.evidence[0].id).toBe(evidence!.id);
    expect(edited.body.data.visualObservations[0].id).toBe(observation!.id);
    const changedSuggestion = await ctx.alice.put(url).send({ ingredients: [
      { id: first.id, position: 1, name: "turmeric", aiQuantitySuggestion: { displayText: "one cup", rationale: "changed", certainty: "probable" } },
      { id: second.id, position: 2, name: second.name },
    ] });
    expect(changedSuggestion.status).toBe(409);
    const rejected = await ctx.alice.put(url).send({ title: "Must roll back", instructions: [{ id: step.id, position: 1, text: step.text, evidenceIds: [foreign!.id] }, { id: next.id, position: 2, text: next.text }] });
    expect(rejected.status).toBe(404);
    expect((await ctx.alice.get(url)).body.data.title).toBe("Dal");
  });

  it("never exposes an observation linked to another owner's video", async () => {
    const ownedVideo = await asset(ALICE, "original_video");
    const foreignVideo = await asset(BOB, "original_video");
    const recipe = await createRecipe({ originalVideoAssetId: ownedVideo });
    const [foreignObservation] = await ctx.db.insert(visualObservations).values({ videoAssetId: foreignVideo, description: "private observation" }).returning();
    await ctx.db.insert(instructionObservationLinks).values({ instructionId: recipe.instructions[0].id, observationId: foreignObservation!.id });
    const response = await ctx.alice.get(`/api/recipes/${recipe.id}`);
    expect(response.status).toBe(200);
    expect(response.body.data.visualObservations).toEqual([]);
    expect(response.body.data.instructions[0].visualObservationIds).toEqual([]);
    expect(JSON.stringify(response.body)).not.toContain("private observation");
  });

  it("never exposes another recipe's evidence even if a bad link exists", async () => {
    const recipe = await createRecipe();
    const other = await ctx.bob.post("/api/recipes").send({ title: "Private recipe" });
    const [privateEvidence] = await ctx.db.insert(evidenceItems).values({ recipeVersionId: other.body.data.id, kind: "contributor_speech", certainty: "confirmed", excerpt: "private speech" }).returning();
    await ctx.db.insert(ingredientEvidenceLinks).values({ ingredientId: recipe.ingredients[0].id, evidenceId: privateEvidence!.id, role: "ingredient" });
    const response = await ctx.alice.get(`/api/recipes/${recipe.id}`);
    expect(response.status).toBe(200);
    expect(response.body.data.ingredients[0].evidenceIds).toEqual([]);
    expect(JSON.stringify(response.body)).not.toContain("private speech");
  });

  it("rejects invalid content", async () => {
    const step = { position: 1, text: "a" };
    for (const invalid of [
      {},
      { title: "" },
      { title: "x", instructions: [step, step] },
      { title: "x", instructions: [{ ...step, position: 3_000_000_000 }] },
      {
        title: "x",
        instructions: [
          {
            ...step,
            timestamp: {
              startSeconds: 5,
              endSeconds: 5,
              certainty: "confirmed",
            },
          },
        ],
      },
    ]) {
      const response = await ctx.alice.post("/api/recipes").send(invalid);
      expect(response.status).toBe(422);
      expect(response.body.error.code).toBe("VALIDATION_ERROR");
    }
    expect((await ctx.alice.get("/api/recipes/abc")).status).toBe(422);
    expect(
      (await ctx.alice.put(`/api/recipes/${MISSING}`).send({ title: 1 }))
        .status,
    ).toBe(422);
  });
});
