import Link from "next/link";

export default function HomePage() {
  return <main>
    <p className="muted">Tadka</p>
    <h1>Every recipe has a story. Keep yours alive.</h1>
    <p>The Phase 1 application shell is ready for managed authentication and the private-media upload flow.</p>
    <Link href="/sign-in">Sign in to Tadka</Link>
  </main>;
}
