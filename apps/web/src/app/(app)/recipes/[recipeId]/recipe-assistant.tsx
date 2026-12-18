"use client";

import { useState, type FormEvent } from "react";
import type { ApiSuccess, AssistantAnswer } from "@tadka/contracts";
import { createApiClient } from "../../../../lib/api";
import { getAccessToken } from "../../../../lib/cognito";
import styles from "./page.module.css";

const api = createApiClient(getAccessToken);

export function RecipeAssistant({ recipeId }: { recipeId: string }) {
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [answer, setAnswer] = useState<AssistantAnswer>();
  const [asked, setAsked] = useState("");
  async function ask(event: FormEvent) {
    event.preventDefault();
    if (!question.trim() || busy) return;
    const current = question.trim();
    setBusy(true); setError("");
    try {
      const response = await api<ApiSuccess<AssistantAnswer>>(`/recipes/${encodeURIComponent(recipeId)}/assistant`, { method: "POST", body: JSON.stringify({ question: current }) });
      setAnswer(response.data); setAsked(current);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not answer your question."); }
    finally { setBusy(false); }
  }
  return <aside className={styles.assistantPanel}>
    <h2>✦ Ask Tadka</h2>
    <p>Ask about what was said or shown in this recipe video.</p>
    <form onSubmit={(event) => void ask(event)}>
      <label htmlFor="assistant-question">Your question</label>
      <textarea id="assistant-question" value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="What does the dough look like?" maxLength={2000} disabled={busy} />
      <button type="submit" disabled={busy || !question.trim()}>{busy ? "Checking the video…" : "Ask Tadka"}</button>
    </form>
    {busy && <p role="status">Checking recipe evidence. Video questions can take a little longer.</p>}
    {error && <p role="alert">{error}</p>}
    {answer && <div className={styles.assistantAnswer} aria-live="polite" aria-busy={busy}>
      <small>Your question: {asked}</small><p>{answer.answer}</p>
      {answer.sources.length > 0 && <details><summary>Evidence used</summary><ul>{answer.sources.map((source, index) => <li key={`${"evidence_id" in source ? source.evidence_id : source.item_id}-${index}`}>
        {source.kind === "recipe_field" ? <><strong>{source.label} · {source.field.replaceAll("_", " ")}</strong><p>{source.value}</p>{source.provenance && <small>Source: {source.provenance.replaceAll("_", " ")}{source.certainty && ` · ${source.certainty}`}</small>}{source.rationale && <p>{source.rationale}</p>}</> : <>
          {source.kind === "speech" ? "Contributor speech" : "Video check"}
          {source.timestamp && ` · speech ${source.timestamp.startSeconds.toFixed(1)}–${source.timestamp.endSeconds.toFixed(1)}s`}
          {source.speech_start !== undefined && source.speech_end !== undefined && ` · speech ${source.speech_start.toFixed(1)}–${source.speech_end.toFixed(1)}s`}
          {source.status === "insufficient_evidence" && " · not enough visual evidence"}
          {source.observation && <p>{source.observation}</p>}
        </>}
      </li>)}</ul></details>}
    </div>}
  </aside>;
}
