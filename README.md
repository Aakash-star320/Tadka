# Tadka

### Every recipe has a story. Keep yours alive.

“Add **thoda sa namak**.” “Cook it until it looks right.” “You’ll know when the dough feels ready.”

Family recipes are often shared through words, gestures, and the little techniques a cook has learned over time. Tadka helps turn those moments into recipes that are easier to find, follow, and pass on—while keeping them connected to the people who shared them.

**Tadka turns cooking videos into reviewable recipes**, preserving natural quantity wording, contributor attribution, and links to the original recording. It also brings those recipes together in a searchable family cookbook with collections, labels, and a recipe-aware assistant.

**[Try Tadka](https://tadka.amplify.app/)** · **[Explore the source](https://github.com/Aakash-star320/Tadka)**

Built for **AWS Winter Hacks**.

## From a cooking video to a saved recipe

Imagine uploading a video of your grandmother making namak para.

In the video, she says:
“Thoda sa namak daalo aur dough ko achhe se gundo.”

Here is how Tadka helps you turn that video into a recipe.

### Upload the video

You select Preserve a Recipe and upload the cooking video.

Because this is your grandmother’s recipe, you select her as the person whose recipe is being saved. If you upload a cooking video found online instead, you can mark it as an internet recipe.

This makes it clear where each recipe came from when you return to it later.

### Let Tadka prepare the recipe

Tadka listens to what the cook says and prepares a recipe with ingredients and cooking steps.

If the cook says an exact quantity, Tadka can include it. If the cook says something less precise, such as “thoda sa namak,” Tadka keeps those original words.

AI can also analyze the video and suggest an approximate quantity when there is enough information to do so. The suggestion is shown separately, so you can tell what the cook said and what AI estimated.

For example, a recipe might show:

| Part of the recipe | Example |
| --- | --- |
| Ingredient | Salt |
| Cook’s original words | “Thoda sa namak” |
| AI suggestion | Approximately ¼ teaspoon |
| Cooking step | Add salt and knead the dough. |

This is an illustrative example. The AI suggestion depends on what is visible in the video, and it may not always be available or correct.

### Review, edit, and save

Once the recipe is ready, you can read through the ingredients and steps.

If a quantity looks wrong, an ingredient is missing, or an instruction needs to be clearer, you can edit it. You can also make changes based on your own knowledge of how your grandmother prepares the dish.

Once you are happy with the recipe, you save it to your cookbook.

### Watch the cooking steps

Later, when you want to make namak para, you can open the saved recipe and follow the steps.

If you are unsure how the dough should look, you can open the short video clip linked to the kneading step. You can watch your grandmother’s technique and then continue cooking, without searching through the full recording.

### Keep different versions of the same dish

The same dish can be made in many different ways—even within one family.

Your mother and grandmother might both make namak para, but one might use a different amount of spice or knead the dough differently.

With Tadka, you can save Mom’s namak para and Grandma’s namak para as separate recipes. Each stays connected to the person whose cooking video it came from.

This way, the family does not have to choose one “correct” version. Each person’s way of making the dish can be saved and followed.

Recipes from internet videos can also be saved and marked as such, making their source clear in the cookbook.

## Organize recipes and find something to cook

As a cookbook grows, finding the right recipe can become difficult. Tadka lets users create collections and tags to keep recipes organized.

### Collections

Users can create collections such as:

- Breakfast
- Dinner
- Tea-Time Snacks
- Grandma’s Recipes
- Festival Food

For example, Grandma’s namak para could be saved in a Tea-Time Snacks collection, making it easy to find when someone wants a snack.

### Tags and filters

Users can create tags that describe a recipe, such as Sweet, Salty, or Paneer.

For example, namak para could have a Salty tag. Later, when the user wants to make something salty, they can filter their cookbook using that tag.

### Find recipes using ingredients at home

Sometimes the problem is not finding a particular recipe—it is deciding what to make with the ingredients already at home.

Users can select ingredients they have, and Tadka suggests recipes from their cookbook based on those ingredients. They can also search their saved recipes when they already know what they are looking for.

## Ask Tadka while cooking

Even a detailed recipe cannot answer every question someone might have.

Imagine you are making Grandma’s namak para for the first time. You reach the kneading step and wonder:
“Dough ki consistency kaisi honi chahiye?”

You can ask Tadka about the recipe. The assistant first tries to answer using the saved recipe and information from what the cook said in the video.

But sometimes words alone are not enough. You might want to know what something looked like or how the cook performed a step. In those cases, the assistant can check relevant parts of the video.

### When the assistant needs to see the video

Suppose you ask:
“How did Grandma add the oil, and what did the dough look like after kneading?”

This question asks about two different moments in the recipe. Tadka handles it in steps:

1. Identify what needs to be checked. The assistant recognizes that it needs to look at both the oil-adding step and the dough-kneading step.
2. Find the relevant moments. It uses the timestamps linked to those instructions to find the corresponding parts of the original video.
3. Choose a question for each clip. For the oil clip, it might ask, “How did the cook add the oil?” For the kneading clip, it might ask, “What did the dough look like after kneading?”
4. Analyze the clips. Tadka sends the relevant short clips and their questions to Twelve Labs Pegasus, an AI model that can analyze video. Pegasus analyzes each clip and answers the question about what it shows.
5. Bring the answer together. The assistant uses Pegasus’s answers, along with the recipe and transcript, to answer the user’s question.

This means the assistant can check the original cooking video when the written recipe and spoken instructions do not provide enough detail.

The answer still depends on whether the selected clips show the relevant actions clearly. If they do not, the assistant may not have enough information to answer confidently.

Users can also ask questions by voice and listen to spoken answers when voice responses are enabled. This is useful while cooking, when your hands might be covered in flour or you may not want to keep looking at a screen.

## What fought back: understanding “thoda sa”

One of the hardest parts of building Tadka was figuring out how much of an ingredient was added when the cook did not say an exact quantity.

Imagine a grandmother says, “Add thoda sa namak.” Audio alone can tell us that she added salt, but it cannot tell us how much. To make an approximate suggestion, we needed to look at the video: perhaps she shows the amount with her fingers, adds it using a spoon, or displays a quantity as text on the screen.

### Our first attempt: looking at selected frames

We first tried taking a six-second section of the video around the spoken instruction. We extracted two frames per second and sent those images to an AI model, along with the cooking step. We asked it whether it could tell how much of the ingredient was being added.

The results were disappointing.

In one test, “¼ tsp salt” appeared as text in the video, but only briefly. The frames we extracted missed the text, so the model said there was not enough evidence to suggest a quantity.

We also realized that still images can miss how an action unfolds over time. If someone slowly pours oil from a bowl, one frame might show the bowl only after some oil has already been poured. And if the cook does not empty the bowl completely, an image taken at the beginning cannot tell us how much they actually used.

Looking at a few frames could therefore miss important details and lead to inaccurate estimates.

### Trying video analysis with Pegasus

We then looked for a way to analyze the video as a sequence and found Twelve Labs Pegasus.

For our first test, we gave Pegasus an approximately 18-second clip of someone pouring oil from a utensil and asked how much oil had been poured. It could not determine the amount.

We then changed the prompt. Instead of asking only for the final quantity, we asked it to consider the action in smaller parts:

- What kind of utensil is being used?
- How full does it appear before pouring?
- Does the cook empty it completely? If not, how much appears to be left?
- Based on the beginning and end, approximately what fraction of the utensil’s capacity was poured?

With that approach, Pegasus suggested that roughly one-third of the utensil’s oil capacity had been poured in that test.

This approach was useful because recipes often describe quantities using everyday utensils. For example, a step might say “Add ¼ teaspoon of salt” or “Add ⅓ katori of oil.” If AI can identify the utensil and estimate how much was used, it can suggest a quantity in a form that is easy to follow.

The suggestion is still an approximate estimate, not an exact measurement. The size of a katori can vary, and the video may not show the amount clearly enough.

### How Tadka uses this

When the quantity cannot be determined from the spoken instructions, Tadka can take a six-second video clip centred around the time the instruction was spoken and send it to Pegasus for analysis.

If Pegasus finds enough evidence in the video, it can suggest an approximate quantity. Tadka keeps the cook’s original words alongside the suggestion, so the user can see the difference between what was said and what AI estimated.

The timing of the spoken instruction matters: the cook may describe a step and perform it much earlier or later. If the action is outside the six-second clip, Pegasus might not see it and may be unable to make a useful suggestion. Even when the action is visible, its estimate can still be wrong.

### How Tadka handles confidence

Even when AI suggests a quantity, the video might not show the amount clearly. So Tadka asks Pegasus to return a confidence level along with its observation: high, medium, or low.

- High confidence: Pegasus judges that the video provides a relatively clear basis for its observation—for example, a visible amount or a written quantity it can interpret. Tadka saves the suggestion as probable.
- Medium confidence: Pegasus finds some useful visual clues, but the quantity remains less clear. Tadka saves the suggestion as uncertain.
- Low confidence: Pegasus finds the visual evidence unclear or limited. If it returns a quantity observation, Tadka saves it as uncertain.

If Pegasus says there is not enough evidence to suggest a quantity, Tadka leaves the visual quantity empty and marks the analysis as low confidence.

These labels communicate the AI’s own assessment; they do not guarantee that a suggestion is correct. The user can still watch the video, review the recipe, and edit the quantity before saving it.

## Another challenge: avoiding repeated steps

People do not always explain a recipe in a neat, step-by-step order.

A cook might start the video by saying:
“First we’ll mix the flour, then add water and knead the dough.”

Later, while cooking, they might say:
“Now I’m adding water and kneading the dough.”

Without care, AI could turn both statements into separate instructions and tell the user to add water and knead twice.

We instructed the AI to recognize when the cook is describing the same action again and combine those mentions into one cooking step. The aim is to keep the useful details without repeating the action in the final recipe.

## Explore Tadka without an account

Choose **Try without login** to browse a guest cookbook with recipes, contributors, and collections already in place. Guest changes are stored in the browser. Signed-in users have a separate account-backed cookbook and can use the full video-processing workflow.

## Evidence is part of the recipe

Tadka keeps the source of a recipe detail visible. The experience brings together several kinds of information:

- **Contributor speech:** Ingredients and instructions can link to timestamped excerpts from the transcript. The ingredient view can show the contributor’s original quantity wording.
- **Video moments:** A step with an available linked moment can open a short clip from the private original recording.
- **AI suggestions:** A quantity inferred from the video is kept separate from the cook’s words, with its own explanation and certainty label.
- **User edits:** Family members can review the recipe and edit it based on their own knowledge.
- **Assistant sources:** Answers can refer to saved recipe fields, contributor speech, and focused visual checks, so users can follow the context behind a response.

The **Evidence & provenance** section brings available source records together. This makes it easier to understand what the cook said, what the video may show, and what AI suggested.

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

### AWS services in Tadka

| AWS service | How Tadka uses it |
| --- | --- |
| **AWS Amplify** | Hosts the Next.js web application. |
| **Amazon Cognito** | Handles user sign-in. |
| **Amazon ECS on AWS Fargate** | Runs the Express API and the background worker. |
| **Amazon ECR** | Stores container images for the deployed services. |
| **Amazon S3** | Stores original cooking videos privately and supports direct uploads using short-lived URLs. |
| **Amazon RDS for PostgreSQL** | Stores recipes, contributors, collections, evidence, and processing jobs. |
| **Amazon Transcribe** | Transcribes recipe audio; Transcribe Streaming supports spoken assistant questions. |
| **Amazon Polly** | Provides optional spoken assistant answers. |
| **Amazon Bedrock** | Supported through configurable Nova recipe-extraction and Pegasus quantity-analysis integrations. |

### The processing flow

1. The signed-in user requests an upload URL and sends a cooking video directly to private S3 storage.
2. The API records the upload and creates a processing job in PostgreSQL.
3. The ECS worker picks up the job, reads the video, and uses FFmpeg to extract audio.
4. Amazon Transcribe produces a timestamped transcript. The recipe model uses that transcript to prepare ingredients and instructions with source excerpts.
5. For eligible ambiguous quantities, Tadka can prepare a silent clip of up to six seconds for Pegasus to analyze.
6. The recipe, available suggestions, and supporting evidence are saved for the user to review in the app.

### The assistant flow

The assistant starts with the selected recipe’s saved ingredients, instructions, and contributor speech. For supported visual questions, it can request focused checks of short silent clips and incorporate the observations into its answer. Users can type a question or speak it using Transcribe Streaming; Polly can read an answer aloud when enabled.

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
