# Architecture decisions

This document distinguishes decisions already made from working implementation choices. Any entry marked **proposed** must be confirmed before a dependent integration is implemented.

| ID | Decision | Status | Rationale |
|---|---|---|---|
| ADR-001 | Use a pnpm monorepo with web, API, AI service, contracts, and DB packages. | Accepted | Keeps contracts versioned and prevents a second conflicting backend. |
| ADR-002 | Express is the only public application API; FastAPI is an internal AI/media boundary. | Accepted | Matches team responsibilities and avoids duplicated auth/API logic. |
| ADR-003 | Use PostgreSQL for durable application data and private S3 for original/derived media. | Accepted | Matches product privacy and relational requirements. |
| ADR-004 | Use Zod schemas in `@tadka/contracts` for API validation and AI candidate validation. | Accepted | One runtime/type contract prevents drift. |
| ADR-005 | Model a user-facing recipe as a contributor-specific `recipe_version`, optionally grouped by `dish_family`. | Accepted | Preserves versions without accidental merging while keeping the existing `/api/recipes/:recipeId` route intuitive. |
| ADR-006 | Archive recipes/contributors rather than cascade-delete historical family data. | Accepted | Protects attribution and original media history. |
| ADR-007 | Use a database-backed job record and worker polling for the first vertical slice. | Accepted | Lowest operational complexity; SQS can be introduced only when needed. |
| ADR-008 | Use Supabase Auth asymmetric JWT signing keys and a JWKS-verifying Express adapter exposing only `AuthContext`. | Accepted | The provider supports asymmetric signing keys and JWKS discovery, while the rest of the app remains provider-independent. |
| ADR-009 | Send only face-blurred sampled frames, never originals, to an external visual AI API. | Accepted | Required privacy safeguard. |
| ADR-010 | Use a Gemini Flash-class model only after current capabilities, quota, terms, and structured-output support are verified. | Pending research | The specification explicitly forbids assuming a fixed model/version. |

## Decisions that block migrations or provider work

1. S3 retention and user-requested deletion policy.
2. Current Gemini/STT/TTS providers and their privacy/cost limits.
