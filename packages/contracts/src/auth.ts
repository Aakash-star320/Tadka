import { z } from "zod";
/** The only authentication detail services and repositories may depend on. */
export const authContextSchema = z.object({
  /** External identity-provider subject; it is deliberately opaque. */
  userId: z.string().min(1).max(255),
  sessionId: z.string().min(1).optional(),
});
export type AuthContext = z.infer<typeof authContextSchema>;

export interface AuthenticatedRequestContext {
  auth: AuthContext;
}
