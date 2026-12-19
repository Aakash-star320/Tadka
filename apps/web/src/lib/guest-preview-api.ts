import type {
  AssistantAnswer,
  CollectionDetail,
  ContributorDetail,
  RecipeDetail,
  RecipeSummary,
} from "@tadka/contracts";
import { ApiRequestError } from "./api-error";

const OWNER_ID = "00000000-0000-4000-8000-000000000001";
const STORAGE_KEY = "tadka:guest-preview-data:v1";
const now = () => new Date().toISOString();
const makeId = () => crypto.randomUUID();

type GuestState = {
  recipes: RecipeDetail[];
  contributors: ContributorDetail[];
  collections: CollectionDetail[];
  collectionRecipes: Record<string, string[]>;
};

const initialContributors: ContributorDetail[] = [
  { id: "00000000-0000-4000-8000-000000000101", ownerUserId: OWNER_ID, displayName: "Dadi", description: "A family contributor in the preview cookbook.", createdAt: now(), updatedAt: now() },
  { id: "00000000-0000-4000-8000-000000000102", ownerUserId: OWNER_ID, displayName: "Mummy", description: "A family contributor in the preview cookbook.", createdAt: now(), updatedAt: now() },
  { id: "00000000-0000-4000-8000-000000000103", ownerUserId: OWNER_ID, displayName: "Nani", description: "A family contributor in the preview cookbook.", createdAt: now(), updatedAt: now() },
  { id: "00000000-0000-4000-8000-000000000104", ownerUserId: OWNER_ID, displayName: "Papa", description: "A family contributor in the preview cookbook.", createdAt: now(), updatedAt: now() },
];

function makeRecipe(id: string, contributorId: string, title: string, labels: string[], ingredientNames: string[], instructions: string[]): RecipeDetail {
  const stamp = now();
  return {
    id,
    ownerUserId: OWNER_ID,
    contributorId,
    title,
    description: "Preview recipe. Changes in guest mode are saved only in this browser.",
    labels,
    lifecycle: "approved",
    ingredients: ingredientNames.map((name, index) => ({ id: `10000000-0000-4000-8000-${String(Number(id.slice(-12)) + index + 1).padStart(12, "0")}`, position: index + 1, name, evidenceIds: [] })),
    instructions: instructions.map((text, index) => ({ id: `20000000-0000-4000-8000-${String(Number(id.slice(-12)) + index + 1).padStart(12, "0")}`, position: index + 1, text, evidenceIds: [], visualObservationIds: [] })),
    createdAt: stamp,
    updatedAt: stamp,
  };
}

const initialCollections: CollectionDetail[] = [
  { id: "00000000-0000-4000-8000-000000000201", ownerUserId: OWNER_ID, name: "Family Favorites", description: "Beloved dishes for celebrations and everyday tables.", createdAt: now(), updatedAt: now() },
  { id: "00000000-0000-4000-8000-000000000202", ownerUserId: OWNER_ID, name: "Sunday Lunch", description: "A relaxed meal to bring everyone together.", createdAt: now(), updatedAt: now() },
];

function freshState(): GuestState {
  const contributors = structuredClone(initialContributors);
  const [dadi, mummy, nani, papa] = contributors;
  const recipes = [
    makeRecipe("00000000-0000-4000-8000-000000000001", dadi.id, "Gajar ka Halwa", ["Dessert", "Family favorite"], ["Carrots", "Milk", "Sugar", "Ghee", "Cardamom"], ["Wash, peel, and grate the carrots.", "Cook the carrots gently, stirring as they soften.", "Add milk and continue cooking until the mixture thickens.", "Stir in sugar, ghee, and cardamom to finish."]),
    makeRecipe("00000000-0000-4000-8000-000000000002", mummy.id, "Paneer Butter Masala", ["Dinner", "Family favorite"], ["Paneer", "Tomatoes", "Cream", "Butter", "Spices"], ["Prepare the tomato masala.", "Cook the masala until fragrant and smooth.", "Add paneer and finish with cream and butter."]),
    makeRecipe("00000000-0000-4000-8000-000000000003", nani.id, "Dal Makhani", ["Dinner", "Sunday lunch"], ["Whole urad dal", "Kidney beans", "Tomatoes", "Butter", "Cream"], ["Soak and cook the lentils until tender.", "Simmer with the tomato masala.", "Finish with butter and cream."]),
    makeRecipe("00000000-0000-4000-8000-000000000004", papa.id, "Aloo Paratha", ["Breakfast", "Sunday lunch"], ["Wheat flour", "Potatoes", "Green chilli", "Coriander"], ["Make a soft dough and prepare the potato filling.", "Fill and roll each paratha carefully.", "Cook on a hot pan until golden on both sides."]),
  ];
  const collections = structuredClone(initialCollections);
  return {
    recipes,
    contributors,
    collections,
    collectionRecipes: {
      [collections[0].id]: [recipes[0].id, recipes[1].id],
      [collections[1].id]: [recipes[2].id, recipes[3].id],
    },
  };
}

function readState(): GuestState {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved) return JSON.parse(saved) as GuestState;
  } catch { /* Use the preview seed when browser storage is unavailable. */ }
  return freshState();
}

function writeState(state: GuestState) {
  try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  catch { /* Guest changes remain usable for the current page session. */ }
}

function envelope<T>(data: T, page = 1, pageSize = 50, total = Array.isArray(data) ? data.length : 1) {
  return { success: true, data, meta: { page, pageSize, total } };
}

function pageItems<T>(items: T[], params: URLSearchParams) {
  const page = Math.max(1, Number(params.get("page") ?? 1));
  const pageSize = Math.min(50, Math.max(1, Number(params.get("pageSize") ?? 20)));
  return envelope(items.slice((page - 1) * pageSize, page * pageSize), page, pageSize, items.length);
}

function routeError(message: string, status = 404): never {
  throw new ApiRequestError(status, message);
}

export async function guestPreviewApi<T>(path: string, init: RequestInit = {}): Promise<T> {
  const [pathname, search = ""] = path.split("?", 2);
  const params = new URLSearchParams(search);
  const method = (init.method ?? "GET").toUpperCase();
  const body = init.body ? JSON.parse(String(init.body)) as Record<string, unknown> : {};
  const state = readState();
  let result: unknown;

  if (pathname === "/recipes" && method === "GET") {
    if (params.get("view") === "labels") {
      result = envelope([...new Set(state.recipes.flatMap((recipe) => recipe.labels ?? []))]);
    } else {
      let recipes = state.recipes;
      const contributorId = params.get("contributorId");
      if (contributorId) recipes = recipes.filter((recipe) => recipe.contributorId === contributorId);
      if (params.get("source") === "internet") recipes = recipes.filter((recipe) => recipe.description === "Source: Internet");
      const items: Array<RecipeSummary | RecipeDetail> = params.get("view") === "summary"
        ? recipes.map(({ id, title, description, contributorId, lifecycle, updatedAt, labels }) => ({ id, title, description, contributorId, lifecycle, updatedAt, labels }))
        : recipes;
      result = pageItems(items, params);
    }
  } else if (pathname === "/contributors" && method === "GET") {
    result = pageItems(state.contributors.filter((item) => !item.archivedAt), params);
  } else if (pathname === "/contributors" && method === "POST") {
    const stamp = now();
    const contributor: ContributorDetail = { id: makeId(), ownerUserId: OWNER_ID, displayName: String(body.displayName ?? "New contributor"), createdAt: stamp, updatedAt: stamp };
    state.contributors.push(contributor); writeState(state); result = envelope(contributor);
  } else if (pathname.startsWith("/contributors/") && method === "GET") {
    const contributor = state.contributors.find((item) => item.id === decodeURIComponent(pathname.slice("/contributors/".length)));
    result = contributor ? envelope(contributor) : routeError("Contributor not found.");
  } else if (pathname === "/collections" && method === "GET") {
    result = pageItems(state.collections, params);
  } else if (pathname === "/collections" && method === "POST") {
    const stamp = now();
    const collection: CollectionDetail = { id: makeId(), ownerUserId: OWNER_ID, name: String(body.name ?? "New collection"), ...(typeof body.description === "string" ? { description: body.description } : {}), createdAt: stamp, updatedAt: stamp };
    state.collections.push(collection); state.collectionRecipes[collection.id] = []; writeState(state); result = envelope(collection);
  } else if (pathname.startsWith("/collections/")) {
    const [, , rawId, action, recipeId] = pathname.split("/");
    const collectionId = decodeURIComponent(rawId ?? "");
    const collection = state.collections.find((item) => item.id === collectionId);
    if (!collection) routeError("Collection not found.");
    if (action === "recipes" && method === "POST" && !recipeId) {
      const selected = state.collectionRecipes[collectionId] ?? [];
      const selectedRecipeId = typeof body.recipeId === "string" ? body.recipeId : "";
      if (!state.recipes.some((item) => item.id === selectedRecipeId)) routeError("Recipe not found.");
      if (!selected.includes(selectedRecipeId)) selected.push(selectedRecipeId);
      state.collectionRecipes[collectionId] = selected;
      writeState(state); result = undefined;
    } else if (action === "recipes" && recipeId && method === "DELETE") {
      const selected = state.collectionRecipes[collectionId] ?? [];
      state.collectionRecipes[collectionId] = selected.filter((id) => id !== decodeURIComponent(recipeId));
      writeState(state); result = undefined;
    } else if (action === "recipes" && method === "GET") {
      const recipes = (state.collectionRecipes[collectionId] ?? []).map((id) => state.recipes.find((item) => item.id === id)).filter((item): item is RecipeDetail => Boolean(item));
      result = pageItems(recipes, params);
    } else if (!action && method === "GET") result = envelope({ ...collection, recipeIds: (state.collectionRecipes[collectionId] ?? []).filter((id) => state.recipes.some((recipe) => recipe.id === id)) });
    else if (!action && method === "PUT") {
      Object.assign(collection, body, { updatedAt: now() }); writeState(state); result = envelope(collection);
    } else if (!action && method === "DELETE") {
      state.collections = state.collections.filter((item) => item.id !== collectionId); delete state.collectionRecipes[collectionId]; writeState(state); result = undefined;
    } else routeError("This guest preview action is unavailable.");
  } else if (pathname.startsWith("/recipes/") && pathname.endsWith("/assistant") && method === "POST") {
    const recipeId = decodeURIComponent(pathname.split("/")[2] ?? "");
    const recipe = state.recipes.find((item) => item.id === recipeId);
    if (!recipe) routeError("Recipe not found.");
    if (body.voiceAction === "synthesize") result = envelope({ audio: "" });
    else if (body.voiceAction === "transcribe") routeError("Type your question to try the assistant in guest mode.", 422);
    else {
      const ingredients = recipe.ingredients.map((item) => item.name).join(", ");
      const answer: AssistantAnswer = {
        status: "answered",
        answer: `This preview recipe lists ${ingredients || "no ingredients yet"}. The guest cookbook does not include an original video, so I can only answer from the example recipe text.`,
        sources: recipe.ingredients.slice(0, 4).map((item) => ({ kind: "recipe_field" as const, recipe_item_type: "ingredient" as const, item_id: item.id!, field: "name" as const, label: "Ingredient", value: item.name })),
      };
      result = envelope(answer);
    }
  } else if (pathname.startsWith("/recipes/") && method === "GET") {
    const id = decodeURIComponent(pathname.slice("/recipes/".length));
    const recipe = state.recipes.find((item) => item.id === id);
    result = recipe ? envelope(recipe) : routeError("Recipe not found.");
  } else if (pathname.startsWith("/recipes/") && method === "PUT") {
    const id = decodeURIComponent(pathname.slice("/recipes/".length));
    const recipe = state.recipes.find((item) => item.id === id);
    if (!recipe) routeError("Recipe not found.");
    if (Array.isArray(body.ingredients)) recipe.ingredients = body.ingredients.map((item) => {
      const ingredient = item as RecipeDetail["ingredients"][number];
      return { ...ingredient, id: ingredient.id ?? makeId() };
    });
    if (Array.isArray(body.instructions)) recipe.instructions = body.instructions.map((item) => {
      const instruction = item as RecipeDetail["instructions"][number];
      return { ...instruction, id: instruction.id ?? makeId() };
    });
    Object.assign(recipe, { ...body, ingredients: recipe.ingredients, instructions: recipe.instructions, updatedAt: now() });
    writeState(state); result = envelope(recipe);
  } else if (pathname === "/guest/recipes" && method === "POST") {
    const stamp = now();
    const contributorId = typeof body.contributorId === "string" ? body.contributorId : undefined;
    const rawName = String(body.filename ?? "").replace(/\.[^/.]+$/, "").replace(/[_-]+/g, " ").trim();
    const title = rawName || "New family recipe";
    const recipe: RecipeDetail = {
      id: makeId(), ownerUserId: OWNER_ID, ...(contributorId ? { contributorId } : {}), title,
      description: "Guest preview only. No video was uploaded or processed.", labels: Array.isArray(body.labels) ? body.labels.filter((label): label is string => typeof label === "string") : [],
      lifecycle: "candidate", ingredients: [], instructions: [], createdAt: stamp, updatedAt: stamp,
    };
    state.recipes.unshift(recipe); writeState(state);
    result = envelope({ id: makeId(), sourceVideoAssetId: makeId(), ...(contributorId ? { contributorId } : {}), status: "candidate_ready", progressPercent: 100, recipeCandidateId: recipe.id, createdAt: stamp, updatedAt: stamp });
  } else routeError("This guest preview action is unavailable.");

  return result as T;
}
