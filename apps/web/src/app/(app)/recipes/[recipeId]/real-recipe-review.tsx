"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { ApiSuccess, Ingredient, Instruction, RecipeDetail, UpdateRecipeInput } from "@tadka/contracts";
import { createApiClient } from "../../../../lib/api";
import { getAccessToken } from "../../../../lib/cognito";
import styles from "./page.module.css";

const api = createApiClient(getAccessToken);

function labelSource(source: string) {
  return ({ contributor_speech: "Contributor speech", visual_observation: "Visual observation", ai_inference: "AI inference", user_edit: "Your edit", general_cooking_advice: "General advice" } as Record<string, string>)[source] ?? source;
}

export function RealRecipeReview({ recipeId }: { recipeId: string }) {
  const [recipe, setRecipe] = useState<RecipeDetail>();
  const [title, setTitle] = useState("");
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [instructions, setInstructions] = useState<Instruction[]>([]);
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
      const input: UpdateRecipeInput = { title: title.trim(), ingredients, instructions };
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
    {error ? <p className={styles.alert} role="alert">{error}</p> : <p role="status">Loading recipe…</p>}
  </section>;

  const isCandidate = recipe.lifecycle === "candidate" || recipe.lifecycle === "in_review";
  return <section className={styles.page}>
    <Link href="/preserve" className={styles.back}>← Back to processing</Link>
    <header className={styles.title}>
      <div>
        <p className={styles.demo}>{isCandidate ? "RECIPE FOR REVIEW" : "FAMILY RECIPE"}</p>
        <h1>{editing ? <input aria-label="Recipe title" value={title} maxLength={200} onChange={(event) => setTitle(event.target.value)} /> : recipe.title}</h1>
        <p>{isCandidate ? "Review and edit your family recipe" : "Your saved family recipe"}</p>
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
    {notice && <p role="status">{notice}</p>}
    <nav className={styles.tabs} aria-label="Recipe sections">
      <button type="button" className={tab === "recipe" ? styles.active : ""} onClick={() => setTab("recipe")}>Recipe</button>
      <button type="button" className={tab === "evidence" ? styles.active : ""} onClick={() => setTab("evidence")}>Evidence &amp; provenance</button>
    </nav>
    {tab === "recipe" ? <div className={styles.reviewColumns}>
      <section className={styles.ingredients}>
        <header><h2>Ingredients</h2></header>
        {ingredients.length === 0 && <p>No ingredients were found.</p>}
        <ul>{ingredients.map((item, index) => <li key={item.id ?? index} className={styles.reviewIngredient}>
          {editing ? <div className={styles.editFields}>
            <label>Ingredient <input value={item.name} maxLength={200} onChange={(event) => updateIngredient(index, (current) => ({ ...current, name: event.target.value }))} /></label>
            <label>Quantity <input value={item.quantity?.displayText ?? ""} maxLength={300} placeholder="Quantity not determined" onChange={(event) => {
              const value = event.target.value;
              updateIngredient(index, (current) => ({ ...current, quantity: { displayText: value, originalSpokenText: current.quantity?.originalSpokenText, source: "user_edit", certainty: "confirmed", evidenceIds: current.quantity?.evidenceIds ?? [] } }));
            }} /></label>
          </div> : <div><b>{item.name}</b><p>{item.quantity?.displayText || "Quantity not determined"}</p></div>}
          {item.quantity?.originalSpokenText && <small>Contributor said: “{item.quantity.originalSpokenText}”</small>}
          {item.quantity && <small>Quantity source: {labelSource(item.quantity.source)}</small>}
          {item.preparationNote && <small>Preparation: {item.preparationNote}</small>}
          {item.aiQuantitySuggestion && <div className={styles.suggestion}><b>AI suggestion: {item.aiQuantitySuggestion.displayText}</b><p>{item.aiQuantitySuggestion.rationale}</p><small>{item.aiQuantitySuggestion.certainty} · Please review</small></div>}
        </li>)}</ul>
        {editing && <button className={styles.addItem} type="button" onClick={() => setIngredients((items) => [...items, { position: Math.max(0, ...items.map((item) => item.position)) + 1, name: "", evidenceIds: [] }])}>+ Add ingredient</button>}
      </section>
      <section className={styles.instructions}>
        <h2>Step-by-step instructions</h2>
        {instructions.length === 0 && <p>No instructions were found.</p>}
        {instructions.map((step, index) => <article className={styles.reviewStep} key={step.id ?? index}>
          <span>{index + 1}</span><div>
            {editing ? <label className={styles.editFields}>Instruction <textarea value={step.text} maxLength={8000} onChange={(event) => setInstructions((all) => all.map((item, i) => i === index ? { ...item, text: event.target.value } : item))} /></label> : <p>{step.text}</p>}
            {step.tip && <p>Tip: {step.tip}</p>}
            {step.visualCue && <p>Visual cue: {step.visualCue}</p>}
            {step.timestamp && <small>Source: {step.timestamp.startSeconds.toFixed(1)}–{step.timestamp.endSeconds.toFixed(1)} seconds ({step.timestamp.certainty})</small>}
          </div>
        </article>)}
        {editing && <button className={styles.addItem} type="button" onClick={() => setInstructions((items) => [...items, { position: Math.max(0, ...items.map((item) => item.position)) + 1, text: "", evidenceIds: [], visualObservationIds: [] }])}>+ Add step</button>}
      </section>
    </div> : <section className={styles.evidence}>
      <h2>Evidence &amp; provenance</h2>
      <p>These records support the recipe. AI observations and contributor speech have separate sources.</p>
      {!(recipe.evidence?.length || recipe.visualObservations?.length) && <p>No evidence details are available for this recipe yet.</p>}
      {recipe.evidence?.map((item) => <article key={item.id}><b>{labelSource(item.kind)}</b>{item.excerpt && <p>“{item.excerpt}”</p>}<small>{item.certainty}{item.timestamp && ` · ${item.timestamp.startSeconds.toFixed(1)}–${item.timestamp.endSeconds.toFixed(1)} seconds`}</small></article>)}
      {recipe.visualObservations?.map((item) => <article key={item.id}><b>Visual observation</b><p>{item.description}</p>{item.startSeconds !== undefined && item.endSeconds !== undefined && <small>{item.startSeconds.toFixed(1)}–{item.endSeconds.toFixed(1)} seconds</small>}</article>)}
    </section>}
  </section>;
}
