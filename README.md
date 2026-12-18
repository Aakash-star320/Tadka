# Tadka

Tadka is a family recipe cookbook for preserving cooking knowledge, contributor stories, and the details that make each family’s version distinct. Save and review recipes, organize them into collections, browse contributors, and find recipes with ingredients you have.

## Get started

### Browse without an account

Open the app and choose **Try without login** to go to the home page. Guest browsing includes sample recipes, contributors, and collections so you can explore the cookbook features. Guest changes are stored in that browser and are separate from an account.

### Run the web app

Requirements: Node.js and Corepack-enabled pnpm (the repository uses pnpm 10).

```bash
corepack pnpm install
corepack pnpm --filter @tadka/web dev
```

Open [http://localhost:3000](http://localhost:3000). Sign-in and account-backed API features require the Cognito and API settings in `apps/web/.env.example`; copy the example to `apps/web/.env.local` and configure the values for your environment. The API also needs the settings in the root `.env.example`, including its database and AWS media configuration.

## Workspace

- `apps/web` — Next.js web application.
- `apps/api` — Express API for authenticated recipes, collections, contributors, media, and assistant requests.
- `apps/ai-service` — internal recipe processing and assistant integrations.
- `packages/contracts` — shared request validation, DTOs, and repository interfaces.
- `packages/db` — PostgreSQL schema and migrations.

## Common commands

```bash
corepack pnpm -r typecheck
corepack pnpm --filter @tadka/web build
corepack pnpm --filter @tadka/api test
```

Start the API with `corepack pnpm --filter @tadka/api dev` after configuring the root `.env`. See each app’s README and the [architecture](docs/architecture.md), [API contract](docs/api-contract.md), and [decisions](docs/decisions.md) for service configuration and product boundaries.

## Product principles

- Keep contributor speech, visual observations, AI inferences, user edits, and general advice separately attributable.
- Preserve natural quantity wording such as “thoda sa,” “one handful,” and “salt to taste.”
- Keep contributor-specific recipe versions distinct.
- Keep original videos private and use short-lived signed playback URLs.

Never commit `.env` files or production credentials.
