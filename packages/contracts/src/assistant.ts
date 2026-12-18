import { z } from "zod";
import { certaintySchema, evidenceKindSchema, idSchema } from "./domain.js";

export const assistantQuestionSchema = z.object({ question: z.string().trim().min(1).max(2000) }).strict();
export const assistantRequestSchema = z.union([
  assistantQuestionSchema,
  z.object({ voiceAction: z.literal("transcribe"), audio: z.string().min(4).max(853336).regex(/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/) }).strict(),
  z.object({ voiceAction: z.literal("synthesize"), text: z.string().trim().min(1).max(3000) }).strict(),
]);
export type AssistantQuestion = z.infer<typeof assistantQuestionSchema>;
const assistantEvidenceSourceSchema = z.object({
  kind: z.literal("speech").optional(),
  evidence_id: idSchema,
  instruction_id: idSchema.optional(),
  timestamp: z.object({ startSeconds: z.number().nonnegative(), endSeconds: z.number().positive(), certainty: z.string().optional() }).optional(),
  speech_start: z.number().nonnegative().optional(),
  speech_end: z.number().positive().optional(),
  question: z.string().max(2000).optional(),
  status: z.enum(["answered", "insufficient_evidence"]).optional(),
  observation: z.string().max(4000).optional(),
});
const assistantRecipeFieldSourceSchema = z.object({
  kind: z.literal("recipe_field"),
  recipe_item_type: z.enum(["ingredient", "instruction"]),
  item_id: idSchema,
  field: z.enum(["name", "quantity", "ai_quantity_suggestion", "preparation_note", "text", "tip", "visual_cue"]),
  label: z.string().min(1).max(300),
  value: z.string().min(1).max(8_000),
  provenance: evidenceKindSchema.optional(),
  certainty: certaintySchema.optional(),
  rationale: z.string().max(1_000).optional(),
  evidence_ids: z.array(idSchema).max(20).optional(),
});
export const assistantAnswerSchema = z.object({
  status: z.enum(["answered", "partial", "insufficient_evidence", "too_many_instructions"]),
  answer: z.string().min(1).max(8000),
  sources: z.array(z.union([assistantEvidenceSourceSchema, assistantRecipeFieldSourceSchema])).max(53),
});
export type AssistantAnswer = z.infer<typeof assistantAnswerSchema>;
