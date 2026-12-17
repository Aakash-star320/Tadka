# Local development and verification

## Prerequisites

- Node.js 22+ (this workspace was verified with Node 24).
- Corepack enabled; package manager is pinned in the root `package.json`.
- PostgreSQL once database-backed repositories are connected.

## Commands

```powershell
corepack pnpm install
corepack pnpm typecheck
corepack pnpm --filter @tadka/api test
corepack pnpm --filter @tadka/db db:generate
corepack pnpm --filter @tadka/db db:migrate
```

Copy `.env.example` to `.env` locally. Do not commit secrets.

## Authentication configuration

Set `COGNITO_REGION`, `COGNITO_USER_POOL_ID`, and `COGNITO_APP_CLIENT_ID` for the Cognito user pool. The Express adapter validates Cognito access tokens and does not accept a shared JWT secret.

For isolated HTTP tests, inject an authentication middleware that sets `request.auth`. Production routes use `createCognitoAuthenticator`.
