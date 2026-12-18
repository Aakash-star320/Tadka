# Tadka API

The API is an Express service for authenticated cookbook data and private media operations. It validates requests with schemas from `@tadka/contracts`, derives identity from Cognito bearer tokens, scopes reads and writes to the authenticated owner, and delegates persistence to repositories in `@tadka/db`.

## Responsibilities

- Recipes: create, list, search, read, update, and archive recipe versions.
- Contributors: create, list, read, update, and archive contributor records while preserving attribution history.
- Collections: create, list, update, archive, and manage recipe membership.
- Media and jobs: create private upload intents, confirm uploads, and create/read processing jobs.
- Cooking assistance: ask recipe-specific questions and request short-lived playback of a step’s video moment.
- Health: `GET /health` returns service status without requiring authentication.

Protected application routes require a valid Cognito access token. Client requests do not supply owner IDs. The API never exposes private S3 object keys. The complete route and payload contract is in [`../../docs/api-contract.md`](../../docs/api-contract.md).

## Run locally

Install workspace dependencies from the repository root:

```bash
corepack pnpm install
```

Copy the root `.env.example` to `.env`. Configure `DATABASE_URL`, Cognito values, `WEB_ORIGIN`, `AWS_REGION`, and `S3_MEDIA_BUCKET`. Database migrations must be applied before using data-backed routes. Then start the service from the repository root:

```bash
corepack pnpm --filter @tadka/api dev
```

The default port is `3001`. Set `PORT` to override it. Recipe assistant and step-clip handlers start Python scripts from `apps/ai-service`; install that service’s dependencies and FFmpeg for these features. Set `ASSISTANT_PYTHON` if Python is not at the repository’s default `.venv` path. AWS credentials must be provided through the standard AWS credential chain or local development environment; production should use a role. Do not commit `.env` or credentials.

## Commands

Run from the repository root:

```bash
corepack pnpm --filter @tadka/api typecheck
corepack pnpm --filter @tadka/api test
corepack pnpm --filter @tadka/api lint
corepack pnpm --filter @tadka/api build
```

## Implementation boundaries

- Import DTOs and validators from `@tadka/contracts`; do not create parallel copies.
- Pass `AuthContext` to application repository operations and owner-scope every query.
- Validate request bodies, route IDs, query values, timestamps, and ordering before repository access.
- Keep provider-specific processing in `apps/ai-service`.
- Keep PostgreSQL schema and migrations in `packages/db`; schema changes require an approved decision.
- Register `/api/recipes/search` before `/api/recipes/:recipeId`.
