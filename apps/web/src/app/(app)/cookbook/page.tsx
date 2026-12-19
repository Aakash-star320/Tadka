"use client";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import Link from "next/link";
import type { ApiSuccess, CollectionDetail, ContributorDetail, CreateCollectionInput, RecipeSummary } from "@tadka/contracts";
import { Icon } from "../../../components/icon";
import { createApiClient } from "../../../lib/api";
import { getAccessToken } from "../../../lib/cognito";
import styles from "./page.module.css";

/* ------------------------------------------------------------------ */
/* Data                                                                */
/* ------------------------------------------------------------------ */

type Recipe = {
  id: string;
  title: string;
  contributor: string;
  href: string;
  lifecycle?: string;
};

const api = createApiClient(getAccessToken);

const unique = (values: string[]) => Array.from(new Set(values));
const SORTS = ["Recently Added", "Name A–Z", "Name Z–A"];

const TABS = [
  { id: "recipes", icon: "grid", label: "All Recipes" },
  { id: "collections", icon: "book", label: "My Collections" },
  { id: "contributors", icon: "users", label: "By Contributor" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const MONOGRAMS = [
  { bg: "#f4dbbe", fg: "#621237" },
  { bg: "#efc9b8", fg: "#7a2a1f" },
  { bg: "#e9d6c3", fg: "#51132d" },
  { bg: "#f1e0b8", fg: "#6b3a12" },
];

function monogramFor(name: string) {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  return MONOGRAMS[hash % MONOGRAMS.length];
}

function initialOf(name: string) {
  return Array.from(name.trim())[0]?.toUpperCase() ?? "?";
}

/* ------------------------------------------------------------------ */
/* Persisted state (localStorage, hydration-safe)                      */
/* ------------------------------------------------------------------ */

function usePersistedState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(initial);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw !== null) setValue(JSON.parse(raw) as T);
    } catch {
      /* storage unavailable or corrupt: keep the default */
    }
    setHydrated(true);
  }, [key]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* storage full or blocked: ignore */
    }
  }, [key, value, hydrated]);

  return [value, setValue] as const;
}

/* ------------------------------------------------------------------ */
/* Filter dropdown                                                     */
/* ------------------------------------------------------------------ */

type MenuPanelProps = {
  id: string;
  labelledBy: string;
  options: readonly string[];
  value: string;
  onSelect: (option: string) => void;
};

// Only mounted while open, so it never renders on the server.
function MenuPanel({ id, labelledBy, options, value, onSelect }: MenuPanelProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [alignEnd, setAlignEnd] = useState(false);

  // Flip to the right edge if the panel would overflow the viewport.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.getBoundingClientRect().right > window.innerWidth - 8) setAlignEnd(true);
  }, []);

  // Move focus to the current choice when the menu opens.
  useEffect(() => {
    const items = Array.from(
      ref.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? [],
    );
    (items.find((item) => item.getAttribute("aria-checked") === "true") ?? items[0])?.focus();
  }, []);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const items = Array.from(
      ref.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? [],
    );
    if (!items.length) return;
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    let next: number;
    if (event.key === "ArrowDown") next = index < 0 ? 0 : (index + 1) % items.length;
    else if (event.key === "ArrowUp") next = index < 0 ? items.length - 1 : (index - 1 + items.length) % items.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = items.length - 1;
    else return;
    event.preventDefault();
    items[next].focus();
  }

  return (
    <div
      ref={ref}
      id={id}
      role="menu"
      aria-labelledby={labelledBy}
      className={`${styles.menuPanel} ${alignEnd ? styles.menuEnd : ""}`}
      onKeyDown={onKeyDown}
    >
      {options.map((option) => (
        <button
          key={option}
          type="button"
          role="menuitemradio"
          aria-checked={option === value}
          className={styles.menuItem}
          onClick={() => onSelect(option)}
        >
          <span>{option}</span>
          {option === value && (
            <span className={styles.tick} aria-hidden="true">
              ✓
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

type FilterMenuProps = {
  id: string;
  label: string;
  value: string;
  defaultValue: string;
  options: readonly string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChange: (value: string) => void;
};

function FilterMenu({ id, label, value, defaultValue, options, open, onOpenChange, onChange }: FilterMenuProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const active = value !== defaultValue;

  // Close on outside click or when focus moves elsewhere.
  useEffect(() => {
    if (!open) return;
    function outside(event: Event) {
      if (!rootRef.current?.contains(event.target as Node)) onOpenChange(false);
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open, onOpenChange]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" && open) {
      event.stopPropagation();
      onOpenChange(false);
      triggerRef.current?.focus();
    } else if (event.key === "ArrowDown" && !open && event.target === triggerRef.current) {
      event.preventDefault();
      onOpenChange(true);
    }
  }

  function select(option: string) {
    onChange(option);
    onOpenChange(false);
    triggerRef.current?.focus();
  }

  return (
    <div className={styles.menu} ref={rootRef} onKeyDown={onKeyDown}>
      <button
        ref={triggerRef}
        id={`${id}-trigger`}
        type="button"
        className={`${styles.filter} ${active ? styles.filterActive : ""}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? `${id}-menu` : undefined}
        onClick={() => onOpenChange(!open)}
      >
        {label}: {value}
        <span className={`${styles.chev} ${open ? styles.chevOpen : ""}`} aria-hidden="true">
          <Icon name="chevron" size={15} />
        </span>
      </button>
      {open && (
        <MenuPanel
          id={`${id}-menu`}
          labelledBy={`${id}-trigger`}
          options={options}
          value={value}
          onSelect={select}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function CookbookPage() {
  const [savedRecipes, setSavedRecipes] = useState<RecipeSummary[]>([]);
  const [contributors, setContributors] = useState<ContributorDetail[]>([]);
  const [collections, setCollections] = useState<CollectionDetail[]>([]);
  const [recipesLoading, setRecipesLoading] = useState(true);
  const [recipesError, setRecipesError] = useState("");
  const [tab, setTab] = useState<TabId>("recipes");
  const [viewRaw, setViewRaw] = usePersistedState<string>("cookbook:view", "grid");
  const [query, setQuery] = useState("");
  const [contributor, setContributor] = useState("All");
  const [sort, setSort] = useState("Recently Added");
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [newCollectionName, setNewCollectionName] = useState("");
  const [collectionError, setCollectionError] = useState("");
  const [creatingCollection, setCreatingCollection] = useState(false);
  const [activeCollection, setActiveCollection] = useState<CollectionDetail>();
  const [collectionRecipeIds, setCollectionRecipeIds] = useState<string[]>([]);
  const [collectionLoading, setCollectionLoading] = useState(false);
  const [collectionViewError, setCollectionViewError] = useState("");

  async function openCollection(collection: CollectionDetail) {
    setActiveCollection(collection); setCollectionRecipeIds([]); setCollectionViewError(""); setCollectionLoading(true);
    try {
      const result = await api<ApiSuccess<CollectionDetail>>(`/collections/${encodeURIComponent(collection.id)}`);
      setCollectionRecipeIds(result.data.recipeIds ?? []);
    } catch (cause) { setCollectionViewError(cause instanceof Error ? cause.message : "Could not load this collection."); }
    finally { setCollectionLoading(false); }
  }

  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const view = viewRaw === "list" ? "list" : "grid";

  useEffect(() => {
    let active = true;
    async function loadCookbook() {
      try {
        async function allPages<T>(path: (page: number) => string) {
          const all: T[] = [];
          for (let page = 1; ; page++) {
            const result = await api<ApiSuccess<T[]>>(path(page));
            all.push(...result.data);
            if (!result.meta || all.length >= result.meta.total || !result.data.length) return all;
          }
        }
        const [recipes, people, savedCollections] = await Promise.all([
          allPages<RecipeSummary>((page) => `/recipes?view=summary&page=${page}&pageSize=50`),
          allPages<ContributorDetail>((page) => `/contributors?page=${page}&pageSize=50`),
          allPages<CollectionDetail>((page) => `/collections?page=${page}&pageSize=50`),
        ]);
        if (active) { setSavedRecipes(recipes); setContributors(people); setCollections(savedCollections); }
      } catch (cause) {
        if (active) setRecipesError(cause instanceof Error ? cause.message : "Could not load saved recipes.");
      } finally {
        if (active) setRecipesLoading(false);
      }
    }
    void loadCookbook();
    return () => { active = false; };
  }, []);

  const allRecipes = useMemo(() => {
    const contributorNames = new Map(contributors.map((person) => [person.id, person.displayName]));
    const saved = savedRecipes.map((recipe): Recipe => ({
      id: recipe.id,
      title: recipe.title,
      contributor: recipe.contributorId ? contributorNames.get(recipe.contributorId) ?? "Family contributor" : "You",
      href: `/recipes/${recipe.id}`,
      lifecycle: recipe.lifecycle,
    }));
    return saved;
  }, [savedRecipes, contributors]);

  const filtersActive =
    query.trim() !== "" || contributor !== "All";

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = allRecipes.filter(
      (recipe) =>
        (!q || recipe.title.toLowerCase().includes(q) || recipe.contributor.toLowerCase().includes(q)) &&
        (contributor === "All" || recipe.contributor === contributor),
    );
    if (sort === "Name A–Z") list.sort((a, b) => a.title.localeCompare(b.title));
    else if (sort === "Name Z–A") list.sort((a, b) => b.title.localeCompare(a.title));
    return list;
  }, [allRecipes, query, contributor, sort]);

  function clearFilters() {
    setQuery("");
    setContributor("All");
  }

  function showContributorRecipes(name: string) {
    setQuery("");
    setContributor(name);
    setTab("recipes");
  }

  async function addCollection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newCollectionName.trim();
    if (!name || creatingCollection) return;
    setCreatingCollection(true);
    setCollectionError("");
    try {
      const input: CreateCollectionInput = { name };
      const response = await api<ApiSuccess<CollectionDetail>>("/collections", { method: "POST", body: JSON.stringify(input) });
      setCollections((current) => [response.data, ...current]);
      setNewCollectionName("");
    } catch (cause) {
      setCollectionError(cause instanceof Error ? cause.message : "Could not create collection.");
    } finally { setCreatingCollection(false); }
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const current = TABS.findIndex((item) => item.id === tab);
    let next = current;
    if (event.key === "ArrowRight") next = (current + 1) % TABS.length;
    else if (event.key === "ArrowLeft") next = (current - 1 + TABS.length) % TABS.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = TABS.length - 1;
    else return;
    event.preventDefault();
    setTab(TABS[next].id);
    tabRefs.current[next]?.focus();
  }

  const menus = [
    { id: "contributor", label: "Contributor", value: contributor, options: ["All", ...unique(allRecipes.map((recipe) => recipe.contributor)).sort()], defaultValue: "All", set: setContributor },
    { id: "sort", label: "Sort", value: sort, options: SORTS, defaultValue: "Recently Added", set: setSort },
  ];

  return (
    <section className={styles.page} aria-labelledby="cookbook-title">
      <div className={styles.banner}>
        <div>
          <h1 id="cookbook-title">My Cookbook</h1>
          <p>All your family recipes, organized your way.</p>
        </div>
        <img src="/images/demo/kitchen-still-life.png" alt="" decoding="async" />
      </div>

      <div className={styles.headingRow}>
        <div className={styles.tabs} role="tablist" aria-label="Cookbook views" onKeyDown={onTabKeyDown}>
          {TABS.map((item, index) => {
            const selected = tab === item.id;
            return (
              <button
                key={item.id}
                ref={(node) => {
                  tabRefs.current[index] = node;
                }}
                id={`cookbook-tab-${item.id}`}
                type="button"
                role="tab"
                className={styles.tab}
                aria-selected={selected}
                aria-controls="cookbook-panel"
                tabIndex={selected ? 0 : -1}
                onClick={() => setTab(item.id)}
              >
                <Icon name={item.icon} size={23} />
                <span>{item.label}</span>
                {item.id === "recipes" && <span className={styles.count}>{allRecipes.length}</span>}
              </button>
            );
          })}
        </div>
        <Link className={styles.primary} href="/preserve">
          <Icon name="video" size={21} />
          Preserve a Recipe
        </Link>
      </div>

      {tab === "recipes" && (
        <>
          <div className={styles.toolbar} role="group" aria-label="Search, filter and sort recipes">
            <input
              className={styles.search}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search recipes"
              aria-label="Search recipes"
              autoComplete="off"
              enterKeyHint="search"
            />
            {menus.map((menu) => (
              <FilterMenu
                key={menu.id}
                id={menu.id}
                label={menu.label}
                value={menu.value}
                defaultValue={menu.defaultValue}
                options={menu.options}
                open={openMenu === menu.id}
                onOpenChange={(open) =>
                  setOpenMenu((current) => (open ? menu.id : current === menu.id ? null : current))
                }
                onChange={menu.set}
              />
            ))}
            <span className={styles.view} role="group" aria-label="Layout">
              <button
                type="button"
                className={view === "grid" ? styles.viewActive : ""}
                onClick={() => setViewRaw("grid")}
                aria-pressed={view === "grid"}
                aria-label="Grid view"
              >
                <Icon name="grid" />
              </button>
              <button
                type="button"
                className={view === "list" ? styles.viewActive : ""}
                onClick={() => setViewRaw("list")}
                aria-pressed={view === "list"}
                aria-label="List view"
              >
                <Icon name="list" />
              </button>
            </span>
          </div>
          <div className={styles.results} aria-live="polite">
            <span>
              {filtersActive
                ? `Showing ${visible.length} of ${allRecipes.length} recipes`
                : `${allRecipes.length} recipes`}
            </span>
            {filtersActive && (
              <button type="button" className={styles.clear} onClick={clearFilters}>
                Clear filters
              </button>
            )}
          </div>
        </>
      )}

      <div className={styles.content}>
        <div
          key={tab}
          id="cookbook-panel"
          className={styles.main}
          role="tabpanel"
          aria-labelledby={`cookbook-tab-${tab}`}
        >
          {tab === "recipes" &&
            (recipesLoading ? <p role="status">Loading your recipes…</p> : recipesError ? <p role="alert">{recipesError}</p> : visible.length === 0 ? (
              <div className={styles.empty}>
                <h2>{allRecipes.length === 0 ? "No saved recipes yet" : "No recipes match"}</h2>
                <p>{allRecipes.length === 0 ? "Preserve a recipe to start building your cookbook." : "Try a different search, or clear your filters to see everything."}</p>
                {allRecipes.length === 0 ? <Link className={styles.outline} href="/preserve">Preserve a Recipe <Icon name="arrow" /></Link> : <button type="button" onClick={clearFilters}>Clear filters</button>}
              </div>
            ) : (
              <div className={`${styles.grid} ${view === "list" ? styles.list : ""}`}>
                {visible.map((recipe) => (
                    <article className={styles.card} key={recipe.id}>
                      <div className={styles.thumb}><img src="/images/recipe-placeholder.png" alt="" loading="lazy" decoding="async" /></div>
                      <div className={styles.cardBody}>
                        <h2>
                          <Link href={recipe.href} className={styles.stretch}>
                            {recipe.title}
                          </Link>
                        </h2>
                        <p>
                          <span className={styles.avatar} aria-hidden="true">
                            {initialOf(recipe.contributor)}
                          </span>
                          {recipe.contributor}
                        </p>
                        <small>{recipe.lifecycle === "candidate" || recipe.lifecycle === "in_review" ? "Ready to review" : recipe.lifecycle?.replaceAll("_", " ") ?? "Saved recipe"}</small>
                      </div>
                    </article>
                ))}
              </div>
            ))}

          {tab === "collections" && (
            <>
              {activeCollection ? <section aria-label={activeCollection.name}>
                <button type="button" className={styles.collectionBack} onClick={() => setActiveCollection(undefined)}>? All collections</button>
                <h2>{activeCollection.name}</h2>
                {collectionLoading ? <p role="status">Loading recipes?</p> : collectionViewError ? <p role="alert">{collectionViewError}</p> : collectionRecipeIds.length === 0 ? <div className={styles.empty}><h2>No recipes yet</h2><p>Open a recipe and choose Add to collection.</p></div> : <div className={styles.grid}>{allRecipes.filter((recipe) => collectionRecipeIds.includes(recipe.id)).map((recipe) => <article className={styles.card} key={recipe.id}><Link className={styles.collectionRecipe} href={recipe.href}><div className={styles.thumb}><img src="/images/recipe-placeholder.png" alt="" loading="lazy" /></div><div className={styles.cardBody}><h2>{recipe.title}</h2><p>{recipe.contributor}</p></div></Link></article>)}</div>}
              </section> : <>
              <form className={styles.toolbar} onSubmit={(event) => void addCollection(event)} aria-label="Create a collection">
                <input className={styles.search} aria-label="Collection name" maxLength={160} value={newCollectionName} onChange={(event) => setNewCollectionName(event.target.value)} placeholder="Name a collection" required />
                <button className={styles.primary} type="submit" disabled={creatingCollection || !newCollectionName.trim()}>{creatingCollection ? "Creating…" : "Create collection"}</button>
              </form>
              {collectionError && <p role="alert">{collectionError}</p>}
              {collections.length === 0 ? <div className={styles.empty}><h2>No collections yet</h2><p>Create a collection to group recipes your way.</p></div> : <div className={styles.grid}>
              {collections.map((collection) => (
                <article className={styles.card} key={collection.id}>
                  <div className={styles.thumb}><img src="/images/collection-placeholder.svg" alt="" loading="lazy" decoding="async" /></div>
                  <div className={styles.cardBody}><h2>{collection.name}</h2><p>{collection.description ?? "Recipe collection"}</p><button type="button" className={styles.collectionOpen} onClick={() => void openCollection(collection)}>View collection ?</button></div>
                </article>
              ))}
              </div>}
              </>}
            </>
          )}

          {tab === "contributors" && (
            allRecipes.length === 0 ? <div className={styles.empty}><h2>No contributors yet</h2><p>Contributors will appear here when you save recipes from them.</p></div> : <div className={styles.grid}>
              {unique(allRecipes.map((recipe) => recipe.contributor)).map((name) => {
                const count = allRecipes.filter((recipe) => recipe.contributor === name).length;
                const tone = monogramFor(name);
                return (
                  <button
                    type="button"
                    className={styles.person}
                    key={name}
                    onClick={() => showContributorRecipes(name)}
                    aria-label={`View ${count} ${count === 1 ? "recipe" : "recipes"} by ${name}`}
                  >
                    <span className={styles.personAvatar} style={{ background: tone.bg, color: tone.fg }} aria-hidden="true">
                      {initialOf(name)}
                    </span>
                    <span className={styles.personText}>
                      <b>{name}</b>
                      <small>
                        {count} {count === 1 ? "recipe" : "recipes"}
                      </small>
                    </span>
                    <span className={styles.personArrow} aria-hidden="true">
                      <Icon name="arrow" />
                    </span>
                  </button>
                );
              })}
              <Link href="/family" className={`${styles.outline} ${styles.span}`}>
                Explore family contributors <Icon name="arrow" />
              </Link>
            </div>
          )}
        </div>

      </div>
    </section>
  );
}
