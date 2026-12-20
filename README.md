# Tadka

### Every recipe has a story. Keep yours alive.

“Add **thoda sa namak**.” “Cook it until it looks right.” “You’ll know when the dough feels ready.”

Family recipes are often shared through words, gestures, and the little techniques a cook has learned over time. Tadka helps turn those moments into recipes that are easier to find, follow, and pass on—while keeping them connected to the people who shared them.

**Tadka turns cooking videos into reviewable recipes**, preserving natural quantity wording, contributor attribution, and links to the original recording. It also brings those recipes together in a searchable family cookbook with collections, labels, and a recipe-aware assistant.

**[Try Tadka](https://tadka.amplify.app/)** · **[Explore the source](https://github.com/Aakash-star320/Tadka)**

Built for **AWS Winter Hacks**.

## From a cooking video to a family recipe

Imagine a recording of your grandmother making namak para. She says “thoda sa namak,” kneads the dough by feel, and explains the next step as she cooks.

1. **Upload the video.** Choose **Preserve a Recipe**, select the recording, and choose the contributor. Videos found online can be marked as an internet source.
2. **Prepare the recipe.** Tadka transcribes the audio and creates a recipe with ingredients and step-by-step instructions. The cook’s natural quantity wording stays part of the recipe.
3. **Review and edit.** Read the ingredients and instructions, adjust details, and save changes. When visual analysis provides an estimate, the AI suggestion is shown separately from what the cook said.
4. **Watch a moment.** Open a linked video moment for an available step to revisit the original explanation or cooking technique.
5. **Keep it in your cookbook.** Add labels, organize recipes into collections, and return to them whenever you want to cook.

Different family members can have their own versions of the same dish. Mom’s namak para and Grandma’s namak para can both have a place in the cookbook.

## Features

- **Cooking video to recipe:** Turn a recording into an editable recipe with ingredients and ordered instructions.
- **Natural quantities:** Keep phrases such as “thoda sa,” “one handful,” and “salt to taste” in the contributor’s words.
- **Evidence and provenance:** Connect generated recipe details to transcript excerpts and distinguish contributor speech from AI observations and suggestions.
- **Video moments:** Play short clips linked to available recipe steps.
- **Contributors:** Credit the person who shared a recipe and preserve their individual version.
- **Collections and labels:** Organize recipes into groups such as **Tea-Time Snacks**, **Festival Food**, or **Grandma’s Recipes**.
- **Search and ingredients:** Search the cookbook or select ingredients you have to discover matching recipes.
- **Ask Tadka:** Ask questions about a selected recipe using its saved ingredients, instructions, and evidence. Voice input and optional spoken answers make it convenient to use while cooking.
- **Try without login:** Explore a ready-to-browse guest cookbook with recipes, contributors, and collections. Guest changes are kept in browser storage; the full video-processing flow is available to signed-in users.

## Understanding “thoda sa”

A cook may describe a quantity without using a measuring spoon. Tadka keeps that original wording and can also examine a short, silent video clip using **Twelve Labs Pegasus** when the transcript identifies an eligible ambiguous quantity.

Pegasus can look for written quantities or visible clues such as the utensil and how much appears to be poured. Its observation is returned with a confidence level—**high, medium, or low**—and Tadka presents a qualifying estimate as a separate suggestion with an explanation. This makes it easier to see both the contributor’s words and the AI’s interpretation while reviewing the recipe.

## How it works

```mermaid
flowchart LR
    User["User / Next.js web app"] -->|Sign in| Cognito["Amazon Cognito"]
    User -->|Requests| API["Express API · ECS Fargate"]
    API -->|Short-lived upload URL| User
    User -->|Direct video upload| S3["Private Amazon S3"]
    API <--> DB["Amazon RDS · PostgreSQL"]
    DB -->|Processing jobs| Worker["ECS worker"]
    S3 -->|Original video| Worker
    Worker -->|Extracted audio| Transcribe["Amazon Transcribe"]
    Transcribe -->|Transcript| Gemini["Gemini"]
    Gemini --> Draft["Recipe for review"]
    Worker -->|Short silent clip| Pegasus["Twelve Labs Pegasus"]
    Pegasus -->|Quantity suggestion| Draft
    Draft --> User
    API -->|Question, recipe and evidence| Assistant["Recipe assistant · Groq"]
    Assistant -->|Answer| API
    API -->|Optional speech synthesis| Polly["Amazon Polly"]
```

The Next.js application is hosted on **AWS Amplify**, with **Amazon Cognito** handling account sign-in. The Express API and background worker run on **Amazon ECS with AWS Fargate**. The browser uploads original videos directly to private **Amazon S3** storage using short-lived URLs, while **Amazon RDS for PostgreSQL** stores recipes, contributors, collections, evidence, and processing jobs.

The worker uses **FFmpeg** to extract audio and **Amazon Transcribe** to produce a transcript. **Gemini** helps structure the recipe, and **Twelve Labs Pegasus** can analyze short silent clips for eligible quantity suggestions. The recipe assistant uses saved recipe context with **Groq**, with **Amazon Transcribe Streaming** and **Amazon Polly** supporting voice interaction. The code also includes configurable **Amazon Bedrock** integrations for recipe extraction and quantity analysis, and a Gemini option for the assistant.

The original video remains private. Recipe details and AI suggestions are designed to be reviewed alongside their source material.

## Tech stack

| Area | Technologies |
| --- | --- |
| Frontend | Next.js, React, TypeScript |
| API and contracts | Express, Node.js, TypeScript, Zod |
| Processing | Python, FFmpeg, Amazon Transcribe |
| AI and voice | Gemini, Twelve Labs Pegasus, Groq, Amazon Polly, Amazon Bedrock integrations |
| Data and storage | PostgreSQL, Drizzle ORM, Amazon RDS, Amazon S3 |
| Hosting and identity | AWS Amplify, Amazon ECS, AWS Fargate, Amazon Cognito, Amazon ECR |
| Tooling | pnpm, Docker, Vitest |

## Get started

### Explore the guest cookbook

Visit **[tadka.amplify.app](https://tadka.amplify.app/)** and choose **Try without login**. To run the web app locally:

```bash
corepack pnpm install
corepack pnpm --filter @tadka/web dev
```

Open [http://localhost:3000](http://localhost:3000) and select **Try without login**.

### Run the account-backed application

The full application uses Node.js, pnpm 10, Python, FFmpeg, PostgreSQL, Cognito, a private S3 bucket, and the selected AI provider credentials.

1. Copy `.env.example` to `.env` and configure the database, Cognito, AWS region, private media bucket, and web origin. Configure provider credentials in the appropriate environment files or a secrets manager.
2. Copy `apps/web/.env.example` to `apps/web/.env.local` and configure the public API and Cognito settings.
3. Apply the database migrations:

   ```bash
   corepack pnpm --filter @tadka/db db:migrate
   ```

4. Start the API and web app in separate terminals:

   ```bash
   corepack pnpm --filter @tadka/api dev
   ```

   ```bash
   corepack pnpm --filter @tadka/web dev
   ```

5. Install the Python dependencies, configure the processing worker and providers, and start the worker as described in the [AI service guide](apps/ai-service/README.md).

See the [API guide](apps/api/README.md) and [web guide](apps/web/README.md) for service configuration. Keep credentials in ignored environment files or a secrets manager.

## Repository structure

| Path | Purpose |
| --- | --- |
| `apps/web` | Next.js interface and guest cookbook |
| `apps/api` | Express API, authentication, services, and repositories |
| `apps/ai-service` | Video processing worker, AI integrations, and assistant |
| `packages/contracts` | Shared schemas, DTOs, and interfaces |
| `packages/db` | PostgreSQL schema, client, and migrations |
| `docs` | Architecture, API contract, and project decisions |

## Useful commands

```bash
corepack pnpm -r typecheck
corepack pnpm --filter @tadka/web build
corepack pnpm --filter @tadka/api test
```

More details: [Architecture](docs/architecture.md) · [API contract](docs/api-contract.md) · [Decisions](docs/decisions.md) · [AI service guide](apps/ai-service/README.md)

---

Every family has its own way of cooking. Tadka helps keep those recipes—and the people behind them—close.
