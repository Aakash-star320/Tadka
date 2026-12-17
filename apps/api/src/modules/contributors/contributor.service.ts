import type {
  AuthContext,
  ContributorRepository,
  CreateContributorInput,
  Id,
  PageQuery,
  UpdateContributorInput,
} from "@tadka/contracts";
import { AppError } from "../../errors.js";

export class ContributorService {
  public constructor(private readonly contributors: ContributorRepository) {}

  public async create(auth: AuthContext, input: CreateContributorInput) {
    return this.contributors.create(auth, input);
  }

  public async get(auth: AuthContext, contributorId: Id) {
    const contributor = await this.contributors.findById(auth, contributorId);
    if (!contributor)
      throw new AppError(404, "CONTRIBUTOR_NOT_FOUND", "Contributor not found");
    return contributor;
  }

  public async list(auth: AuthContext, query: PageQuery) {
    return this.contributors.list(auth, query);
  }

  public async update(
    auth: AuthContext,
    contributorId: Id,
    input: UpdateContributorInput,
  ) {
    return this.contributors.update(auth, contributorId, input);
  }

  public async archive(auth: AuthContext, contributorId: Id) {
    return this.contributors.archive(auth, contributorId);
  }
}