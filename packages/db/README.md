# Tadka database

This package owns the PostgreSQL schema, Drizzle client, and checked-in migrations used by the API and the internal processing worker.

## Data model

The schema stores owner-scoped users, contributors, dish families, recipe versions, ingredients, instructions, labels, collections and their recipe membership, private-media metadata, evidence, transcripts, and processing jobs. Recipe versions remain distinct. Evidence records preserve whether a detail came from contributor speech, visual observation, AI inference, a user edit, or general cooking advice.

Private S3 object keys are stored only in the server-side media table; they must never be returned to the web client. Media binaries are not stored in PostgreSQL.

## Configure and migrate

The Drizzle configuration reads `DATABASE_URL` from the repository root `.env`. The database connection validates TLS using the checked-in RDS CA bundle in `certs/ap-southeast-2-bundle.pem`; the database host must match the certificate.

After setting `DATABASE_URL`, run migrations from the repository root:

```bash
corepack pnpm --filter @tadka/db db:migrate
```

Generate a migration after an approved schema change with:

```bash
corepack pnpm --filter @tadka/db db:generate
```

Generated migration SQL and metadata belong in `drizzle/` and must be reviewed and committed together. Do not edit a migration that has already been applied to a shared database; add a new migration instead.

## Checks

```bash
corepack pnpm --filter @tadka/db typecheck
```

Schema and migration changes require approval under the repository guidance and must preserve the contracts in `packages/contracts` and the invariants in [`../../docs/architecture.md`](../../docs/architecture.md).
