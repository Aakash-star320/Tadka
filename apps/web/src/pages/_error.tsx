/** Keep the legacy Next.js fallback independent of client context providers. */
export default function ErrorPage() {
  return <main style={{ minHeight: "100vh", display: "grid", placeContent: "center", textAlign: "center", background: "#fff7ee", color: "#51132d", padding: "32px", fontFamily: "Arial, sans-serif" }}>
    <p>Tadka</p>
    <h1 style={{ fontFamily: "Georgia, serif", fontSize: "36px" }}>Let’s get you back to the kitchen.</h1>
    <p>This page is unavailable. Please try again.</p>
    <a href="/home">Return to your cookbook</a>
  </main>;
}
