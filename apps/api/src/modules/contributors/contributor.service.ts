import type { AuthContext, ContributorRepository, CreateContributorInput, Id } from "@tadka/contracts";
import { AppError } from "../../errors.js";

export class ContributorService {
  public constructor(private readonly contributors: ContributorRepository) {}

  public async create(auth: AuthContext, input: CreateContributorInput) {
    return this.contributors.create(auth, input);
  }

  public async get(auth: AuthContext, contributorId: Id) {
    const contributor = await this.contributors.findById(auth, contributorId);
    if (!contributor) throw new AppError(404, "CONTRIBUTOR_NOT_FOUND", "Contributor not found");
    return contributor;
  }
}
