import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { spawn } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { and, eq } from "drizzle-orm";
import { mediaAssets, type Database } from "@tadka/db";
import { stepVideoMoment, type AuthContext, type RecipeRepository, type StepClipResponse } from "@tadka/contracts";
import { AppError, MissingResourceError } from "../../errors.js";

const TTL_MS = 5 * 60_000;
const MAX_CLIP_BYTES = 8 * 1024 * 1024;
const MAX_CLIPS = 10;
const MAX_CONCURRENT = 2;
type ClipInput = { storage_key: string; start: number; end: number };
export type ClipRunner = (input: ClipInput) => Promise<Buffer>;

/** Runs video handling in the internal media service; never logs storage keys. */
export function pythonClipRunner(): ClipRunner {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../..");
  const python = process.env.ASSISTANT_PYTHON || resolve(root, process.platform === "win32" ? "apps/ai-service/.venv/Scripts/python.exe" : "apps/ai-service/.venv/bin/python");
  return async (input) => {
    const folder = await mkdtemp(resolve(tmpdir(), "tadka-step-clip-"));
    try { return await new Promise<Buffer>((resolveClip, reject) => {
    const child = spawn(python, [resolve(root, "apps/ai-service/step_clip.py")], { stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    const chunks: Buffer[] = []; let size = 0; let stderr = ""; let done = false;
    const timer = setTimeout(() => child.kill(), 180_000);
    const fail = () => { if (!done) { done = true; clearTimeout(timer); reject(new Error("Clip generation failed")); } };
    child.stdout.on("data", (chunk: Buffer) => { size += chunk.length; if (size > MAX_CLIP_BYTES) child.kill(); else chunks.push(chunk); });
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk: string) => { stderr = (stderr + chunk).slice(0, 1024); });
    child.on("error", fail);
    child.stdin.on("error", () => {});
    child.on("close", (code) => {
      if (done) return;
      if (code !== 0 || !size || size > MAX_CLIP_BYTES) { console.error(`[clips] Clip generation failed (exit ${code})`); fail(); return; }
      done = true; clearTimeout(timer); resolveClip(Buffer.concat(chunks));
    });
    child.stdin.end(JSON.stringify({ ...input, temp_root: folder }));
    }); } finally { await rm(folder, { recursive: true, force: true }).catch(() => {}); }
  };
}

/** Opaque capability URLs point only to short-lived, bounded in-memory clips. */
export class ClipService {
  private readonly clips = new Map<string, { bytes: Buffer; expires: number }>();
  private readonly signingKey = randomBytes(32);
  private active = 0;
  public constructor(private readonly recipes: RecipeRepository, private readonly db: Database, private readonly run: ClipRunner) {}

  public async create(auth: AuthContext, recipeId: string, stepId: string): Promise<StepClipResponse> {
    const recipe = await this.recipes.findById(auth, recipeId);
    if (!recipe) throw new MissingResourceError("Recipe");
    const step = recipe.instructions.find((item) => item.id === stepId);
    const timestamp = step && stepVideoMoment(step, recipe.evidence ?? [], recipe.originalVideoAssetId)?.timestamp;
    if (!timestamp || !recipe.originalVideoAssetId || !Number.isFinite(timestamp.startSeconds) || !Number.isFinite(timestamp.endSeconds) || timestamp.startSeconds < 0 || timestamp.endSeconds <= timestamp.startSeconds) {
      throw new AppError(404, "CLIP_UNAVAILABLE", "Video moment unavailable.");
    }
    const [asset] = await this.db.select({ storageKey: mediaAssets.storageKey }).from(mediaAssets).where(and(eq(mediaAssets.id, recipe.originalVideoAssetId), eq(mediaAssets.ownerUserId, auth.userId), eq(mediaAssets.kind, "original_video"))).limit(1);
    if (!asset) throw new AppError(404, "CLIP_UNAVAILABLE", "Video moment unavailable.");
    this.prune();
    if (this.active >= MAX_CONCURRENT || this.clips.size + this.active >= MAX_CLIPS) throw new AppError(503, "CLIP_BUSY", "Video moments are busy. Please try again shortly.");
    this.active++;
    try {
      const bytes = await this.run({ storage_key: asset.storageKey, start: timestamp.startSeconds, end: timestamp.endSeconds });
      if (!bytes.length || bytes.length > MAX_CLIP_BYTES) throw new Error("Invalid clip");
      const token = randomBytes(32).toString("base64url");
      const expires = Date.now() + TTL_MS;
      this.clips.set(token, { bytes, expires });
      const timer = setTimeout(() => this.clips.delete(token), TTL_MS); timer.unref();
      const signature = createHmac("sha256", this.signingKey).update(token).digest("base64url");
      return { playbackUrl: `/api/step-clips/play/${token}.${signature}`, expiresAt: new Date(expires).toISOString() };
    } catch {
      throw new AppError(503, "CLIP_UNAVAILABLE", "Video moment could not be prepared. Please try again.");
    } finally { this.active--; }
  }

  public get(token: string): Buffer | undefined {
    if (!/^[A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]{43}$/.test(token)) return undefined;
    const [id, signature] = token.split(".") as [string, string];
    const expected = createHmac("sha256", this.signingKey).update(id).digest();
    const supplied = Buffer.from(signature, "base64url");
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return undefined;
    const clip = this.clips.get(id);
    if (!clip || clip.expires <= Date.now()) { this.clips.delete(id); return undefined; }
    return clip.bytes;
  }

  private prune() { for (const [token, clip] of this.clips) if (clip.expires <= Date.now()) this.clips.delete(token); }
}
