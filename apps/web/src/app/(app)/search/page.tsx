"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { ApiSuccess, RecipeVersion } from "@tadka/contracts";
import { createApiClient } from "../../../lib/api";
import { getAccessToken } from "../../../lib/cognito";
import styles from "./page.module.css";

const api = createApiClient(getAccessToken);
const normalize = (value: string) => value.trim().normalize("NFKC").toLocaleLowerCase();
type SearchRecipe = RecipeVersion & { labels?: string[] };

export default function SearchPage() {
  const [recipes, setRecipes] = useState<SearchRecipe[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [labels, setLabels] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const searchParams = useSearchParams();
  const urlQuery = searchParams?.get("q") ?? "";
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => setQuery(urlQuery), [urlQuery]);
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const items: SearchRecipe[] = [];
        for (let page = 1; ; page++) {
          const result = await api<ApiSuccess<SearchRecipe[]>>(`/recipes?page=${page}&pageSize=50`);
          items.push(...result.data);
          if (!result.meta || items.length >= result.meta.total || !result.data.length) break;
        }
        if (active) setRecipes(items);
      } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : "Could not load recipes."); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, []);
  const ingredients = useMemo(() => {
    const names = new Map<string, string>();
    for (const recipe of recipes) for (const ingredient of recipe.ingredients) {
      const key = normalize(ingredient.name);
      if (key && !names.has(key)) names.set(key, ingredient.name);
    }
    return [...names.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [recipes]);
  const availableLabels = useMemo(() => [...new Set(recipes.flatMap((recipe) => recipe.labels ?? []))].sort((a, b) => a.localeCompare(b)), [recipes]);
  const matches = recipes.filter((recipe) => {
    const q = normalize(query);
    return (!q || normalize(recipe.title).includes(q) || recipe.ingredients.some((item) => normalize(item.name).includes(q)) || (recipe.labels ?? []).some((label) => normalize(label).includes(q))) && labels.every((label) => (recipe.labels ?? []).includes(label)) && (selected.length === 0 || recipe.ingredients.some((item) => selected.includes(normalize(item.name))));
  }).map((recipe) => ({ recipe, missing: recipe.ingredients.filter((item) => !selected.includes(normalize(item.name))) }));
  return <section className={styles.page}>
    <header className={styles.finderHeader}><h1>What can I cook?</h1><p>Find family recipes using the ingredients you have.</p></header>
    {loading ? <p role="status">Loading your recipes�</p> : error ? <p role="alert">{error}</p> : <>
      {recipes.length === 0 ? <p>No saved recipes yet. <Link href="/preserve">Preserve a recipe</Link> to get started.</p> : <>
      <section className={styles.finderSection}><h2>Ingredients you have</h2><p>Select what is available. Ingredients are matched by their saved names.</p><div className={styles.chips}>{ingredients.map(([key, name]) => <label key={key}><input type="checkbox" checked={selected.includes(key)} onChange={() => setSelected((old) => old.includes(key) ? old.filter((item) => item !== key) : [...old, key])} />{name}</label>)}</div>{selected.length > 0 && <button type="button" className={styles.finderClear} onClick={() => setSelected([])}>Clear ingredients</button>}</section>
      {availableLabels.length > 0 && <section className={styles.finderSection}><h2>Filter by labels</h2><div className={styles.chips}>{availableLabels.map((label) => <label key={label}><input type="checkbox" checked={labels.includes(label)} onChange={() => setLabels((old) => old.includes(label) ? old.filter((item) => item !== label) : [...old, label])} />{label}</label>)}</div></section>}
      <section className={styles.finderSection}><h2>{matches.length} {matches.length === 1 ? "recipe" : "recipes"}</h2><p>{selected.length ? "Recipes are ranked by the number of missing ingredients." : "Select ingredients to see what you can make."}</p><div className={styles.finderResults}>{matches.sort((a,b) => a.missing.length - b.missing.length).map(({recipe, missing}) => <article className={styles.finderCard} key={recipe.id}><img src="/images/recipe-placeholder.png" alt="" /><div><h3><Link href={`/recipes/${recipe.id}`}>{recipe.title}</Link></h3>{(recipe.labels ?? []).length > 0 && <p>{recipe.labels!.join(" � ")}</p>}{selected.length > 0 && <p>{recipe.ingredients.length === 0 ? "No ingredients listed" : missing.length === 0 ? "All listed ingredients selected" : `Missing: ${missing.map((item) => item.name).join(", ")}`}</p>}<Link className={styles.openRecipe} href={`/recipes/${recipe.id}`}>Open recipe <span aria-hidden="true">?</span></Link></div></article>)}</div>{matches.length === 0 && <p>No recipes match these filters.</p>}</section>
      </>}
    </>}
  </section>;
}
