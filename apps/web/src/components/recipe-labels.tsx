"use client";
import { useEffect, useState } from "react";
import type { ApiSuccess } from "@tadka/contracts";
import { createApiClient } from "../lib/api";
import { getAccessToken } from "../lib/cognito";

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
  return <fieldset disabled={disabled} style={{ border: 0, padding: 0, margin: "16px 0" }}><legend><strong>Recipe labels</strong></legend><p>Choose labels to find this recipe later. New labels are saved with the recipe.</p><div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>{choices.map((label) => <label key={label} style={{ display: "inline-flex", gap: "5px", alignItems: "center" }}><input type="checkbox" checked={value.includes(label)} disabled={!value.includes(label) && value.length >= 20} onChange={() => onChange(value.includes(label) ? value.filter((item) => item !== label) : [...value, label])} />{label}</label>)}</div><div style={{ display: "flex", gap: "8px", marginTop: "10px" }}><input aria-label="New recipe label" maxLength={80} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="e.g. South Indian" /><button type="button" onClick={add}>Add label</button></div>{error && <p role="alert">{error}</p>}</fieldset>;
}
