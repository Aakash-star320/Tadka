# Tadka

Tadka is a family cookbook for preserving recipes, the people who shared them, and the details that distinguish one family’s version from another. It supports recipe capture and review, contributor attribution, collections, ingredient-based discovery, and cooking questions grounded in saved recipes.

## Product overview

### Browse as a guest

The entry page is sign-in. **Try without login** opens the same cookbook experience with a prefilled set of recipes, contributors, and collections. Guest changes are held in browser storage and kept separate from account data. Guest recipe capture uses a local flow; it does not upload a video for server processing.

### Use an account

Sign-in uses Amazon Cognito. An account starts with its own cookbook and can preserve a cooking video, review and edit the resulting recipe, attribute it to a contributor, apply labels, organize recipes into collections, and ask questions about saved cooking knowledge. Account data is stored through the authenticated API and PostgreSQL; original media is stored privately in S3.

### Cookbook principles

- Contributor speech, visual observations, AI inferences, user edits, and general advice stay separately attributable.
- Natural quantity wording such as “thoda sa,” “one handful,” and “salt to taste” is preserved.
- Contributor-specific recipe versions remain distinct and are never silently merged.
- Generated recipe candidates require user review before approval.
- Original videos remain private. Playback uses short-lived authorized URLs; storage keys are never exposed to the browser.

## Repository layout

| Path | Responsibility |
| --- | --- |
| `apps/web` | Next.js interface, Cognito sign-in, guest cookbook, recipe and collection flows |
| `apps/api` | Express API, authentication, validation, owner-scoped application services |
| `apps/ai-service` | Internal processing worker, transcription and recipe extraction adapters, assistant services |
| `packages/contracts` | Shared Zod validation, DTOs, auth context, and repository interfaces |
| `packages/db` | PostgreSQL schema, Drizzle client, and migrations |
| `docs` | Architecture, API contract, and product decision records |

The web app calls the API for account data. It does not receive provider secrets or direct access to private storage. The processing worker is internal and does not expose a public HTTP API.

## Requirements

- Node.js compatible with the installed Next.js and TypeScript toolchain.
- Corepack and pnpm 10 (the repository declares `pnpm@10.0.0`).
- Python for the API’s assistant and video-clip helpers. Python and FFmpeg are also needed for video processing; see [`apps/ai-service/README.md`](apps/ai-service/README.md).
- Configured Cognito, PostgreSQL, AWS S3, and any selected AI providers for account-backed processing. Guest browsing only needs the web app.

## Quick start: web app

Install workspace dependencies and start Next.js from the repository root:

```bash
corepack pnpm install
corepack pnpm --filter @tadka/web dev
```

Open [http://localhost:3000](http://localhost:3000). Choose **Try without login** to explore seeded cookbook content without configuring backend services.

To sign in, copy `apps/web/.env.example` to `apps/web/.env.local` and set the Cognito region, user pool ID, app client ID, and API base URL. The frontend Cognito values must match the API’s Cognito configuration.

## Run the account-backed services

### 1. Configure environment

Copy the root `.env.example` to `.env` and configure at least:

- `DATABASE_URL` for PostgreSQL.
- `COGNITO_REGION`, `COGNITO_USER_POOL_ID`, and `COGNITO_APP_CLIENT_ID`.
- `WEB_ORIGIN` (usually `http://localhost:3000`).
- `AWS_REGION` and `S3_MEDIA_BUCKET` for private media storage.
- `ASSISTANT_PYTHON` if the API should use a Python executable outside its default `apps/ai-service/.venv` location.

Use `apps/web/.env.example` for public frontend settings. Set secrets only in ignored local environment files or a secrets manager; never commit them.

### 2. Apply database migrations

The database package contains the PostgreSQL schema and committed Drizzle migrations. Set `DATABASE_URL` in the root `.env`, then run:

```bash
corepack pnpm --filter @tadka/db db:migrate
```

The database client validates TLS with the RDS CA bundle checked into `packages/db/certs`; use a database host whose certificate matches that bundle.

### 3. Start the API and web app

In separate terminals, from the repository root:

```bash
corepack pnpm --filter @tadka/api dev
```

```bash
corepack pnpm --filter @tadka/web dev
```

The API listens on port `3001` by default; the web app uses `NEXT_PUBLIC_API_BASE_URL` (defaults to `http://localhost:3001/api`). The API requires a working database, Cognito configuration, AWS region, private media bucket, and matching `WEB_ORIGIN`. It starts Python helpers for recipe assistance and step-clip playback; install the AI service requirements and FFmpeg for these features. Set `ASSISTANT_PYTHON` if the Python executable is not at `apps/ai-service/.venv`.

### 4. Run the processing worker when needed

The processing worker runs separately from the API and web app. Install `apps/ai-service/requirements.txt`, install FFmpeg, configure the worker environment, and follow the mode and provider instructions in [`apps/ai-service/README.md`](apps/ai-service/README.md). The worker needs database access and server-side AWS permissions. Do not run its development mode in production.

## Workspace commands

Run from the repository root:

```bash
corepack pnpm -r typecheck
corepack pnpm --filter @tadka/web build
corepack pnpm --filter @tadka/api test
corepack pnpm --filter @tadka/api lint
```

Start an individual service with `corepack pnpm --filter @tadka/<package> dev`; available package scripts are defined in each package’s `package.json`. Python worker tests and instructions are in `apps/ai-service/README.md`.

## Architecture and API

- [Architecture](docs/architecture.md) describes service ownership, media privacy, data lifecycle, and domain invariants.
- [API contract](docs/api-contract.md) documents request validation and response envelopes.
- [Decisions](docs/decisions.md) records product and infrastructure choices.
- [API README](apps/api/README.md), [web README](apps/web/README.md), [database README](packages/db/README.md), and [AI service README](apps/ai-service/README.md) have service-specific details.

The API uses authenticated, owner-scoped routes for recipes, contributors, collections, uploads, processing jobs, recipe questions, and short-lived step clips. Shared request schemas and DTOs live in `@tadka/contracts`; do not duplicate them in a service. Database schema changes require an approved decision and migration.
