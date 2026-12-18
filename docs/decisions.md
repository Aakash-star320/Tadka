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
| ADR-008 | Use Amazon Cognito User Pools and an `aws-jwt-verify` Express adapter exposing only `AuthContext`. | Accepted | Keeps authentication within AWS while preserving a provider-independent application boundary. |
| ADR-009 | For Pegasus quantity analysis and recipe-specific assistant visual questions, allow silent clips of at most six seconds without face blurring. Other external visual analysis uses face-blurred sampled frames; never send complete original videos. | Accepted; user explicitly approved extending the exception to assistant questions | Clips may contain identifiable people and surroundings; assistant questions use at most three clips. |
| ADR-010 | Use a Gemini Flash-class model only after current capabilities, quota, terms, and structured-output support are verified. | Pending research | The specification explicitly forbids assuming a fixed model/version. |

## Decisions that block migrations or provider work

1. S3 retention and user-requested deletion policy.
2. Exact Bedrock model/region access and pricing.

## Phase 2 job attribution

Contributor attribution is optional for new jobs. Internet-sourced videos may be explicitly marked as such; unspecified sources are not labelled as internet or assigned to a family member.

The user approved recording a contributor on each new processing job. The nullable
foreign key preserves existing job rows; job creation validates that the selected
contributor belongs to the authenticated owner. A partial unique index prevents
concurrent active jobs for the same source asset while allowing retries after failure.
Original media now records verified upload completion, so a job cannot start before
the authenticated owner calls the completion endpoint. Existing asset rows have no
marker and must be confirmed again; no historical completion state is assumed.
