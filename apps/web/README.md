# `@tadka/web`

Next.js client application. It consumes only documented HTTP contracts and never receives S3 credentials, internal processing payloads, or provider secrets.

## Phase 1 shell

The app uses Amazon Cognito through AWS Amplify for email/password sign-in, session-guarded dashboard access, sign-out, and API bearer-token retrieval.

Run with `corepack pnpm --filter @tadka/web dev` after installing workspace dependencies.
