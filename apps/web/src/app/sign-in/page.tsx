"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { confirmSignIn, signIn as cognitoSignIn } from "../../lib/cognito";

export default function SignInPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [needsNewPassword, setNeedsNewPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const result = await cognitoSignIn({ username: email, password });
      if (result.isSignedIn) router.replace("/dashboard");
      else if (result.nextStep.signInStep === "CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED") setNeedsNewPassword(true);
      else setError(`Cognito requires: ${result.nextStep.signInStep}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to sign in");
    } finally {
      setLoading(false);
    }
  }

  async function finishFirstSignIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const result = await confirmSignIn({ challengeResponse: newPassword });
      if (result.isSignedIn) router.replace("/dashboard");
      else setError(`Cognito requires: ${result.nextStep.signInStep}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to set the new password");
    } finally {
      setLoading(false);
    }
  }

  if (needsNewPassword) return <main><p className="muted">Tadka</p><h1>Set a new password</h1><form className="card" onSubmit={finishFirstSignIn}><p>Cognito requires a permanent password for this new account.</p><label>New password<input type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required minLength={8} /></label>{error && <p role="alert">{error}</p>}<button disabled={loading}>{loading ? "Saving…" : "Set password and continue"}</button></form></main>;

  return <main><p className="muted">Tadka</p><h1>Sign in</h1><form className="card" onSubmit={signIn}><label>Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label><label>Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>{error && <p role="alert">{error}</p>}<button disabled={loading}>{loading ? "Signing in…" : "Sign in"}</button></form></main>;
}
