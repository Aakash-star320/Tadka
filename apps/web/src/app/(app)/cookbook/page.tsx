"use client";
import Link from "next/link";
import { useState } from "react";
import { Icon } from "../../../components/icon";
import { demoCollections } from "../../../components/demo-data";
import styles from "./page.module.css";
const recipes = [
  ["Gajar ka Halwa", "Dadi's recipe", "halwa.png"],
  ["Aloo Paratha", "Mummy's recipe", "paratha.png"],
  ["Dal Makhani", "Papa's recipe", "dal-makhani.png"],
  ["Pani Puri", "Nani's recipe", "pani-puri.png"],
  ["Paneer Butter Masala", "Mummy's recipe", "paneer.png"],
  ["Kheer", "Dadi's recipe", "kheer.png"],
];
export default function CookbookPage() {
  const [tab, setTab] = useState("recipes");
  const [grid, setGrid] = useState(true);
  return (
    <section className={styles.page}>
      <div className={styles.banner}>
        <div>
          <h1>My Cookbook</h1>
          <p>
            All your family recipes, organized your way.{" "}
            <small>Sample archive</small>
          </p>
        </div>
        <img src="/images/demo/kitchen-still-life.png" alt="" />
      </div>
      <div className={styles.headingRow}>
        <nav className={styles.tabs}>
          {[
            ["recipes", "grid", "All Recipes (6)"],
            ["collections", "book", "My Collections"],
            ["contributors", "users", "By Contributor"],
          ].map(([id, icon, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={tab === id ? styles.active : ""}
            >
              <Icon name={icon as "grid"} size={23} />
              {label}
            </button>
          ))}
        </nav>
        <Link className={styles.primary} href="/preserve">
          <Icon name="video" size={21} />
          Preserve a Recipe
        </Link>
      </div>
      <div className={styles.toolbar}>
        {[
          "Cuisine: All",
          "Meal: All",
          "Contributor: All",
          "Sort: Recently Added",
        ].map((label) => (
          <button key={label}>
            {label}
            <Icon name="chevron" size={15} />
          </button>
        ))}
        <span className={styles.view}>
          <button
            className={grid ? styles.viewActive : ""}
            onClick={() => setGrid(true)}
          >
            <Icon name="grid" />
          </button>
          <button
            className={!grid ? styles.viewActive : ""}
            onClick={() => setGrid(false)}
          >
            <Icon name="list" />
          </button>
        </span>
      </div>
      <div className={styles.content}>
        <div className={styles.grid} style={!grid ? {gridTemplateColumns:"1fr"} : undefined}>
          {tab === "collections" ? demoCollections.map(collection=><Link className={styles.card} href="/cookbook" key={collection.title}><img style={{width:"100%",height:160,objectFit:"cover"}} src={collection.image} alt={collection.title}/><div className={styles.cardBody}><h2>{collection.title}</h2><p>{collection.count} sample recipes</p></div></Link>) : tab === "contributors" ? <Link href="/family" className={styles.outline}>Explore family contributors <Icon name="arrow"/></Link> : <>
          {recipes.map(([title, byline, image]) => (
            <article className={styles.card} key={title}>
              <Link href="/recipes/sample-gajar-halwa">
                <img
                  src={`/images/demo/${image}`}
                  alt="Sample dish photography"
                />
              </Link>
              <div className={styles.cardBody}>
                <h2>{title}</h2>
                <p>
                  <span className={styles.avatar}>✦</span>
                  {byline}
                </p>
                <small>Sample content · reviewed details pending</small>
                <button aria-label={`Save ${title}`}>
                  <Icon name="bookmark" />
                </button>
              </div>
            </article>
          ))}
          </>}
        </div>
        <aside className={styles.collections}>
          <h2>
            <span>
              <Icon name="folder" /> Your Collections
            </span>
            <button>
              <Icon name="plus" />
            </button>
          </h2>
          {[
            "Dadi's Recipes",
            "Festival Specials",
            "Everyday Meals",
            "Sweets & Desserts",
          ].map((name, index) => (
            <div className={styles.collection} key={name}>
              <img
                src={`/images/demo/${["family-portrait.png", "festival.png", "dal-makhani.png", "halwa.png"][index]}`}
                alt="Sample collection"
              />
              <span>
                <b>{name}</b>
                <small>Sample collection</small>
              </span>
              <i>⋮</i>
            </div>
          ))}
          <button className={styles.outline}>
            View All Collections <Icon name="arrow" />
          </button>
        </aside>
      </div>
    </section>
  );
}
