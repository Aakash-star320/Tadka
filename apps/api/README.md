# `@tadka/api`

Express application boundary. It owns HTTP concerns, authentication middleware integration, request validation, orchestration, and application-facing routes. It does not expose storage keys or delegate domain rules to controllers.

Planned internal layout:

```text
src/
  app.ts
  server.ts
  config/ middleware/ routes/ controllers/ services/
  repositories/ modules/ openapi/ adapters/
```
