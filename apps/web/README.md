# Tadka web app

The web app is the Next.js interface for Tadka’s family cookbook. It uses Cognito for account sign-in and calls the Express API for account-backed data. Guest browsing uses seeded cookbook content and browser storage instead of the account API.

## User flows

- `/` opens sign-in. **Try without login** opens `/home` with recipes, contributors, and collections already available.
- Guest users can browse and use cookbook features. Their edits are stored separately in browser storage; starting guest mode again seeds a fresh guest cookbook.
- Signed-in users enter their own cookbook. They can preserve a recipe, review and edit it, assign contributors and labels, organize recipes into collections, and use recipe search and the assistant.
- Ingredient selection on Search narrows results to recipes containing at least one selected ingredient and orders them by remaining missing ingredients.
- Guest recipe capture stays in the browser and does not upload a video for server processing.

## Run locally

From the repository root:

```bash
corepack pnpm install
corepack pnpm --filter @tadka/web dev
```

Open [http://localhost:3000](http://localhost:3000). Guest browsing works without the API or Cognito configuration.

For account-backed features, copy `apps/web/.env.example` to `apps/web/.env.local` and configure:

- `NEXT_PUBLIC_API_BASE_URL` — Express API base URL (defaults to `http://localhost:3001/api`).
- `NEXT_PUBLIC_AWS_REGION` — Cognito region.
- `NEXT_PUBLIC_COGNITO_USER_POOL_ID` — Cognito user pool ID.
- `NEXT_PUBLIC_COGNITO_USER_POOL_CLIENT_ID` — Cognito app client ID.

The API must also be configured to trust the same Cognito user pool and the web origin. See [`../../README.md`](../../README.md) and [`../api/README.md`](../api/README.md).

## Checks

```bash
corepack pnpm --filter @tadka/web typecheck
corepack pnpm --filter @tadka/web build
```

## Boundaries

- Use `@tadka/contracts` for shared DTOs and request schemas.
- Account data goes through the authenticated API; do not access PostgreSQL or private storage from the browser.
- Do not put provider credentials, internal processing payloads, or storage keys in frontend code.
