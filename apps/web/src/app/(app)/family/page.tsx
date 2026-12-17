"use client";
import { useState } from "react";
import Link from "next/link";
import { Icon } from "../../../components/icon";
import styles from "./page.module.css";
const people = [
  ["Dadi", "Traditional recipes and kitchen wisdom."],
  ["Mummy", "Everyday meals made extra special."],
  ["Papa", "Festive dishes and family favourites."],
  ["Nani", "Recipes with the taste of childhood."],
];
export default function FamilyPage() {
  const [tab, setTab] = useState("all");
  return (
    <section className={styles.page}>
      <div className={styles.hero}>
        <div>
          <h1>Our Family Cookbook</h1>
          <p>
            The people, stories, and recipes that make our cookbook special.{" "}
            <small>Sample archive</small>
          </p>
        </div>
        <img src="/images/demo/kitchen-still-life.png" alt="" />
      </div>
      <div className={styles.actions}>
        <nav>
          {[
            ["all", "users", "All Members (4)"],
            ["contributors", "chef", "Contributors (4)"],
            ["stories", "book", "Stories"],
          ].map(([id, icon, label]) => (
            <button
              className={tab === id ? styles.active : ""}
              onClick={() => setTab(id)}
              key={id}
            >
              <Icon name={icon as "users"} />
              {label}
            </button>
          ))}
        </nav>
        <button className={styles.add}>
          <Icon name="plus" /> Add Family Member
        </button>
      </div>
      <div className={styles.cards}>
        {people.map(([name, bio]) => (
          <article key={name}>
            <img
              src={`/images/demo/${name === "Dadi" ? "family-portrait" : name.toLowerCase()}.png`}
              alt="Generated sample contributor portrait"
            />
            <button className={styles.more}>•••</button>
            <h2>{name}</h2>
            <small>Sample contributor</small>
            <p>{bio}</p>
            <Link href="/cookbook" className={styles.recipes}>
              View Recipes <Icon name="arrow" />
            </Link>
          </article>
        ))}
      </div>
      <div className={styles.bottom}>
        <article>
          <h2>
            <Icon name="users" /> Family at a Glance
          </h2>
          <div>
            <span>
              <Icon name="chef" />
              <b>4</b>Contributors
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
    </section>
  );
}
