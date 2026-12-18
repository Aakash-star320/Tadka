"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { startGuestMode } from "../../lib/guest-mode";

export default function GuestEntryPage() {
  const router = useRouter();
  useEffect(() => {
    startGuestMode();
    router.replace("/home");
  }, [router]);
  return <main className="session-check">Opening your preview cookbook…</main>;
}
