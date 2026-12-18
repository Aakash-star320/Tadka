"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { stepVideoMoment, type ApiSuccess, type Ingredient, type Instruction, type RecipeDetail, type StepClipResponse, type UpdateRecipeInput } from "@tadka/contracts";
import { ApiRequestError, createApiClient } from "../../../../lib/api";
import { getAccessToken } from "../../../../lib/cognito";
import styles from "./page.module.css";
import { RecipeAssistant } from "./recipe-assistant";
import { RecipeLabels } from "../../../../components/recipe-labels";
import { Icon } from "../../../../components/icon";

const api = createApiClient(getAccessToken);

function labelSource(source: string) {
  return ({ contributor_speech: "Contributor speech", visual_observation: "Visual observation", ai_inference: "AI inference", user_edit: "Your edit", general_cooking_advice: "General advice" } as Record<string, string>)[source] ?? source;
}

function formatTimestamp(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = (seconds % 60).toFixed(1).padStart(4, "0");
  return `${minutes}:${remainder}`;
}

function plural(count: number, word: string) {
  return `${count} ${count === 1 ? word : `${word}s`}`;
}

/** Pill class for a certainty value (confirmed / probable / uncertain). */
function chipClass(certainty?: string) {
  return [styles.chip, certainty ? styles[certainty] : ""].filter(Boolean).join(" ");
}

function StepVideo({ recipeId, step, recipe }: { recipeId: string; step: Instruction; recipe: RecipeDetail }) {
  const [playbackUrl, setPlaybackUrl] = useState("");
  const [expiresAt, setExpiresAt] = useState(0);
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const moment = stepVideoMoment(step, recipe.evidence ?? [], recipe.originalVideoAssetId);
  const available = Boolean(step.id && moment && recipe.originalVideoAssetId);

  async function watch() {
    if (!step.id || loading) return;
    if (visible) { setVisible(false); return; }
    if (playbackUrl && Date.now() < expiresAt) { setVisible(true); return; }
    setLoading(true); setError(""); setPlaybackUrl("");
    try {
      const response = await api<ApiSuccess<StepClipResponse>>(`/recipes/${encodeURIComponent(recipeId)}/steps/${encodeURIComponent(step.id)}/clip`, {
        method: "POST", body: JSON.stringify({}),
      });
      setPlaybackUrl(new URL(response.data.playbackUrl, process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3001/api").toString());
      setExpiresAt(Date.parse(response.data.expiresAt));
      setVisible(true);
    } catch (cause) {
      setError(cause instanceof ApiRequestError && cause.status === 404
        ? "Video moment unavailable for this step."
        : "Could not prepare the video moment. Please try again.");
    } finally { setLoading(false); }
  }

  return <div className={styles.stepVideo}>
    {moment && <small>{moment.source === "speech" ? "Contributor speech" : "Source"}: {formatTimestamp(moment.timestamp.startSeconds)}–{formatTimestamp(moment.timestamp.endSeconds)} ({moment.timestamp.certainty}){moment.source === "speech" ? " · May not show the action" : ""}</small>}
    {available ? <button type="button" className={styles.watchStep} disabled={loading} aria-expanded={visible} onClick={() => void watch()}>{loading ? "Preparing video…" : visible ? "Hide video moment" : playbackUrl ? "Show video moment" : "Watch video moment"}</button> : <small>Video moment unavailable</small>}
    {error && <p className={styles.stepVideoError} role="alert">{error}</p>}
    {visible && playbackUrl && <video className={styles.stepPlayer} controls playsInline src={playbackUrl} aria-label="Video moment for this recipe step" onError={() => { setPlaybackUrl(""); setVisible(false); setError("Could not play the video moment. Please try again."); }} />}
  </div>;
}

export function RealRecipeReview({ recipeId }: { recipeId: string }) {
  const [recipe, setRecipe] = useState<RecipeDetail>();
  const [title, setTitle] = useState("");
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [instructions, setInstructions] = useState<Instruction[]>([]);
  const [labels, setLabels] = useState<string[]>([]);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState<"recipe" | "evidence">("recipe");

  function loadDraft(data: RecipeDetail) {
    setRecipe(data);
    setTitle(data.title);
    setIngredients(data.ingredients.map((item) => ({ ...item })));
    setInstructions(data.instructions.map((item) => ({ ...item })));
    setLabels(data.labels ?? []);
  }

  useEffect(() => {
    let active = true;
    setRecipe(undefined);
    setError("");
    api<ApiSuccess<RecipeDetail>>(`/recipes/${encodeURIComponent(recipeId)}`)
      .then((response) => { if (active) loadDraft(response.data); })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load this recipe."); });
    return () => { active = false; };
  }, [recipeId]);

  function updateIngredient(index: number, update: (item: Ingredient) => Ingredient) {
    setIngredients((all) => all.map((item, i) => i === index ? update(item) : item));
  }

  async function save() {
    if (!recipe || saving) return;
    if (!title.trim() || ingredients.some((item) => !item.name.trim()) || instructions.some((item) => !item.text.trim())) {
      setError("Give the recipe a title and fill in each ingredient and step before saving.");
      return;
    }
    if (ingredients.some((item) => item.quantity && !item.quantity.displayText.trim())) {
      setError("Enter a quantity for each quantity field. Existing quantities cannot be removed yet.");
      return;
    }
    setSaving(true); setError(""); setNotice("");
    try {
      const input: UpdateRecipeInput = { title: title.trim(), ingredients, instructions, labels };
      const response = await api<ApiSuccess<RecipeDetail>>(`/recipes/${encodeURIComponent(recipeId)}`, { method: "PUT", body: JSON.stringify(input) });
      loadDraft(response.data);
      setEditing(false);
      setNotice("Changes saved.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save changes.");
    } finally { setSaving(false); }
  }

  if (!recipe) return <section className={styles.page}>
    <Link href="/preserve" className={styles.back}>← Back to processing</Link>
    {error
      ? <p className={styles.alert} role="alert">{error}</p>
      : <>
        <p role="status" className={styles.loadingText}>Loading recipe…</p>
        <div className={styles.skeleton} aria-hidden="true"><span /><span /><span /><span /></div>
      </>}
  </section>;

  const isCandidate = recipe.lifecycle === "candidate" || recipe.lifecycle === "in_review";
  return <section className={styles.page}>
    <Link href="/preserve" className={styles.back}>← Back to processing</Link>
    <header className={styles.title}>
      <div className={styles.titleText}>
        <p className={styles.eyebrow}>{isCandidate ? "Recipe for review" : "Family recipe"}</p>
        <h1>{editing ? <input aria-label="Recipe title" value={title} maxLength={200} onChange={(event) => setTitle(event.target.value)} /> : recipe.title}</h1>
        <p className={styles.subtitle}>{isCandidate ? "Review and edit your family recipe" : "Your saved family recipe"}</p>
        {recipe.description && <p className={styles.description}>{recipe.description}</p>}
        <ul className={styles.meta} aria-label="Recipe summary">
          <li>{plural(ingredients.length, "ingredient")}</li>
          <li>{plural(instructions.length, "step")}</li>
        </ul>
      </div>
      <div className={styles.actions}>
        {editing ? <>
          <button type="button" disabled={saving} onClick={() => { loadDraft(recipe); setEditing(false); setError(""); }}>Cancel</button>
          <button className={styles.primary} type="button" disabled={saving} onClick={() => void save()}>{saving ? "Saving…" : "Save changes"}</button>
        </> : <button type="button" onClick={() => { setEditing(true); setNotice(""); }}>Edit recipe</button>}
      </div>
    </header>
    {isCandidate && <p className={styles.alert}>This recipe is ready for your review. Check the contributor’s words, suggestions, and instructions before using it.</p>}
    {error && <p className={styles.alert} role="alert">{error}</p>}
    {notice && <p className={styles.notice} role="status">{notice}</p>}
    {editing
      ? <RecipeLabels value={labels} onChange={setLabels} disabled={saving} />
      : labels.length > 0 && <ul className={styles.labelList} aria-label="Labels">{labels.map((label, index) => <li key={`${label}-${index}`}>{label}</li>)}</ul>}
    <nav className={styles.tabs} aria-label="Recipe sections">
      <button type="button" className={tab === "recipe" ? styles.active : ""} aria-current={tab === "recipe" ? "true" : undefined} onClick={() => setTab("recipe")}>Recipe</button>
      <button type="button" className={tab === "evidence" ? styles.active : ""} aria-current={tab === "evidence" ? "true" : undefined} onClick={() => setTab("evidence")}>Evidence &amp; provenance</button>
    </nav>
    {tab === "recipe" ? <div className={styles.reviewColumns}>
      <section className={styles.ingredients}>
        <header><h2>Ingredients</h2><small>{ingredients.length}</small></header>
        {ingredients.length === 0 && <p>No ingredients were found.</p>}
        <ul>{ingredients.map((item, index) => <li key={item.id ?? index} className={styles.reviewIngredient}>
          {editing ? <div className={styles.editFields}>
            <label>Ingredient <input value={item.name} maxLength={200} onChange={(event) => updateIngredient(index, (current) => ({ ...current, name: event.target.value }))} /></label>
            <label>Quantity <input value={item.quantity?.displayText ?? ""} maxLength={300} placeholder="Quantity not determined" onChange={(event) => {
              const value = event.target.value;
              updateIngredient(index, (current) => ({ ...current, quantity: { displayText: value, originalSpokenText: current.quantity?.originalSpokenText, source: "user_edit", certainty: "confirmed", evidenceIds: current.quantity?.evidenceIds ?? [] } }));
            }} /></label>
          </div> : <div>
            <b>{item.name}</b>
            <p className={item.quantity?.displayText ? styles.qty : `${styles.qty} ${styles.qtyMissing}`}>{item.quantity?.displayText || "Quantity not determined"}</p>
          </div>}
          {(item.quantity || item.preparationNote) && <div className={styles.provenance}>
            {item.quantity?.originalSpokenText && <small>Contributor said: “{item.quantity.originalSpokenText}”</small>}
            {item.quantity && <small>Quantity source: {labelSource(item.quantity.source)} <span className={chipClass(item.quantity.certainty)}>{item.quantity.certainty}</span></small>}
            {item.preparationNote && <small>Preparation: {item.preparationNote}</small>}
          </div>}
          {item.aiQuantitySuggestion && <div className={styles.suggestion}><b><Icon name="sparkles" size={16} /> AI suggestion: {item.aiQuantitySuggestion.displayText}</b><p>{item.aiQuantitySuggestion.rationale}</p><small>{item.aiQuantitySuggestion.certainty} · Please review</small></div>}
        </li>)}</ul>
        {editing && <button className={styles.addItem} type="button" onClick={() => setIngredients((items) => [...items, { position: Math.max(0, ...items.map((item) => item.position)) + 1, name: "", evidenceIds: [] }])}>+ Add ingredient</button>}
      </section>
      <section className={styles.instructions}>
        <h2>Step-by-step instructions</h2>
        {instructions.length === 0 && <p>No instructions were found.</p>}
        {instructions.map((step, index) => <article className={styles.reviewStep} key={step.id ?? index}>
          <span>{index + 1}</span><div>
            {editing ? <label className={styles.editFields}>Instruction <textarea value={step.text} maxLength={8000} onChange={(event) => setInstructions((all) => all.map((item, i) => i === index ? { ...item, text: event.target.value } : item))} /></label> : <p>{step.text}</p>}
            {step.tip && <p className={styles.tip}><strong>Tip:</strong> {step.tip}</p>}
            {step.visualCue && <p className={styles.cue}><strong>Visual cue:</strong> {step.visualCue}</p>}
            <StepVideo recipeId={recipeId} step={step} recipe={recipe} />
          </div>
        </article>)}
        {editing && <button className={styles.addItem} type="button" onClick={() => setInstructions((items) => [...items, { position: Math.max(0, ...items.map((item) => item.position)) + 1, text: "", evidenceIds: [], visualObservationIds: [] }])}>+ Add step</button>}
      </section>
    </div> : <section className={styles.evidence}>
      <h2>Evidence &amp; provenance</h2>
      <p>These records support the recipe. AI observations and contributor speech have separate sources.</p>
      {!(recipe.evidence?.length || recipe.visualObservations?.length) && <p>No evidence details are available for this recipe yet.</p>}
      {recipe.evidence?.map((item) => <article key={item.id}><b>{labelSource(item.kind)}</b>{item.excerpt && <p>“{item.excerpt}”</p>}<small><span className={chipClass(item.certainty)}>{item.certainty}</span>{item.timestamp && ` ${item.timestamp.startSeconds.toFixed(1)}–${item.timestamp.endSeconds.toFixed(1)} seconds`}</small></article>)}
      {recipe.visualObservations?.map((item) => <article key={item.id}><b>Visual observation</b><p>{item.description}</p>{item.startSeconds !== undefined && item.endSeconds !== undefined && <small>{item.startSeconds.toFixed(1)}–{item.endSeconds.toFixed(1)} seconds</small>}</article>)}
    </section>}
    <RecipeAssistant recipeId={recipeId} />
  </section>;
}
