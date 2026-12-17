"use client";
import Link from "next/link";
import { useState } from "react";
import { Icon } from "../../../components/icon";
import styles from "./page.module.css";
const results = [
  ["Gajar ka Halwa", "Dadi's sample recipe"],
  ["Gajar Halwa (Quick)", "Mummy's sample recipe"],
  ["Gajar Halwa (Traditional)", "Papa's sample recipe"],
  ["Gajar Halwa with Mawa", "Nani's sample recipe"],
  ["Gajar Halwa (Festive)", "Dadi's sample recipe"],
  ["Gajar ka Halwa (Family version)", "Mummy's sample recipe"],
];
export default function SearchPage() {
  const [query, setQuery] = useState("gajar ka halwa");
  const [tab, setTab] = useState("all");
  return (
    <section className={styles.page}>
      <div className={styles.banner}>
        <div>
          <h1>Search Recipes</h1>
          <p>
            Find recipes, ingredients, or family wisdom in your cookbook.{" "}
            <small>Demo search</small>
          </p>
        </div>
        <img src="/images/demo/kitchen-still-life.png" alt="" />
      </div>
      <form className={styles.search} onSubmit={(e) => e.preventDefault()}>
        <Icon name="search" />
        <input
          aria-label="Search demo recipes"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button aria-label="Clear" type="button" onClick={() => setQuery("")}>
          <Icon name="close" />
        </button>
        <button type="submit">Search</button>
      </form>
      <nav className={styles.tabs}>
        {[
          ["all", "grid", "All Results (6)"],
          ["recipes", "chef", "Recipes (6)"],
          ["ingredients", "leaf", "Ingredients"],
          ["family", "users", "Family & Contributors"],
        ].map(([id, icon, label]) => (
          <button
            className={tab === id ? styles.active : ""}
            onClick={() => setTab(id)}
            key={id}
          >
            <Icon name={icon as "grid"} />
            {label}
          </button>
        ))}
      </nav>
      <div className={styles.content}>
        <aside>
          <h2>
            <Icon name="filter" /> Filters
          </h2>
          {[
            ["Cuisine", ["North Indian", "South Indian", "Gujarati"]],
            ["Meal Type", ["Dessert", "Main Course", "Snack"]],
            [
              "Evidence",
              ["Contributor speech", "Visual observation", "AI inference"],
            ],
          ].map(([title, choices]) => (
            <div className={styles.filter} key={String(title)}>
              <b>
                {title}
                <Icon name="chevron" size={15} />
              </b>
              {(choices as string[]).map((choice, index) => (
                <label key={choice}>
                  <input type="checkbox" defaultChecked={index === 0} />
                  {choice}
                </label>
              ))}
            </div>
          ))}
        </aside>
        <div className={styles.results}>
          <div className={styles.resultHead}>
            <span>
              <b>6 sample recipes</b> found for “{query || "…"}”
            </span>
            <button>
              Sort by: Most Relevant <Icon name="chevron" />
            </button>
          </div>
          <div className={styles.grid}>
            {results.map(([title, byline]) => (
              <Link
                href="/recipes/sample-gajar-halwa"
                className={styles.card}
                key={title}
              >
                <div className={styles.imageWrap}>
                  <img
                    src="/images/demo/halwa.png"
                    alt="Sample halwa photography"
                  />
                  <span>
                    <Icon name="play" size={13} /> Demo
                  </span>
                </div>
                <h2>{title}</h2>
                <p>✦ {byline}</p>
                <small>Sample content · verify before saving</small>
                <Icon name="bookmark" />
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
