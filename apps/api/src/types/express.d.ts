import type { AuthContext } from "@tadka/contracts";

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export {};
