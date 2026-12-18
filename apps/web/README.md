# Tadka web app

The Next.js app is the interface for Tadka’s family cookbook. It supports guest browsing, account sign-in, recipe preservation and review, collections, contributors, ingredient-based recipe discovery, and the Tadka assistant.

## Run locally

From the repository root:

```bash
corepack pnpm install
corepack pnpm --filter @tadka/web dev
```

Open [http://localhost:3000](http://localhost:3000). Choose **Try without login** to browse sample cookbook content without signing in. Guest changes stay in browser storage and remain separate from account data.

To use account-backed features, copy `.env.example` to `.env.local` in this directory and configure the Cognito and API values. The Express API must be running and configured separately; see the root README and `apps/api/README.md`.

## Checks

```bash
corepack pnpm --filter @tadka/web typecheck
corepack pnpm --filter @tadka/web build
```

The web app consumes the documented API contracts. It must not contain provider secrets or access private storage directly.
