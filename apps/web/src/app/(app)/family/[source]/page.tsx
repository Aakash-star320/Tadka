"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import type { ApiSuccess, ContributorDetail, RecipeSummary } from "@tadka/contracts";
import { createApiClient } from "../../../../lib/api";
import { getAccessToken } from "../../../../lib/cognito";
import styles from "./page.module.css";

const api = createApiClient(getAccessToken);
const sampleNames: Record<string, string> = { "sample-dadi": "Dadi", "sample-mummy": "Mummy", "sample-papa": "Papa", "sample-nani": "Nani" };

export default function SourceRecipesPage() {
  const source = useParams<{ source: string }>()?.source ?? "";
  const [name, setName] = useState("");
  const [recipes, setRecipes] = useState<RecipeSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const sample = sampleNames[source];
  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true); setError(""); setRecipes([]); setName("");
      if (!source) return;
      if (sample) { setName(sample); setLoading(false); return; }
      try {
        const [label, all] = await Promise.all([
          source === "internet" ? Promise.resolve("Internet") : api<ApiSuccess<ContributorDetail>>(`/contributors/${encodeURIComponent(source)}`).then((result) => result.data.displayName),
          (async () => {
            const items: RecipeSummary[] = [];
            for (let page = 1; ; page++) {
              const filter = source === "internet" ? "source=internet" : `contributorId=${encodeURIComponent(source)}`;
              const result = await api<ApiSuccess<RecipeSummary[]>>(`/recipes?view=summary&${filter}&page=${page}&pageSize=50`);
              items.push(...result.data);
              if (!result.meta || items.length >= result.meta.total || !result.data.length) break;
            }
            return items;
          })(),
        ]);
        if (active) {
          setName(label);
          setRecipes(all);
          // Warm the first few cards while the user is deciding which to open.
          for (const recipe of all.slice(0, 3)) void api(`/recipes/${encodeURIComponent(recipe.id)}`).catch(() => {});
        }
      } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : "Could not load recipes."); }
      finally { if (active) setLoading(false); }
    }
    void load();
    return () => { active = false; };
  }, [source, sample]);

  return <section className={styles.page}>
    <Link href="/family" className={styles.back}>← Back to Family</Link>
    <header className={styles.header}><h1>{name ? `${name} Recipes` : "Recipes"}</h1><p>{sample ? "Sample contributor · illustrative content" : source === "internet" ? "Recipes you’ve saved from the internet." : "Recipes shared by this contributor."}</p></header>
    {loading ? <p role="status">Loading recipes…</p> : error ? <p role="alert">{error}</p> : <div className={styles.grid}>
      {sample === "Dadi" && <Link href="/recipes/sample-gajar-halwa" className={styles.card}><img src="/images/food-placeholder.svg" alt="" /><div><h2>Gajar ka Halwa</h2><p>Sample recipe</p></div></Link>}
      {sample && sample !== "Dadi" && <p>No sample recipe details are available for this contributor yet.</p>}
      {!sample && recipes.length === 0 && <p>No recipes here yet. <Link href="/preserve">Preserve a recipe</Link> to add one.</p>}
      {recipes.map((recipe) => <Link href={`/recipes/${recipe.id}`} key={recipe.id} className={styles.card} onPointerEnter={() => { void api(`/recipes/${encodeURIComponent(recipe.id)}`).catch(() => {}); }} onFocus={() => { void api(`/recipes/${encodeURIComponent(recipe.id)}`).catch(() => {}); }}>
        <img src="/images/food-placeholder.svg" alt="" />
        <div><h2>{recipe.title}</h2><p>{recipe.lifecycle === "candidate" || recipe.lifecycle === "in_review" ? "Ready to review" : "Saved recipe"}</p></div>
      </Link>)}
    </div>}
  </section>;
}
