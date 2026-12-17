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

## Confirmed route surface

| Method | Route | Owner |
|---|---|---|
| POST | `/recipes` | teammate after foundation |
| GET | `/recipes` | teammate after foundation |
| GET | `/recipes/search?q=` | teammate after foundation |
| GET | `/recipes/:recipeId` | teammate after foundation |
| PUT | `/recipes/:recipeId` | teammate after foundation |
| DELETE | `/recipes/:recipeId` | teammate after foundation |
| POST/GET | `/collections` | teammate after foundation |
| GET/PUT/DELETE | `/collections/:id` | teammate after foundation |
| POST | `/collections/:id/recipes` | teammate after foundation |
| DELETE | `/collections/:id/recipes/:recipeId` | teammate after foundation |
| POST/GET | `/contributors` | teammate after foundation |
| GET/PUT/DELETE | `/contributors/:id` | teammate after foundation |

`/recipes/search` must be registered before `/recipes/:recipeId`.

## Shared behavior

- Page query: `page` starts at 1; `pageSize` is 1–50.
- Recipe search requires a trimmed 1–120 character `q`; it is case-insensitive, parameterized, owner-scoped, and searches recipe title, ingredient, contributor, and collection names.
- `PUT /recipes/:recipeId` only replaces submitted editable fields. It does not delete source media/evidence by omission.
- A future route for reordering steps must submit the entire ordered ID sequence and execute atomically. It is not implicitly approved merely because instruction management is required.
- Upload/job/clip/assistant routes remain primary-developer-owned and will be added through a separate approved OpenAPI section.

## HTTP status convention

`200` successful read/update, `201` created, `204` successful deletion, `401` unauthenticated, `403` authenticated but disallowed, `404` not found in the caller's scope, `409` conflict, `422` validation error, `500` internal error.
