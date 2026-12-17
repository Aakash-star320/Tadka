"use client";
import { useState } from "react";
import { useParams } from "next/navigation";
import { Icon } from "../../../../components/icon";
import styles from "./page.module.css";
const ingredients = [
  ["Carrots (gajar)", "one large bowl", "confirmed"],
  ["Full cream milk", "as needed", "probable"],
  ["Sugar", "to taste", "confirmed"],
  ["Ghee", "thoda sa", "confirmed"],
  ["Cardamom powder", "a pinch", "uncertain"],
  ["Cashews", "one handful", "probable"],
];
const steps = [
  [
    "Prepare the carrots",
    "Wash, peel and finely grate the carrots.",
    "confirmed",
  ],
  [
    "Cook the carrots",
    "Warm slowly in the pan, stirring as they soften.",
    "probable",
  ],
  [
    "Add milk and simmer",
    "Add gradually and watch for a thicker texture.",
    "uncertain",
  ],
  [
    "Finish to taste",
    "Season and garnish in the contributor's preferred way.",
    "probable",
  ],
];
export default function CandidateRecipePage() {
  const recipeId = useParams<{ recipeId: string }>()?.recipeId;
  const [tab, setTab] = useState<"recipe" | "evidence">("recipe");
  const [checked, setChecked] = useState<number[]>([]);
  const [editing, setEditing] = useState(false);
  const [sampleTitle, setSampleTitle] = useState("Gajar ka Halwa");
  const [sampleIngredients, setSampleIngredients] = useState(ingredients);
  const [sampleSteps, setSampleSteps] = useState(steps);
  if (recipeId !== "sample-gajar-halwa") return <section className={styles.page}><a href="/preserve" className={styles.back}>← Back to processing</a><h1>Candidate ready</h1><p>The candidate is ready, but the recipe review service is not available yet. Please return when it is connected.</p><p>No recipe has been approved.</p></section>;
  return (
    <section className={styles.page}>
      <a href="/cookbook" className={styles.back}>
        <Icon name="arrow" /> Back to My Cookbook
      </a>
      <header className={styles.title}>
        <div className={styles.avatar}><img src="/images/demo/family-portrait.png" alt="Sample contributor" style={{width:"100%",height:"100%",borderRadius:"50%",objectFit:"cover",objectPosition:"center 30%"}}/></div>
        <div>
          <p className={styles.demo}>CANDIDATE RECIPE · DEMO</p>
          <h1>
            {editing ? <input aria-label="Recipe title" value={sampleTitle} onChange={(event) => setSampleTitle(event.target.value)} /> : sampleTitle} <Icon name="bookmark" />
          </h1>
          <p>
            Dadi&apos;s recipe <i /> Awaiting your review
          </p>
        </div>
        <div className={styles.actions}>
          <button onClick={() => setEditing(!editing)}><Icon name="edit" /> {editing ? "Finish editing" : "Edit demo"}</button>
        </div>
      </header>
      <p className={styles.alert}>
        <b>Not approved yet.</b> This candidate is for your review; demo content
        below shows how source evidence will be presented. Demo edits only stay in this page and are not saved.
      </p>
      <div className={styles.hero}>
        <div className={styles.image}>
          <img src="/images/demo/halwa.png" alt="Sample bowl of carrot halwa" />
          <span>
            <Icon name="play" /> Sample visual
          </span>
        </div>
        <aside>
          <section className={styles.note}>
            <h2>Dadi&apos;s Note</h2>
            <blockquote>
              “Cook patiently and keep tasting. Every family makes it a little
              differently.”
            </blockquote>
            <small>Illustrative contributor note · sample wording</small>
          </section>
          <section className={styles.checkpoints}>
            <h2>Key Checkpoints</h2>
            <div>
              {[
                ["carrots.png", "Carrots appear finely grated"],
                ["milk.png", "Milk is added gradually"],
                ["halwa.png", "Texture becomes glossy"],
              ].map(([image, text]) => (
                <article key={text}>
                  <img
                    src={`/images/demo/${image}`}
                    alt="Sample preparation image"
                  />
                  <p>{text}</p>
                </article>
              ))}
            </div>
          </section>
        </aside>
      </div>
      <nav className={styles.tabs}>
        <button
          className={tab === "recipe" ? styles.active : ""}
          onClick={() => setTab("recipe")}
        >
          <Icon name="chef" /> Recipe candidate
        </button>
        <button
          className={tab === "evidence" ? styles.active : ""}
          onClick={() => setTab("evidence")}
        >
          <Icon name="book" /> Evidence &amp; provenance
        </button>
      </nav>
      {tab === "recipe" ? (
        <div className={styles.columns}>
          <section className={styles.ingredients}>
            <header>
              <h2>
                <Icon name="chef" /> Ingredients
              </h2>
              <small>Sample wording</small>
            </header>
            <ul>
              {sampleIngredients.map(([name, quantity, certainty], index) => (
                <li key={index}>
                  <label>
                    <input
                      type="checkbox"
                      checked={checked.includes(index)}
                      onChange={() =>
                        setChecked((x) =>
                          x.includes(index)
                            ? x.filter((i) => i !== index)
                            : [...x, index],
                        )
                      }
                    />
                    {editing ? <span><input aria-label={`Ingredient ${index + 1}`} value={name} onChange={(event) => setSampleIngredients((all) => all.map((item, i) => i === index ? [event.target.value, item[1], item[2]] : item))}/><input aria-label={`Quantity ${index + 1}`} value={quantity} onChange={(event) => setSampleIngredients((all) => all.map((item, i) => i === index ? [item[0], event.target.value, item[2]] : item))}/></span> : <span>
                      <b>{name}</b>
                      <small>{quantity}</small>
                    </span>}
                  </label>
                  <em className={styles[certainty]}>{certainty}</em>
                </li>
              ))}
            </ul>
          </section>
          <section className={styles.instructions}>
            <h2>
              <Icon name="book" /> Step-by-Step Instructions
            </h2>
            {sampleSteps.map(([title, copy, certainty], index) => (
              <article key={index}>
                <span>{index + 1}</span>
                <img src={`/images/demo/${["carrots.png","carrots.png","milk.png","halwa.png"][index]}`} alt="Illustrative recipe step" />
                <div>
                  {editing ? <><input aria-label={`Step ${index + 1} title`} value={title} onChange={(event) => setSampleSteps((all) => all.map((item, i) => i === index ? [event.target.value, item[1], item[2]] : item))}/><textarea aria-label={`Step ${index + 1} instruction`} value={copy} onChange={(event) => setSampleSteps((all) => all.map((item, i) => i === index ? [item[0], event.target.value, item[2]] : item))}/></> : <><h3>{title}</h3><p>{copy}</p></>}
                  <em className={styles[certainty]}>{certainty}</em>
                </div>
              </article>
            ))}
          </section>
          <aside className={styles.ask}>
            <h2>
              <Icon name="sparkles" /> Ask Tadka
            </h2>
            <p>
              Cooking help will arrive in a future phase. It will stay grounded
              in your family&apos;s approved recipes.
            </p>
            <button disabled>
              Ask a cooking question… <Icon name="arrow" />
            </button>
          </aside>
        </div>
      ) : (
        <section className={styles.evidence}>
          <p className={styles.demo}>EVIDENCE &amp; PROVENANCE</p>
          <h2>Why this candidate says what it says</h2>
          {[
            ["confirmed", "Contributor speech", "“Use thoda sa ghee”"],
            [
              "probable",
              "Visual observation",
              "Carrots appear finely grated before cooking.",
            ],
            [
              "uncertain",
              "AI inference",
              "The final seasoning order needs confirmation.",
            ],
          ].map(([certainty, kind, copy]) => (
            <article key={kind}>
              <em className={styles[certainty]}>{kind}</em>
              <p>{copy}</p>
              <small>
                Timestamp intentionally omitted unless supported by source
                media.
              </small>
            </article>
          ))}
        </section>
      )}
    </section>
  );
}
