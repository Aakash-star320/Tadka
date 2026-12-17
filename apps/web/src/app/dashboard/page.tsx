"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { getCurrentUser } from "../../lib/cognito";
export default function DashboardPage() {
  const router = useRouter();
  useEffect(() => {
    getCurrentUser()
      .then(() => router.replace("/home"))
      .catch(() => router.replace("/sign-in"));
  }, [router]);
  return <main className="session-check">Opening your family cookbook…</main>;
}
