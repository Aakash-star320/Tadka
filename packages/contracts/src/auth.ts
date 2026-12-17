import { z } from "zod";
import { idSchema } from "./domain.js";

/** The only authentication detail services and repositories may depend on. */
export const authContextSchema = z.object({
  userId: idSchema,
  sessionId: z.string().min(1).optional(),
});
export type AuthContext = z.infer<typeof authContextSchema>;

export interface AuthenticatedRequestContext {
  auth: AuthContext;
}
