# Tadka architecture blueprint

## Purpose

Tadka converts an original family cooking recording into a user-reviewed, contributor-attributed recipe. The original recording remains the primary source of truth; generated fields are evidence-linked and may be uncertain.

## Component map

```text
Next.js web app
      │ documented HTTPS API
      ▼
Express API ───────────────► PostgreSQL
  │  │                         ├─ recipe/content records
  │  ├──────────────► private S3 ├─ processing state
  │  │                 originals │
  │  │                 clips      └─ evidence metadata
  │  ▼
  └──► FastAPI processing service ─► FFmpeg / OpenCV
               │                         │
               ├─────────────────────────┴─ transcription provider
               └─────────────────────────── external visual/text model
```

## Ownership boundaries

| Component | Owns | Must not own |
|---|---|---|
| Web | UI state, accessible review/edit experience, API consumption | secrets, S3 keys, AI prompts, authorization decisions |
| Express API | auth integration, HTTP validation, user scoping, orchestration, recipe application API | image processing or provider-specific business logic |
| FastAPI | preprocessing, transcription, blurred-frame analysis, generated candidates, assistant adapters | public API, account/session ownership |
| PostgreSQL | durable domain data, evidence metadata, jobs, relationships | original binary media |
| S3 | private originals, derived assets, cached clips | public authorization policy |
| Contracts package | DTOs, Zod validation schemas, repository contracts | provider-specific implementation |

## Media and privacy boundary

1. The client asks Express for an authorized upload intent.
2. The client uploads the original video to private S3; the browser never receives broad bucket credentials.
3. Express creates a processing job referencing the video asset.
4. FastAPI extracts audio and sampled frames. Faces in every frame intended for external visual analysis are detected and blurred first.
5. Only blurred frames are sent to the external visual model. Original video remains private in S3.
6. Clips are produced on demand from the original only for an authenticated owner and returned through short-lived signed URLs.

Face blurring reduces exposure but does not guarantee anonymity: audio, spoken names, surroundings, and reflections may identify people.

## Domain model

- **User** owns all private family data.
- **Contributor** is a named family member associated with a user. Deletion is archival; history is retained.
- **Dish family** optionally groups different family versions of the same dish.
- **Recipe version** is the user-facing saved recipe. It belongs to one owner and optionally one contributor/dish family. It is never silently merged with another version.
- **Ingredient** and **instruction** belong to one recipe version and use stable ordering positions.
- **Video asset** describes a private original or a derived asset without exposing a storage key to API clients.
- **Transcript segment**, **visual observation**, and **evidence item** record support for claims in a generated recipe.
- **Processing job** represents the asynchronous candidate-generation lifecycle.
- **Generated clip** caches a timestamp range from a private original.

## Lifecycle

```text
uploaded → queued → preprocessing → transcribing → analyzing
         → generating_candidate → candidate_ready → user review
         → approved
```

Failures terminate at `failed` with a safe, user-readable error code. A candidate is never automatically promoted to `approved`.

## Data invariants

- All reads/writes are scoped to the authenticated owner.
- A quantity is canonical text, not a forced numeric conversion.
- AI quantity suggestions are separate from contributor-provided wording.
- Evidence records identify whether a statement is contributor speech, visual observation, AI inference, a user edit, or general advice.
- A timestamp range is optional and has `endSeconds > startSeconds`.
- Updating a recipe may not erase video/evidence metadata unless a specific approved operation requests it.
- Instruction reordering is transactional.
- Removing a recipe from a collection never deletes the recipe.
- Contributor deletion never erases prior attribution.

## MVP deployment posture

Deploy the web/API and AI worker independently only if necessary; they remain one logical product. Avoid queues, vector databases, Kubernetes, and GPU infrastructure until the first real vertical slice is working. A database-backed worker loop is the initial job orchestration candidate; adopting SQS requires an explicit decision record.
