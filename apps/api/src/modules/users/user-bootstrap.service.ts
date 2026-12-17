import type { AuthContext } from "@tadka/contracts";

/** Persistence adapter owned by the database layer. */
export interface UserBootstrapRepository {
  ensureUser(auth: AuthContext): Promise<void>;
}

/** Ensures a local user mirror exists after authentication succeeds. */
export class UserBootstrapService {
  public constructor(private readonly users: UserBootstrapRepository) {}

  public async bootstrap(auth: AuthContext): Promise<void> {
    await this.users.ensureUser(auth);
  }
}
