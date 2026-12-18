import { z } from "zod";
import type { EvidenceReference, Instruction, TimestampRange } from "./domain.js";

/** A speech timestamp identifies when the contributor spoke, not necessarily the action. */
export function stepVideoMoment(step: Instruction, evidence: EvidenceReference[], videoAssetId: string | undefined): { timestamp: TimestampRange; source: "step" | "speech" } | undefined {
  const valid = (t: TimestampRange | undefined): t is TimestampRange => Boolean(t && Number.isFinite(t.startSeconds) && Number.isFinite(t.endSeconds) && t.startSeconds >= 0 && t.endSeconds > t.startSeconds);
  if (valid(step.timestamp)) return { timestamp: step.timestamp, source: "step" };
  if (!videoAssetId) return undefined;
  const linked = evidence.filter((item) => step.evidenceIds.includes(item.id) && item.kind === "contributor_speech" && item.videoAssetId === videoAssetId && valid(item.timestamp));
  linked.sort((a, b) => a.timestamp!.startSeconds - b.timestamp!.startSeconds || a.id.localeCompare(b.id));
  const first = linked[0];
  return first?.timestamp ? { timestamp: first.timestamp, source: "speech" } : undefined;
}

export const stepClipRequestSchema = z.object({}).strict();
export const stepClipTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]{43}$/);
export const stepClipQuerySchema = z.object({}).strict();
export const stepClipResponseSchema = z.object({ playbackUrl: z.string().min(1), expiresAt: z.string().datetime() });
export type StepClipResponse = z.infer<typeof stepClipResponseSchema>;
