# Application API contract

Base path: `/api`. All application routes require authentication unless explicitly documented otherwise. Controllers validate input with `@tadka/contracts`; repositories receive `AuthContext`, never a raw user ID supplied by a client.

## Envelope

Success:

```json
{ "success": true, "data": {}, "meta": { "page": 1, "pageSize": 20, "total": 1 } }
```

Failure:

```json
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "Request validation failed", "details": [] } }
```

Error codes are stable machine-readable identifiers. Production responses never expose stack traces, SQL, storage keys, or secrets.

## Implemented route surface

| Method | Route | Access |
|---|---|---|
| GET | `/health` | Public health check |
| POST | `/recipes` | Authenticated, owner-scoped |
| GET | `/recipes` | Authenticated, owner-scoped |
| GET | `/recipes/search?q=` | Authenticated, owner-scoped |
| GET/PUT/DELETE | `/recipes/:recipeId` | Authenticated, owner-scoped |
| POST | `/recipes/:recipeId/assistant` | Authenticated, owner-scoped question or voice action |
| POST | `/recipes/:recipeId/steps/:stepId/clip` | Authenticated, owner-scoped clip request |
| POST/GET | `/collections` | Authenticated, owner-scoped |
| GET/PUT/DELETE | `/collections/:id` | Authenticated, owner-scoped |
| POST | `/collections/:id/recipes` | Authenticated, owner-scoped |
| DELETE | `/collections/:id/recipes/:recipeId` | Authenticated, owner-scoped |
| POST/GET | `/contributors` | Authenticated, owner-scoped |
| GET/PUT/DELETE | `/contributors/:id` | Authenticated, owner-scoped |
| POST | `/media/upload-intents` | Authenticated, owner-scoped |
| POST | `/media/:assetId/complete` | Authenticated, owner-scoped |
| POST | `/media/:assetId/jobs` | Authenticated, owner-scoped |
| GET | `/jobs/:jobId` | Authenticated, owner-scoped |
| GET | `/step-clips/play/:token` | Short-lived bearer token; no Cognito token |

`/recipes/search` must be registered before `/recipes/:recipeId`.

## Shared behavior

- Processing jobs may omit attribution, select an owner-scoped contributor, or specify `sourceKind: "internet"`; a contributor and internet cannot both be selected. Internet attribution is retained on the generated recipe as its description.
- Page query: `page` starts at 1; `pageSize` is 1–50.
- `GET /collections/:id` includes `recipeIds`, the IDs of active recipes in that owned collection. Archived recipes are excluded.
- `GET /recipes?view=summary` returns lightweight owner-scoped recipe cards; optional `source=internet` or `contributorId` filters apply only in summary view. Default `GET /recipes` continues to return full recipes.
- `GET /recipes?view=labels` returns the authenticated owner's reusable label names. Up to 20 labels (1–80 characters each, unique ignoring case) may be submitted with a processing job or recipe create/update. New names are registered immediately; a processing job carries its labels into the candidate, and labels remain reusable if processing fails. Omitting labels in a recipe update leaves them unchanged; an empty array clears the recipe's labels without deleting the reusable names.
- Recipe search requires a trimmed 1–120 character `q`; it is case-insensitive, parameterized, owner-scoped, and searches recipe title, labels, ingredient, contributor, and collection names.
- `PUT /recipes/:recipeId` only replaces submitted editable fields. It does not delete source media/evidence by omission.
- Recipe responses include owner-scoped `evidence` and `visualObservations` arrays. Observations are limited to those linked to a step and belonging to the recipe's original video. Storage keys are never included.
- `POST /recipes/:recipeId/assistant` accepts `{ "question": "..." }` (1–2000 characters), validates ownership, and returns an answer with speech/visual evidence. Video questions send at most three silent six-second clips to Pegasus; the original and storage keys never reach the client.
- `POST /recipes/:recipeId/steps/:stepId/clip` accepts `{}`, checks recipe and media ownership and uses the saved step timestamp to prepare a video moment of at most six seconds. It returns `{ playbackUrl, expiresAt }`. The short-lived HMAC-signed URL is a bearer capability for `GET /step-clips/play/:token`; it contains no storage key and expires after five minutes. The clip may include original audio and is held in bounded process memory only, with no Pegasus call. URLs stop working on restart and require the same API instance in multi-instance deployments.
- Include each existing ingredient or instruction's `id` when editing its name or text; IDs preserve the associated record. Lists must currently retain existing items, because safe deletion of linked information has not yet been implemented.
- Ingredient, quantity, suggestion, and instruction evidence IDs must identify evidence belonging to that recipe. Visual observation IDs must belong to its original video. Links are additive: omitting links or sending an empty list does not remove existing associations. Evidence records must exist before they can be linked, so links cannot accompany creation of a new recipe.
- An AI suggestion with evidence cannot yet be replaced; this prevents its evidence from being attributed to a different suggestion. Users can edit the displayed quantity independently.
- A future route for reordering steps must submit the entire ordered ID sequence and execute atomically. It is not implicitly approved merely because instruction management is required.
- `GET /step-clips/play/:token` is the only media playback route without Cognito authentication. Its short-lived opaque token is a bearer capability; playback responses are private and non-cacheable.

## Recipe assistant context and sources

The assistant service loads the selected recipe under the authenticated owner and supplies its ingredient records (including contributor quantities and separate AI suggestions), ordered instructions, and evidence records to the configured text provider for each question. The provider either answers from this context with source references or requests focused video checks. The response can cite saved recipe fields, contributor speech, and visual observations. The backend validates every referenced recipe/evidence ID and limits visual checks to three.

## HTTP status convention

`200` successful read/update, `201` created, `204` successful deletion, `401` unauthenticated, `403` authenticated but disallowed, `404` not found in the caller's scope, `409` conflict, `422` validation error, `500` internal error.
