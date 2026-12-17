# Tadka repository guidance

## Product invariants

- Tadka preserves family-specific cooking knowledge; it is not a generic recipe generator.
- Keep contributor speech, visual observations, AI inferences, user edits, and general advice separately attributable.
- Preserve natural quantity wording such as `thoda sa`, `one handful`, and `salt to taste`; never silently standardize it.
- Never merge or overwrite contributor-specific recipe versions.
- Do not claim unsupported durations or timestamps.
- Original videos are private. Use short-lived signed playback URLs and never expose storage keys.
- For Pegasus quantity analysis, external visual AI may receive silent video clips of at most six seconds without face blurring, as explicitly requested by the user. Do not send original videos. Other external visual analysis receives only face-blurred sampled frames. Blurring does not guarantee anonymity.

## Repository ownership

- `packages/contracts`: shared Zod schemas, DTOs, auth context, and repository interfaces. Treat as a compatibility boundary.
- `packages/db`: PostgreSQL schema and migrations. Schema/migration changes require explicit approval.
- `apps/api`: Express public API, validation, services, repositories, and OpenAPI.
- `apps/ai-service`: internal processing and assistant boundary.
- `apps/web`: frontend only; no provider secrets or direct private-storage access.

## Implementation rules

- Read `docs/architecture.md`, `docs/api-contract.md`, and `docs/decisions.md` before changing a cross-module boundary.
- Do not duplicate DTOs or validators; import them from `@tadka/contracts`.
- Owner-scope every application read/write through `AuthContext`. Client requests never supply user IDs.
- Validate every body, route ID, query, timestamp, and ordering payload before repository access.
- Recipe updates must not delete omitted evidence/media. Instruction reordering is transactional.
- Register `/api/recipes/search` before `/api/recipes/:recipeId`.
- Do not add unapproved infrastructure: vector databases, generic recommendations, pantry features, Kubernetes, self-hosted GPUs, or new public routes.

## Verification

Run after TypeScript changes:

```powershell
corepack pnpm -r typecheck
corepack pnpm --filter @tadka/api test
```

Keep `.env` files and production credentials out of version control.
