import type {
  AuthContext,
  CreateRecipeInput,
  Id,
  PageQuery,
  RecipeRepository,
  RecipeSearchQuery,
  UpdateRecipeInput,
} from "@tadka/contracts";
import { AppError, MissingResourceError } from "../../errors.js";

export class RecipeService {
  public constructor(private readonly recipes: RecipeRepository) {}

  public async create(auth: AuthContext, input: CreateRecipeInput) {
    assertStorableContent(input);
    return this.recipes.create(auth, input);
  }

  public async get(auth: AuthContext, recipeId: Id) {
    const recipe = await this.recipes.findById(auth, recipeId);
    if (!recipe) throw new MissingResourceError("Recipe");
    return recipe;
  }

  public async list(auth: AuthContext, query: PageQuery) {
    return this.recipes.list(auth, query);
  }

  public async search(auth: AuthContext, query: RecipeSearchQuery) {
    return this.recipes.search(auth, query);
  }

  public async update(
    auth: AuthContext,
    recipeId: Id,
    input: UpdateRecipeInput,
  ) {
    assertStorableContent(input);
    return this.recipes.update(auth, recipeId, input);
  }

  public async archive(auth: AuthContext, recipeId: Id) {
    return this.recipes.archive(auth, recipeId);
  }
}

function assertStorableContent({
  ingredients = [],
  instructions = [],
}: UpdateRecipeInput) {
  for (const items of [ingredients, instructions]) {
    if (new Set(items.map((item) => item.position)).size !== items.length) {
      throw new AppError(
        422,
        "VALIDATION_ERROR",
        "Positions must be unique within a list",
      );
    }
  }
  // The approved schema has no columns for these links. Refuse rather than drop them.
  const hasUnstorableLink =
    ingredients.some(
      (i) => i.evidenceIds.length || i.quantity?.evidenceIds.length,
    ) ||
    instructions.some(
      (i) => i.evidenceIds.length || i.visualObservationIds.length,
    );
  if (hasUnstorableLink) {
    throw new AppError(
      422,
      "VALIDATION_ERROR",
      "Evidence and visual observation links cannot be saved yet",
    );
  }
}