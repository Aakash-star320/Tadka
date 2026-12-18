"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { ApiSuccess, RecipeSummary } from "@tadka/contracts";
import { createApiClient } from "../lib/api";
import { getAccessToken } from "../lib/cognito";

const api = createApiClient(getAccessToken);

export function SavedRecipes({ internetOnly = false }: { internetOnly?: boolean }) {
  const [recipes, setRecipes] = useState<RecipeSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const all: RecipeSummary[] = [];
        for (let page = 1; ; page++) {
          const result = await api<ApiSuccess<RecipeSummary[]>>(`/recipes?view=summary${internetOnly ? "&source=internet" : ""}&page=${page}&pageSize=50`);
          all.push(...result.data);
          if (!result.meta || all.length >= result.meta.total || !result.data.length) break;
        }
        if (active) setRecipes(all);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load saved recipes.");
      } finally { if (active) setLoading(false); }
    }
    void load();
    return () => { active = false; };
  }, [internetOnly]);
  const shown = recipes;
  return <section className="saved-recipes" id={internetOnly ? "internet-recipes" : undefined} aria-label={internetOnly ? "Internet recipes" : "Your saved recipes"} style={{ margin: "1.5rem 0", padding: "1.25rem", border: "1px solid #efd5c5", borderRadius: "18px" }}>
    <h2>{internetOnly ? "Internet recipes" : "Your saved recipes"}</h2>
    {loading ? <p role="status">Loading recipes…</p> : error ? <p role="alert">{error}</p> : shown.length === 0 ? <p>{internetOnly ? "No internet recipes yet." : "No saved recipes yet. Upload a video to get started."}</p> : <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
      {shown.map((recipe) => <li key={recipe.id} style={{ padding: ".75rem 0", borderBottom: "1px solid #efd5c5", display: "flex", alignItems: "center", gap: "1rem" }}>
        <img src="/images/recipe-placeholder.png" alt="" width={88} height={64} style={{ objectFit: "cover", borderRadius: "10px" }} />
        <div><Link href={`/recipes/${recipe.id}`}><strong>{recipe.title}</strong> →</Link>
        <div>{recipe.description === "Source: Internet" ? "Internet recipe · " : ""}{recipe.lifecycle === "candidate" || recipe.lifecycle === "in_review" ? "Ready to review" : recipe.lifecycle}</div></div>
      </li>)}
    </ul>}
  </section>;
}
