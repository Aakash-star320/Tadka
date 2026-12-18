import Link from "next/link";
import { Icon } from "../../../components/icon";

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
            Preserve your family’s recipes from videos to step-by-step guidance,
            with the help of AI.
          </p>
          <Link className="button primary" href="/preserve">
            <Icon name="video" />
            Preserve a Recipe
          </Link>
        </div>
        <div className="polaroid" aria-hidden="true">
          <img src="/images/demo/family-portrait.png" alt="" />
          <span className="play-circle">
            <Icon name="play" size={22} />
          </span>
        </div>
      </section>
      <div className="home-grid">
        <div className="home-main">
          <section className="ask-card">
            <h2>
              <Icon name="sparkles" size={28} />
              Ask Tadka
            </h2>
            <p>
              Have a cooking question? Keep your family’s wisdom close, from
              recipes to little kitchen secrets.
            </p>
            <Link className="button secondary" href="/assistant">
              Chat with Tadka
            </Link>
          </section>
        </div>
      </div>
    </section>
  );
}
