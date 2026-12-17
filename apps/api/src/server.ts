import "dotenv/config";
import { createApp } from "./app.js";
import { createSupabaseAuthenticator } from "./middleware/authenticate.js";

/** Database repository wiring is added with the first migration implementation. */
const missingRepository = new Proxy({}, { get: () => { throw new Error("Database repositories are not wired yet"); } });
const app = createApp({
  authenticate: createSupabaseAuthenticator({
    issuer: process.env.AUTH_ISSUER ?? "",
    jwksUrl: process.env.AUTH_JWKS_URL ?? "",
    audience: process.env.AUTH_AUDIENCE ?? "authenticated",
  }),
  contributorRepository: missingRepository as never,
});
app.listen(Number(process.env.PORT ?? 3001));
