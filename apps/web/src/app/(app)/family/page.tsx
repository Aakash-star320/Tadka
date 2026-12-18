"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import Link from "next/link";
import type { ApiSuccess, ContributorDetail } from "@tadka/contracts";
import { createApiClient } from "../../../lib/api";
import { getAccessToken } from "../../../lib/cognito";
import { Icon } from "../../../components/icon";
import styles from "./page.module.css";

const SAMPLE_MEMBERS = [
  { name: "Dadi", bio: "Traditional recipes and kitchen wisdom.", image: "family-portrait" },
  { name: "Mummy", bio: "Everyday meals made extra special.", image: "mummy" },
  { name: "Papa", bio: "Festive dishes and family favourites.", image: "papa" },
  { name: "Nani", bio: "Recipes with the taste of childhood.", image: "nani" },
] as const;

const TABS = [
  { id: "all", icon: "users", label: "All Members" },
  { id: "contributors", icon: "chef", label: "Contributors" },
  { id: "stories", icon: "book", label: "Stories" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const MAX_NAME_LENGTH = 160;
const TOAST_MS = 4200;
const FRESH_MS = 2400;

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

export default function FamilyPage() {
  const [tab, setTab] = useState<TabId>("all");
  const [contributors, setContributors] = useState<ContributorDetail[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [reloadKey, setReloadKey] = useState(0);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [newName, setNewName] = useState("");
  const [formError, setFormError] = useState("");
  const [toast, setToast] = useState("");
  const [freshId, setFreshId] = useState<string | null>(null);

  const addButtonRef = useRef<HTMLButtonElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const getApi = useCallback(() => createApiClient(getAccessToken), []);

  // Load every page of contributors. Re-runs when the person taps "Try again".
  useEffect(() => {
    let active = true;
    setStatus("loading");
    (async () => {
      try {
        const api = getApi();
        const all: ContributorDetail[] = [];
        for (let page = 1; ; page++) {
          const result = await api<ApiSuccess<ContributorDetail[]>>(
            `/contributors?page=${page}&pageSize=50`,
          );
          all.push(...result.data);
          if (!result.meta || all.length >= result.meta.total || !result.data.length) break;
        }
        if (!active) return;
        // Keep anyone added while this request was still in flight.
        setContributors((current) => {
          const loaded = new Set(all.map((person) => person.id));
          return [...all, ...current.filter((person) => !loaded.has(person.id))];
        });
        setStatus("ready");
      } catch {
        if (active) setStatus("error");
      }
    })();
    return () => {
      active = false;
    };
  }, [getApi, reloadKey]);

  // Auto-dismiss the confirmation toast.
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  // Bring a newly added card into view and highlight it briefly.
  useEffect(() => {
    if (!freshId) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document
      .getElementById(`member-${freshId}`)
      ?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
    const timer = setTimeout(() => setFreshId(null), FRESH_MS);
    return () => clearTimeout(timer);
  }, [freshId]);

  function toggleForm() {
    setFormError("");
    setAdding((open) => !open);
  }

  function closeForm() {
    setAdding(false);
    setFormError("");
    addButtonRef.current?.focus();
  }

  function onFormKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key === "Escape" && !saving) {
      event.stopPropagation();
      closeForm();
    }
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

  async function addContributor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const displayName = newName.trim().replace(/\s+/g, " ");
    if (!displayName || saving) return;

    const duplicate = contributors.some(
      (person) => person.displayName.trim().toLowerCase() === displayName.toLowerCase(),
    );
    if (duplicate) {
      setFormError(`“${displayName}” is already in your family. Use a different name to tell them apart.`);
      return;
    }

    setSaving(true);
    setFormError("");
    try {
      const api = getApi();
      const result = await api<ApiSuccess<ContributorDetail>>("/contributors", {
        method: "POST",
        body: JSON.stringify({ displayName }),
      });
      setContributors((current) => [...current, result.data]);
      setNewName("");
      setAdding(false);
      setTab((current) => (current === "stories" ? "all" : current));
      setFreshId(result.data.id);
      setToast(`${displayName} joined your family cookbook.`);
      addButtonRef.current?.focus({ preventScroll: true });
    } catch (cause) {
      setFormError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Couldn’t add this member. Check your connection and try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  const memberCount = SAMPLE_MEMBERS.length + contributors.length;
  const trimmedLength = newName.length;

  return (
    <section className={styles.page} aria-labelledby="family-title">
      <div className={styles.hero}>
        <div>
          <h1 id="family-title">Our Family Cookbook</h1>
          <p>
            The people, stories, and recipes that make our cookbook special.{" "}
            <small>Sample archive</small>
          </p>
        </div>
        <img src="/images/demo/kitchen-still-life.png" alt="" decoding="async" />
      </div>

      <div className={styles.actions}>
        <div className={styles.tabs} role="tablist" aria-label="Family sections" onKeyDown={onTabKeyDown}>
          {TABS.map((item, index) => {
            const selected = tab === item.id;
            return (
              <button
                key={item.id}
                ref={(node) => {
                  tabRefs.current[index] = node;
                }}
                id={`family-tab-${item.id}`}
                className={styles.tab}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls="family-panel"
                tabIndex={selected ? 0 : -1}
                onClick={() => setTab(item.id)}
              >
                <Icon name={item.icon} />
                <span>{item.label}</span>
                {item.id !== "stories" && <span className={styles.count}>{memberCount}</span>}
              </button>
            );
          })}
        </div>

        <button
          ref={addButtonRef}
          className={`${styles.add} ${adding ? styles.addOpen : ""}`}
          type="button"
          onClick={toggleForm}
          aria-expanded={adding}
          aria-controls="add-family-member"
        >
          <span className={styles.plus} aria-hidden="true">
            <Icon name="plus" />
          </span>
          {adding ? "Close" : "Add Family Member"}
        </button>
      </div>

      {adding && (
        <form
          id="add-family-member"
          className={styles.addForm}
          onSubmit={(event) => void addContributor(event)}
          onKeyDown={onFormKeyDown}
          noValidate
        >
          <label htmlFor="family-name">Family member’s name</label>
          <div className={styles.addRow}>
            <input
              id="family-name"
              value={newName}
              onChange={(event) => {
                setNewName(event.target.value);
                if (formError) setFormError("");
              }}
              maxLength={MAX_NAME_LENGTH}
              placeholder="e.g. Maa"
              autoComplete="off"
              enterKeyHint="done"
              readOnly={saving}
              aria-invalid={Boolean(formError)}
              aria-describedby={formError ? "family-name-error" : "family-name-hint"}
              autoFocus
            />
            <button type="submit" disabled={saving || !newName.trim()} aria-busy={saving}>
              {saving && <span className={styles.spinner} aria-hidden="true" />}
              {saving ? "Adding…" : "Add member"}
            </button>
          </div>
          <div className={styles.addMeta}>
            {formError ? (
              <p id="family-name-error" className={styles.fieldError} role="alert">
                {formError}
              </p>
            ) : (
              <p id="family-name-hint" className={styles.hint}>
                Press Enter to add, or Esc to cancel.
              </p>
            )}
            {trimmedLength >= MAX_NAME_LENGTH - 40 && (
              <span className={styles.counter} aria-hidden="true">
                {trimmedLength}/{MAX_NAME_LENGTH}
              </span>
            )}
          </div>
        </form>
      )}

      {status === "error" && (
        <div className={styles.notice} role="alert">
          <p>Couldn’t load your contributors. Check your connection and try again.</p>
          <button type="button" onClick={() => setReloadKey((key) => key + 1)}>
            Try again
          </button>
        </div>
      )}

      <div
        key={tab}
        id="family-panel"
        className={styles.panel}
        role="tabpanel"
        aria-labelledby={`family-tab-${tab}`}
      >
        {tab === "stories" ? (
          <div className={styles.empty}>
            <span className={styles.emptyIcon} aria-hidden="true">
              <Icon name="book" />
            </span>
            <h2>Stories aren’t available yet</h2>
            <p>For now, browse the recipes each family member has shared.</p>
            <button type="button" onClick={() => setTab("all")}>
              Browse members
            </button>
          </div>
        ) : (
          <>
            <div className={styles.cards}>
              {SAMPLE_MEMBERS.map((member) => (
                <article className={styles.item} key={member.name}>
                  <Link
                    href={`/family/sample-${member.name.toLowerCase()}`}
                    className={styles.card}
                    aria-label={`View ${member.name}’s sample recipes`}
                  >
                    <div className={styles.media}>
                      <img
                        src={`/images/demo/${member.image}.png`}
                        alt="Generated sample contributor portrait"
                        loading="lazy"
                        decoding="async"
                      />
                    </div>
                    <h2>{member.name}</h2>
                    <small>Sample contributor</small>
                    <p>{member.bio}</p>
                    <span className={styles.cta}>
                      View Recipes
                      <span className={styles.arrow}>
                        <Icon name="arrow" />
                      </span>
                    </span>
                  </Link>
                </article>
              ))}

              {contributors.map((person) => {
                const tone = monogramFor(person.displayName);
                return (
                  <article className={styles.item} id={`member-${person.id}`} key={person.id}>
                    <Link
                      href={`/family/${encodeURIComponent(person.id)}`}
                      className={`${styles.card} ${freshId === person.id ? styles.fresh : ""}`}
                      aria-label={`View ${person.displayName}’s recipes`}
                    >
                      <div
                        className={styles.monogram}
                        style={{ background: tone.bg, color: tone.fg }}
                        aria-hidden="true"
                      >
                        {initialOf(person.displayName)}
                      </div>
                      <h2>{person.displayName}</h2>
                      <small>Family contributor</small>
                      <p>Explore recipes shared by {person.displayName}.</p>
                      <span className={styles.cta}>
                        View Recipes
                        <span className={styles.arrow}>
                          <Icon name="arrow" />
                        </span>
                      </span>
                    </Link>
                  </article>
                );
              })}

              {status === "loading" && (
                <div className={styles.skeleton} aria-hidden="true">
                  <span className={styles.skImage} />
                  <span className={styles.skLine} />
                  <span className={`${styles.skLine} ${styles.skShort}`} />
                  <span className={styles.skPill} />
                </div>
              )}

              {tab === "all" && (
                <article className={styles.item}>
                  <Link href="/family/internet" className={styles.card}>
                    <div className={styles.media}>
                      <img
                        src="/images/collection-placeholder.svg"
                        alt="Recipe collection placeholder"
                        loading="lazy"
                        decoding="async"
                      />
                    </div>
                    <h2>Internet</h2>
                    <small>Recipe source</small>
                    <p>Recipes you’ve saved from the internet, together in one place.</p>
                    <span className={styles.cta}>
                      View Recipes
                      <span className={styles.arrow}>
                        <Icon name="arrow" />
                      </span>
                    </span>
                  </Link>
                </article>
              )}

              {!adding && (
                <button type="button" className={styles.addTile} onClick={() => setAdding(true)}>
                  <span className={styles.addTileIcon} aria-hidden="true">
                    <Icon name="plus" />
                  </span>
                  <strong>Add a family member</strong>
                  <span>Give their recipes a home of their own.</span>
                </button>
              )}
            </div>

            <div className={styles.bottom}>
              <article>
                <h2>
                  <Icon name="users" /> Family at a Glance
                </h2>
                <div>
                  <span>
                    <Icon name="chef" />
                    <b>{memberCount}</b>Contributors
                  </span>
                  <span>
                    <Icon name="book" />
                    <b>—</b>Verified recipes
                  </span>
                  <span>
                    <Icon name="sparkles" />
                    <b>—</b>Collections
                  </span>
                </div>
              </article>
              <article>
                <h2>
                  <Icon name="clock" /> Recent Family Contributions
                </h2>
                <p>
                  No verified contributions yet. Uploaded videos become reviewable
                  candidates first.
                </p>
              </article>
            </div>
          </>
        )}
      </div>

      <div className={styles.toastRegion} role="status" aria-live="polite">
        {toast && (
          <div className={styles.toast} key={toast}>
            <Icon name="sparkles" />
            <span>{toast}</span>
          </div>
        )}
      </div>
    </section>
  );
}
