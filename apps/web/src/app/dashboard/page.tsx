"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getCurrentUser, signOut as cognitoSignOut } from "../../lib/cognito";
export default function DashboardPage() {
  const router = useRouter(); const [email, setEmail] = useState<string>();
  useEffect(() => { getCurrentUser().then((user) => setEmail(user.signInDetails?.loginId)).catch(() => router.replace("/sign-in")); }, [router]);
  async function signOut() { await cognitoSignOut(); router.replace("/sign-in"); }
  return <main><p className="muted">Authenticated application area</p><h1>Family cookbook</h1><div className="card"><p>{email ? `Signed in as ${email}` : "Checking session…"}</p><p>The upload and recipe-review flow will appear here in Phase 2.</p><button onClick={signOut}>Sign out</button></div></main>;
}
