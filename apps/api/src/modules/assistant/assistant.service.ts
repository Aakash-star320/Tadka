import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { and, eq } from "drizzle-orm";
import { mediaAssets, type Database } from "@tadka/db";
import { assistantAnswerSchema, type AssistantAnswer, type AuthContext, type EvidenceReference, type Ingredient, type Instruction, type RecipeRepository } from "@tadka/contracts";
import { AppError, MissingResourceError } from "../../errors.js";
import { TranscribeStreamingClient, StartStreamTranscriptionCommand } from "@aws-sdk/client-transcribe-streaming";
import { PollyClient, SynthesizeSpeechCommand } from "@aws-sdk/client-polly";

function logVoiceError(provider: string, error: unknown) {
  const detail = error instanceof Error ? error.stack ?? `${error.name}: ${error.message}` : String(error);
  const redacted = ["AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "AWS_SESSION_TOKEN", "GEMINI_API_KEY", "GROQ_API_KEY", "TWELVELABS_API_KEY"]
    .reduce((value, name) => process.env[name] ? value.split(process.env[name]!).join("[REDACTED]") : value, detail)
    .replace(/(Bearer\s+)[^\s"']+/gi, "$1[REDACTED]");
  console.error(`[voice] ${provider} failed:\n${redacted}`);
}

type AssistantInput = { question: string; ingredients: Ingredient[]; instructions: Instruction[]; evidence: EvidenceReference[]; storage_key?: string };
export type AssistantRunner = (input: AssistantInput) => Promise<unknown>;

export function pythonAssistantRunner(): AssistantRunner {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../..");
  const python = process.env.ASSISTANT_PYTHON || resolve(root, process.platform === "win32" ? "apps/ai-service/.venv/Scripts/python.exe" : "apps/ai-service/.venv/bin/python");
  return (input) => new Promise((resolveResult, reject) => {
    const child = spawn(python, [resolve(root, "apps/ai-service/assistant_service.py")], { stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    let output = "";
    let errorOutput = "";
    const timer = setTimeout(() => child.kill(), 300_000);
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => { output += chunk; if (output.length > 1_000_000) child.kill(); });
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk: string) => { errorOutput += chunk; });
    child.on("error", (error) => { clearTimeout(timer); console.error(`[assistant] Could not start Python runner: ${error.name}`); reject(error); });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        console.error(`[assistant] Python runner exited with code ${code}: ${errorOutput.trim() || "no diagnostic output"}`);
        return reject(new Error("Assistant failed"));
      }
      try { resolveResult(JSON.parse(output)); } catch { reject(new Error("Invalid assistant response")); }
    });
    child.stdin.on("error", () => {});
    child.stdin.end(JSON.stringify(input));
  });
}

export class AssistantService {
  public constructor(private readonly recipes: RecipeRepository, private readonly db: Database, private readonly run: AssistantRunner) {}
  private async requireRecipe(auth: AuthContext, recipeId: string) {
    if (!await this.recipes.findById(auth, recipeId)) throw new MissingResourceError("Recipe");
  }
  public async transcribe(auth: AuthContext, recipeId: string, audio: string): Promise<{ transcript: string }> {
    await this.requireRecipe(auth, recipeId);
    const pcm = Buffer.from(audio, "base64");
    if (!pcm.length || pcm.length > 640000 || pcm.length % 2 !== 0) throw new AppError(422, "VALIDATION_ERROR", "Invalid audio");
    let peak = 0;
    for (let i = 0; i < pcm.length; i += 2) peak = Math.max(peak, Math.abs(pcm.readInt16LE(i)));
    console.info(`[voice] Received audio: bytes=${pcm.length}, peak=${peak}`);
    if (peak < 32) throw new AppError(422, "VOICE_SILENT", "The microphone recorded silence. Check your selected microphone and input volume.");
    const client = new TranscribeStreamingClient({ region: process.env.SPEECH_AWS_REGION || process.env.AWS_REGION });
    async function* chunks() {
      for (let i = 0; i < pcm.length; i += 3200) yield { AudioEvent: { AudioChunk: pcm.subarray(i, i + 3200) } };
    }
    try {
      const response = await client.send(new StartStreamTranscriptionCommand({ LanguageCode: "hi-IN", MediaEncoding: "pcm", MediaSampleRateHertz: 16000, AudioStream: chunks() }), { abortSignal: AbortSignal.timeout(60000) });
      const segments: string[] = [];
      let partial = "";
      let eventCount = 0;
      for await (const event of response.TranscriptResultStream ?? []) {
        for (const result of event.TranscriptEvent?.Transcript?.Results ?? []) {
          eventCount++;
          const text = result.Alternatives?.[0]?.Transcript;
          if (result.IsPartial && text) partial = text;
          if (!result.IsPartial && text) { segments.push(text); partial = ""; }
        }
      }
      const transcript = [...segments, partial].filter(Boolean).join(" ");
      console.info(`[voice] Transcribe completed: audioBytes=${pcm.length}, results=${eventCount}, finalSegments=${segments.length}, transcriptLength=${transcript.length}`);
      return { transcript };
    } catch (error) {
      logVoiceError("Transcribe", error);
      throw new AppError(503, "VOICE_UNAVAILABLE", "Speech recognition is temporarily unavailable.");
    } finally { client.destroy(); }
  }
  public async synthesize(auth: AuthContext, recipeId: string, text: string): Promise<{ audio: string }> {
    await this.requireRecipe(auth, recipeId);
    const client = new PollyClient({ region: process.env.SPEECH_AWS_REGION || process.env.AWS_REGION });
    try {
      const response = await client.send(new SynthesizeSpeechCommand({ Text: text, VoiceId: "Kajal", Engine: "neural", LanguageCode: "hi-IN", OutputFormat: "mp3" }), { abortSignal: AbortSignal.timeout(60000) });
      if (!response.AudioStream) throw new Error("Empty audio");
      const bytes = await response.AudioStream.transformToByteArray();
      return { audio: Buffer.from(bytes).toString("base64") };
    } catch (error) {
      logVoiceError("Polly", error);
      throw new AppError(503, "VOICE_UNAVAILABLE", "Spoken answers are temporarily unavailable.");
    } finally { client.destroy(); }
  }
  public async ask(auth: AuthContext, recipeId: string, question: string): Promise<AssistantAnswer> {
    const recipe = await this.recipes.findById(auth, recipeId);
    if (!recipe) throw new MissingResourceError("Recipe");
    let storageKey: string | undefined;
    if (recipe.originalVideoAssetId) {
      const [asset] = await this.db.select({ storageKey: mediaAssets.storageKey }).from(mediaAssets).where(and(eq(mediaAssets.id, recipe.originalVideoAssetId), eq(mediaAssets.ownerUserId, auth.userId), eq(mediaAssets.kind, "original_video")));
      storageKey = asset?.storageKey;
    }
    try {
      const result = await this.run({
        question,
        ingredients: recipe.ingredients.map(({ id, position, name, preparationNote, quantity, aiQuantitySuggestion, evidenceIds }) => ({ id, position, name, preparationNote, quantity, aiQuantitySuggestion, evidenceIds })),
        instructions: recipe.instructions.map(({ id, position, text, tip, visualCue, timestamp, evidenceIds, visualObservationIds }) => ({ id, position, text, tip, visualCue, timestamp, evidenceIds, visualObservationIds })),
        evidence: recipe.evidence ?? [],
        storage_key: storageKey,
      });
      return assistantAnswerSchema.parse(result);
    } catch {
      throw new AppError(503, "ASSISTANT_UNAVAILABLE", "The cooking assistant is temporarily unavailable. Please try again.");
    }
  }
}
