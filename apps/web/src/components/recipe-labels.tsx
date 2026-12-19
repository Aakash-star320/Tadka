"use client";
import { useEffect, useState } from "react";
import type { ApiSuccess } from "@tadka/contracts";
import { createApiClient } from "../lib/api";
import { getAccessToken } from "../lib/cognito";
import styles from "./recipe-labels.module.css";

const api = createApiClient(getAccessToken);
export function RecipeLabels({ value, onChange, disabled = false }: { value: string[]; onChange: (labels: string[]) => void; disabled?: boolean }) {
  const [available, setAvailable] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { let active = true; api<ApiSuccess<string[]>>("/recipes?view=labels").then((result) => { if (active) setAvailable(result.data); }).catch(() => { if (active) setError("Could not load saved labels."); }); return () => { active = false; }; }, []);
  const choices = Array.from(new Set([...available, ...value]));
  function add() {
    const name = draft.trim();
    if (!name) return;
    if (value.length >= 20) { setError("Choose up to 20 labels."); return; }
    const existing = choices.find((label) => label.toLocaleLowerCase() === name.toLocaleLowerCase());
    const selected = existing ?? name;
    if (!value.includes(selected)) onChange([...value, selected]);
    setDraft(""); setError("");
  }
  return <fieldset className={styles.fieldset} disabled={disabled}>
    <legend>Recipe labels</legend>
    <p className={styles.hint}>Add labels to find this recipe later.</p>
    {choices.length > 0 && <div className={styles.choices}>{choices.map((label) => <label key={label} className={styles.choice}><input type="checkbox" checked={value.includes(label)} disabled={!value.includes(label) && value.length >= 20} onChange={() => onChange(value.includes(label) ? value.filter((item) => item !== label) : [...value, label])} /><span>{label}</span></label>)}</div>}
    <div className={styles.addRow}><input aria-label="New recipe label" maxLength={80} value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); add(); } }} placeholder="e.g. South Indian" /><button type="button" onClick={add}>Add label</button></div>
    {error && <p className={styles.error} role="alert">{error}</p>}
  </fieldset>;
}
