"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AppShell } from "../../components/app-shell";
import { getCurrentUser } from "../../lib/cognito";
import { isGuestMode } from "../../lib/guest-mode";

const activePageForPath = (pathname: string) => {
  if (pathname.startsWith("/cookbook") || pathname.startsWith("/recipes"))
    return "My Cookbook";
  if (pathname.startsWith("/search")) return "Search";
  if (pathname.startsWith("/preserve")) return "Preserve a Recipe";
  if (pathname.startsWith("/family")) return "Collection";
  if (pathname.startsWith("/assistant")) return "Cooking Assistant";
  return "Home";
};

export default function AuthenticatedAppLayout({
  children,
}: {
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [guestMode, setGuestMode] = useState(false);

  useEffect(() => {
    if (isGuestMode()) {
      setGuestMode(true);
      setIsCheckingSession(false);
      return;
    }
    getCurrentUser()
      .catch(() => router.replace("/sign-in"))
      .finally(() => setIsCheckingSession(false));
  }, [router]);

  if (isCheckingSession)
    return <main className="session-check">Checking your session…</main>;
  return <AppShell active={activePageForPath(pathname ?? "/home")} guestMode={guestMode}>{children}</AppShell>;
}
