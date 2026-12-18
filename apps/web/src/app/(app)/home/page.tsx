import Link from "next/link";
import { Icon, Botanical } from "../../../components/icon";
import { demoCollections, demoRecipes } from "../../../components/demo-data";

export default function HomePage() {
  return (
    <section className="home-page">
      <section className="hero-panel">
        <div className="hero-art" aria-hidden="true" />
        <div className="hero-copy">
          <h1>
            Every recipe has a story.
            <br />
            <em>Keep yours alive.</em>
          </h1>
          <p>
            Preserve your family’s recipes from videos to
            <br className="desktop-break" /> step-by-step guidance, with the
            help of AI.
          </p>
          <Link className="button primary" href="/preserve">
            <Icon name="video" />
            Preserve a Recipe
          </Link>
        </div>
        <Link
          href="/preserve"
          className="polaroid"
          aria-label="Preserve your family cooking videos"
        >
          <img
            src="/images/demo/family-portrait.png"
            alt="Illustrative grandmother portrait"
          />
          <span className="play-circle">
            <Icon name="play" />
          </span>
        </Link>
      </section>
      <div className="home-grid">
        <div className="home-main">
          <section>
            <div className="section-heading">
              <h2>Continue Cooking</h2>
              <Link href="/cookbook">
                View All <Icon name="arrow" size={15} />
              </Link>
            </div>
            <div className="recipe-row">
              {demoRecipes.map((recipe) => (
                <Link
                  href="/recipes/sample-gajar-halwa"
                  className="recipe-card"
                  key={recipe.title}
                >
                  <div className="card-image">
                    <img src={recipe.image} alt={recipe.title} />
                    <span className="play-circle">
                      <Icon name="play" size={18} />
                    </span>
                  </div>
                  <div className="card-body">
                    <h3>{recipe.title}</h3>
                    <p>{recipe.contributor}’s Recipe · Sample</p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
          <section className="home-collections">
            <div className="section-heading">
              <h2>Your Collections</h2>
              <Link href="/cookbook">
                View All <Icon name="arrow" size={15} />
              </Link>
            </div>
            <div className="collection-row">
              {demoCollections.map((collection) => (
                <Link
                  href="/cookbook"
                  className="collection-card"
                  key={collection.title}
                >
                  <img src={collection.image} alt={collection.title} />
                  <h3>{collection.title}</h3>
                  <p>{collection.count} sample recipe</p>
                </Link>
              ))}
              <Link className="collection-card new-collection" href="/cookbook">
                <Icon name="plus" size={27} />
                <span>
                  New
                  <br />
                  Collection
                </span>
              </Link>
            </div>
          </section>
        </div>
        <aside className="home-aside">
          <section className="stat-card">
            <Botanical className="card-botanical" />
            <Icon name="book" size={35} />
            <h2>Your Family Cookbook</h2>
            <dl>
              <div>
                <dt>1</dt>
                <dd>Recipes</dd>
              </div>
              <div>
                <dt>1</dt>
                <dd>Collections</dd>
              </div>
              <div>
                <dt>1</dt>
                <dd>Family Contributors</dd>
              </div>
            </dl>
            <small>Sample family archive</small>
          </section>
          <section className="ask-card">
            <h2>
              <Icon name="sparkles" size={28} />
              Ask Tadka
            </h2>
            <p>
              Have a cooking question?
              <br />
              Keep your family’s wisdom close, from recipes to little kitchen
              secrets.
            </p>
            <Link className="button secondary" href="/assistant">
              Chat with Tadka
            </Link>
          </section>
        </aside>
      </div>
    </section>
  );
}
