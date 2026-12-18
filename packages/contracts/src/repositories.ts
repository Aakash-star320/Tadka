import type {
  CreateRecipeInput,
  CreateContributorInput,
  CreateCollectionInput,
  PageQuery,
  RecipeSearchQuery,
  RecipeListQuery,
  RecipeSummary,
  UpdateRecipeInput,
  UpdateContributorInput,
  UpdateCollectionInput,
} from "./api.js";
import type { AuthContext } from "./auth.js";
import type { Collection, Contributor, Id, RecipeVersion } from "./domain.js";

export type RepositoryErrorCode =
  | "NOT_FOUND"
  | "FORBIDDEN"
  | "CONFLICT"
  | "INVALID_STATE";

export class RepositoryError extends Error {
  public constructor(
    public readonly code: RepositoryErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export interface TransactionRunner {
  transaction<T>(work: () => Promise<T>): Promise<T>;
}

export interface RecipeRepository {
  create(auth: AuthContext, input: CreateRecipeInput): Promise<RecipeVersion>;
  findById(auth: AuthContext, recipeId: Id): Promise<RecipeVersion | null>;
  list(auth: AuthContext, query: PageQuery): Promise<{ items: RecipeVersion[]; total: number }>;
  listSummaries(auth: AuthContext, query: RecipeListQuery): Promise<{ items: RecipeSummary[]; total: number }>;
  listLabels?(auth: AuthContext): Promise<string[]>;
  search(
    auth: AuthContext,
    query: RecipeSearchQuery,
  ): Promise<{ items: RecipeVersion[]; total: number }>;
  update(
    auth: AuthContext,
    recipeId: Id,
    input: UpdateRecipeInput,
  ): Promise<RecipeVersion>;
  reorderInstructions(auth: AuthContext, recipeId: Id, instructionIdsInOrder: Id[]): Promise<void>;
  archive(auth: AuthContext, recipeId: Id): Promise<void>;
}

/** Reordering and any position normalization execute in one database transaction. */
export interface RecipeWriteRepository extends RecipeRepository, TransactionRunner {}

export interface ContributorRepository {
  create(auth: AuthContext, input: CreateContributorInput): Promise<Contributor>;
  findById(auth: AuthContext, contributorId: Id): Promise<Contributor | null>;
  list(auth: AuthContext, query: PageQuery): Promise<{ items: Contributor[]; total: number }>;
  update(auth: AuthContext, contributorId: Id, input: UpdateContributorInput): Promise<Contributor>;
  archive(auth: AuthContext, contributorId: Id): Promise<void>;
}

export interface CollectionRepository {
  create(auth: AuthContext, input: CreateCollectionInput): Promise<Collection>;
  findById(auth: AuthContext, collectionId: Id): Promise<Collection | null>;
  list(auth: AuthContext, query: PageQuery): Promise<{ items: Collection[]; total: number }>;
  update(auth: AuthContext, collectionId: Id, input: UpdateCollectionInput): Promise<Collection>;
  archive(auth: AuthContext, collectionId: Id): Promise<void>;
  addRecipe(auth: AuthContext, collectionId: Id, recipeId: Id): Promise<void>;
  removeRecipe(auth: AuthContext, collectionId: Id, recipeId: Id): Promise<void>;
}
