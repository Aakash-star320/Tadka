"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { confirmSignIn, confirmSignUp, getCurrentUser, resendSignUpCode, signIn as cognitoSignIn, signUp } from "../../lib/cognito";
import styles from "./page.module.css";
import { TadkaMark } from "../../components/tadka-mark";
import { endGuestMode } from "../../lib/guest-mode";

export default function SignInPage() {
  const router = useRouter();
  const [checkingSession, setCheckingSession] = useState(true);
  useEffect(() => {
    endGuestMode();
    let active = true;
    getCurrentUser().then(() => router.replace("/dashboard")).catch(() => {}).finally(() => { if (active) setCheckingSession(false); });
    return () => { active = false; };
  }, [router]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [needsNewPassword, setNeedsNewPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<"sign-in" | "sign-up" | "confirm">("sign-in");
  const [code, setCode] = useState("");
  const [notice, setNotice] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  async function createAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(null); setNotice(""); setLoading(true);
    try {
      const result = await signUp({ username: email.trim(), password, options: { userAttributes: { email: email.trim() } } });
      if (result.nextStep.signUpStep === "CONFIRM_SIGN_UP") { setMode("confirm"); setNotice("Enter the verification code sent to your email."); }
      else if (result.isSignUpComplete) { setMode("sign-in"); setNotice("Account created. Sign in to continue."); }
      else setError(`Account setup requires: ${result.nextStep.signUpStep}`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to create your account"); }
    finally { setLoading(false); }
  }

  async function verifyAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(null); setNotice(""); setLoading(true);
    try {
      const result = await confirmSignUp({ username: email.trim(), confirmationCode: code.trim() });
      if (result.isSignUpComplete) { setMode("sign-in"); setCode(""); setNotice("Email verified. Sign in to continue."); }
      else setError(`Account setup requires: ${result.nextStep.signUpStep}`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to verify your account"); }
    finally { setLoading(false); }
  }

  async function resendCode() {
    setError(null); setNotice(""); setLoading(true);
    try { await resendSignUpCode({ username: email.trim() }); setNotice("A new verification code was sent."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to resend the code"); }
    finally { setLoading(false); }
  }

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

  const title = needsNewPassword ? "Set a new password" : mode === "sign-up" ? "Create your account" : mode === "confirm" ? "Verify your email" : "Welcome back";
  const subtitle = needsNewPassword ? "Choose a password for your kitchen." : mode === "sign-up" ? "Start preserving your family’s recipes." : mode === "confirm" ? "Enter the code sent to your email." : "Sign in to your kitchen.";
  const changeMode = (next: "sign-in" | "sign-up" | "confirm") => { setMode(next); setError(null); setNotice(""); };
  if (checkingSession) return <main className="session-check">Checking your session…</main>;
  return <main className={styles.page}>
    <section className={styles.story} aria-label="A family kitchen">
      <div className={styles.storyCopy}><h2>Every recipe has a story.</h2><p>Keep your family’s flavors alive, one recipe at a time.</p></div>
    </section>
    <section className={styles.panel}>
      <div className={styles.content}>
        <div className={styles.brand}><TadkaMark className={styles.mark} /><span>Tadka</span></div>
        <div className={styles.heading}><h1>{title}</h1><p>{subtitle}</p></div>
        <form className={styles.form} onSubmit={needsNewPassword ? finishFirstSignIn : mode === "sign-up" ? createAccount : mode === "confirm" ? verifyAccount : signIn}>
          {!needsNewPassword && <label>Email address<input type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>}
          {mode === "confirm" && !needsNewPassword ? <label>Verification code<input value={code} onChange={(event) => setCode(event.target.value)} autoComplete="one-time-code" placeholder="Enter your code" required /></label> : <label>{needsNewPassword ? "New password" : "Password"}<span className={styles.password}><input type={showPassword ? "text" : "password"} autoComplete={needsNewPassword || mode === "sign-up" ? "new-password" : "current-password"} placeholder="••••••••••" value={needsNewPassword ? newPassword : password} onChange={(event) => needsNewPassword ? setNewPassword(event.target.value) : setPassword(event.target.value)} required minLength={needsNewPassword || mode === "sign-up" ? 8 : undefined} /><button type="button" className={styles.eye} onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></button></span></label>}
          {notice && <p className={styles.notice} role="status">{notice}</p>}{error && <p className={styles.error} role="alert">{error}</p>}
          <button className={styles.submit} disabled={loading}>{loading ? "Please wait…" : needsNewPassword ? "Set password" : mode === "sign-up" ? "Create account" : mode === "confirm" ? "Verify account" : "Sign in"}<span aria-hidden="true">→</span></button>
        </form>
        <div className={styles.actions}>{!needsNewPassword && (mode === "sign-in" ? <><p>New to Tadka? <button onClick={() => changeMode("sign-up")}>Create an account</button></p><button className={styles.secondary} onClick={() => changeMode("confirm")}>Already have a verification code?</button></> : <><p>{mode === "sign-up" ? "Already have an account? " : ""}<button onClick={() => changeMode("sign-in")}>Back to sign in</button></p>{mode === "confirm" && <button className={styles.secondary} disabled={loading || !email.trim()} onClick={() => void resendCode()}>Resend code</button>}</>)}</div>
        {mode === "sign-in" && !needsNewPassword && <Link className={styles.guestLink} href="/try">Try without login</Link>}
      </div>
    </section>
  </main>;
}
