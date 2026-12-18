"use client";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import Link from "next/link";
import { Icon } from "../../../components/icon";
import { demoCollections } from "../../../components/demo-data";
import { SavedRecipes } from "../../../components/saved-recipes";
import styles from "./page.module.css";

/* ------------------------------------------------------------------ */
/* Data                                                                */
/* ------------------------------------------------------------------ */

type Recipe = {
  id: string;
  title: string;
  contributor: string;
  image: string;
  cuisine: string;
  meal: string;
};

// NOTE: `cuisine` and `meal` are placeholder metadata so the filters have
// something to work with. Replace them with real fields once recipes have them.
const RECIPES: readonly Recipe[] = [
  { id: "gajar-ka-halwa", title: "Gajar ka Halwa", contributor: "Dadi", image: "/images/recipe-placeholder.png", cuisine: "North Indian", meal: "Dessert" },
];

// Every sample card opens the one sample recipe page that exists today.
// Switch to a per-recipe path (e.g. `/recipes/sample-${recipe.id}`) once those pages exist.
const SAMPLE_RECIPE_HREF = "/recipes/sample-gajar-halwa";

const unique = (values: string[]) => Array.from(new Set(values));

const CUISINES = ["All", ...unique(RECIPES.map((r) => r.cuisine)).sort()];
const MEALS = ["All", ...unique(RECIPES.map((r) => r.meal)).sort()];
const CONTRIBUTORS = unique(RECIPES.map((r) => r.contributor));
const CONTRIBUTOR_OPTIONS = ["All", ...CONTRIBUTORS];
const SORTS = ["Recently Added", "Name A–Z", "Name Z–A"];

const SIDEBAR_COLLECTIONS = [
  { name: "Dadi's Recipes", image: "/images/collection-placeholder.svg" },
] as const;

const TABS = [
  { id: "recipes", icon: "grid", label: "All Recipes" },
  { id: "collections", icon: "book", label: "My Collections" },
  { id: "contributors", icon: "users", label: "By Contributor" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const TOAST_MS = 5000;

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

type ToastState = { id: number; message: string; undo?: () => void };

export default function CookbookPage() {
  const [tab, setTab] = useState<TabId>("recipes");
  const [viewRaw, setViewRaw] = usePersistedState<string>("cookbook:view", "grid");
  const [savedRaw, setSavedRaw] = usePersistedState<string[]>("cookbook:saved-sample-recipes", []);
  const [query, setQuery] = useState("");
  const [cuisine, setCuisine] = useState("All");
  const [meal, setMeal] = useState("All");
  const [contributor, setContributor] = useState("All");
  const [sort, setSort] = useState("Recently Added");
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const toastSeq = useRef(0);

  const view = viewRaw === "list" ? "list" : "grid";
  const savedIds = Array.isArray(savedRaw) ? savedRaw : [];

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  function showToast(message: string, undo?: () => void) {
    toastSeq.current += 1;
    setToast({ id: toastSeq.current, message, undo });
  }

  const filtersActive =
    query.trim() !== "" || cuisine !== "All" || meal !== "All" || contributor !== "All";

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = RECIPES.filter(
      (recipe) =>
        (!q || recipe.title.toLowerCase().includes(q) || recipe.contributor.toLowerCase().includes(q)) &&
        (cuisine === "All" || recipe.cuisine === cuisine) &&
        (meal === "All" || recipe.meal === meal) &&
        (contributor === "All" || recipe.contributor === contributor),
    );
    if (sort === "Name A–Z") list.sort((a, b) => a.title.localeCompare(b.title));
    else if (sort === "Name Z–A") list.sort((a, b) => b.title.localeCompare(a.title));
    return list;
  }, [query, cuisine, meal, contributor, sort]);

  function clearFilters() {
    setQuery("");
    setCuisine("All");
    setMeal("All");
    setContributor("All");
  }

  function showContributorRecipes(name: string) {
    setQuery("");
    setCuisine("All");
    setMeal("All");
    setContributor(name);
    setTab("recipes");
  }

  function setSaved(id: string, saved: boolean) {
    setSavedRaw((current) => {
      const list = Array.isArray(current) ? current : [];
      if (saved) return list.includes(id) ? list : [...list, id];
      return list.filter((item) => item !== id);
    });
  }

  function toggleSaved(recipe: Recipe) {
    const next = !savedIds.includes(recipe.id);
    setSaved(recipe.id, next);
    showToast(
      next ? `Saved ${recipe.title}` : `Removed ${recipe.title} from saved`,
      () => setSaved(recipe.id, !next),
    );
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
    { id: "cuisine", label: "Cuisine", value: cuisine, options: CUISINES, defaultValue: "All", set: setCuisine },
    { id: "meal", label: "Meal", value: meal, options: MEALS, defaultValue: "All", set: setMeal },
    { id: "contributor", label: "Contributor", value: contributor, options: CONTRIBUTOR_OPTIONS, defaultValue: "All", set: setContributor },
    { id: "sort", label: "Sort", value: sort, options: SORTS, defaultValue: "Recently Added", set: setSort },
  ];

  return (
    <section className={styles.page} aria-labelledby="cookbook-title">
      <div className={styles.banner}>
        <div>
          <h1 id="cookbook-title">My Cookbook</h1>
          <p>
            All your family recipes, organized your way.{" "}
            <small>Sample archive</small>
          </p>
        </div>
        <img src="/images/demo/kitchen-still-life.png" alt="" decoding="async" />
      </div>

      <SavedRecipes />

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
                {item.id === "recipes" && <span className={styles.count}>{RECIPES.length}</span>}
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
                ? `Showing ${visible.length} of ${RECIPES.length} recipes`
                : `${RECIPES.length} recipes`}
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
            (visible.length === 0 ? (
              <div className={styles.empty}>
                <h2>No recipes match</h2>
                <p>Try a different search, or clear your filters to see everything.</p>
                <button type="button" onClick={clearFilters}>
                  Clear filters
                </button>
              </div>
            ) : (
              <div className={`${styles.grid} ${view === "list" ? styles.list : ""}`}>
                {visible.map((recipe) => {
                  const saved = savedIds.includes(recipe.id);
                  return (
                    <article className={styles.card} key={recipe.id}>
                      <div className={styles.thumb}>
                        <img src={recipe.image} alt="" loading="lazy" decoding="async" />
                      </div>
                      <div className={styles.cardBody}>
                        <h2>
                          <Link href={SAMPLE_RECIPE_HREF} className={styles.stretch}>
                            {recipe.title}
                          </Link>
                        </h2>
                        <p>
                          <span className={styles.avatar} aria-hidden="true">
                            {initialOf(recipe.contributor)}
                          </span>
                          {`${recipe.contributor}'s recipe`}
                        </p>
                        <small>Sample content · reviewed details pending</small>
                      </div>
                      <button
                        type="button"
                        className={`${styles.save} ${saved ? styles.saved : ""}`}
                        aria-label={`Save ${recipe.title}`}
                        aria-pressed={saved}
                        onClick={() => toggleSaved(recipe)}
                      >
                        <Icon name="bookmark" />
                      </button>
                    </article>
                  );
                })}
              </div>
            ))}

          {tab === "collections" && (
            <div className={styles.grid}>
              {demoCollections.map((collection) => (
                <Link className={styles.card} href="/cookbook" key={collection.title}>
                  <div className={styles.thumb}>
                    <img src={collection.image} alt={collection.title} loading="lazy" decoding="async" />
                  </div>
                  <div className={styles.cardBody}>
                    <h2>{collection.title}</h2>
                    <p>{collection.count} sample recipe</p>
                  </div>
                </Link>
              ))}
            </div>
          )}

          {tab === "contributors" && (
            <div className={styles.grid}>
              {CONTRIBUTORS.map((name) => {
                const count = RECIPES.filter((recipe) => recipe.contributor === name).length;
                const tone = monogramFor(name);
                return (
                  <button
                    type="button"
                    className={styles.person}
                    key={name}
                    onClick={() => showContributorRecipes(name)}
                    aria-label={`View ${count} sample ${count === 1 ? "recipe" : "recipes"} by ${name}`}
                  >
                    <span className={styles.personAvatar} style={{ background: tone.bg, color: tone.fg }} aria-hidden="true">
                      {initialOf(name)}
                    </span>
                    <span className={styles.personText}>
                      <b>{name}</b>
                      <small>
                        {count} sample {count === 1 ? "recipe" : "recipes"}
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

        <aside className={styles.collections} aria-label="Your collections">
          <h2>
            <span>
              <Icon name="folder" /> Your Collections
            </span>
            <button
              type="button"
              aria-label="New collection"
              onClick={() => showToast("Creating collections isn’t available yet.")}
            >
              <Icon name="plus" />
            </button>
          </h2>
          {SIDEBAR_COLLECTIONS.map((item) => (
            <button type="button" className={styles.collection} key={item.name} onClick={() => setTab("collections")}>
              <img src={item.image} alt="" loading="lazy" decoding="async" />
              <span className={styles.collectionText}>
                <b>{item.name}</b>
                <small>Sample collection</small>
              </span>
              <span className={styles.collectionArrow} aria-hidden="true">
                <Icon name="arrow" size={18} />
              </span>
            </button>
          ))}
          <button type="button" className={styles.outline} onClick={() => setTab("collections")}>
            View All Collections <Icon name="arrow" />
          </button>
        </aside>
      </div>

      <div className={styles.toastRegion} role="status" aria-live="polite">
        {toast && (
          <div className={styles.toast} key={toast.id}>
            <span>{toast.message}</span>
            {toast.undo && (
              <button
                type="button"
                className={styles.toastAction}
                onClick={() => {
                  toast.undo?.();
                  setToast(null);
                }}
              >
                Undo
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
