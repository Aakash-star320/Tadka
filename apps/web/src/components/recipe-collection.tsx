"use client";
import { useState } from "react";
import type { ApiSuccess, CollectionDetail } from "@tadka/contracts";
import { createApiClient } from "../lib/api";
import { getAccessToken } from "../lib/cognito";
import styles from "./recipe-collection.module.css";
const api = createApiClient(getAccessToken);
export function RecipeCollection({ recipeId }: { recipeId: string }) {
  const [open, setOpen] = useState(false);
  const [collections, setCollections] = useState<CollectionDetail[]>([]);
  const [selected, setSelected] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  async function show() {
    if (open) { setOpen(false); return; }
    setOpen(true); setLoading(true); setMessage("");
    try {
      const all: CollectionDetail[] = [];
      for (let page = 1; ; page++) {
        const result = await api<ApiSuccess<CollectionDetail[]>>(`/collections?page=${page}&pageSize=50`);
        all.push(...result.data);
        if (!result.meta || all.length >= result.meta.total || !result.data.length) break;
      }
      setCollections(all); setSelected(all[0]?.id ?? "");
    } catch { setMessage("Could not load collections. Please try again."); }
    finally { setLoading(false); }
  }
  async function add() {
    if (!selected || saving) return;
    setSaving(true); setMessage("");
    try {
      await api<void>(`/collections/${encodeURIComponent(selected)}/recipes`, { method: "POST", body: JSON.stringify({ recipeId }) });
      setMessage("Added to collection.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not add recipe. Please try again."); }
    finally { setSaving(false); }
  }
  return <div className={styles.container}>
    <button className={styles.trigger} type="button" aria-expanded={open} onClick={() => void show()}>Add to collection</button>
    {open && <div className={styles.panel}>
      {loading ? <p role="status">Loading collections…</p> : collections.length ? <><label htmlFor="recipe-collection">Choose a collection</label><div className={styles.row}><select id="recipe-collection" value={selected} onChange={(event) => { setSelected(event.target.value); setMessage(""); }}>{collections.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><button type="button" onClick={() => void add()} disabled={saving}>{saving ? "Adding…" : "Add"}</button></div></> : !message && <p>No collections yet. Create one under My Collections in My CookBook.</p>}
      {message && <p role="status">{message}</p>}
      {!loading && !collections.length && <a href="/cookbook">Go to My CookBook</a>}
    </div>}
  </div>;
}
