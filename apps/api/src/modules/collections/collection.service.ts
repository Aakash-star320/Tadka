import type {
  AuthContext,
  CollectionRepository,
  CreateCollectionInput,
  Id,
  PageQuery,
  UpdateCollectionInput,
} from "@tadka/contracts";
import { MissingResourceError } from "../../errors.js";

export class CollectionService {
  public constructor(private readonly collections: CollectionRepository) {}

  public async create(auth: AuthContext, input: CreateCollectionInput) {
    return this.collections.create(auth, input);
  }

  public async get(auth: AuthContext, collectionId: Id) {
    const collection = await this.collections.findById(auth, collectionId);
    if (!collection) throw new MissingResourceError("Collection");
    return collection;
  }

  public async list(auth: AuthContext, query: PageQuery) {
    return this.collections.list(auth, query);
  }

  public async update(
    auth: AuthContext,
    collectionId: Id,
    input: UpdateCollectionInput,
  ) {
    return this.collections.update(auth, collectionId, input);
  }

  public async archive(auth: AuthContext, collectionId: Id) {
    return this.collections.archive(auth, collectionId);
  }

  public async addRecipe(auth: AuthContext, collectionId: Id, recipeId: Id) {
    return this.collections.addRecipe(auth, collectionId, recipeId);
  }

  public async removeRecipe(auth: AuthContext, collectionId: Id, recipeId: Id) {
    return this.collections.removeRecipe(auth, collectionId, recipeId);
  }
}