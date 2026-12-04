"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SESSION_KEY, getSession } from "@/lib/session";
import { api } from "@/lib/api";
import { AUTH_MODE } from "@/lib/auth";

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [ok, setOk] = useState(false);

  useEffect(() => {
    if (!getSession()) {
      router.replace("/login");
      return;
    }
    setOk(true);
    // Ask the server too. If it says the session is over, api() signs out.
    if (AUTH_MODE === "api") api("/auth/me").catch(() => {});
  }, [router]);

  useEffect(() => {
    // Signed out in another tab: leave this one too.
    function onStorage(e: StorageEvent) {
      if (e.key === SESSION_KEY && !getSession()) router.replace("/login");
    }
    // Session time ran out while this page stayed open.
    function checkExpiry() {
      if (!getSession()) router.replace("/login?expired=1");
    }
    const timer = window.setInterval(checkExpiry, 30000);
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", checkExpiry);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", checkExpiry);
    };
  }, [router]);

  if (!ok) return <div className="guard-load muted">Checking session...</div>;
  return <>{children}</>;
}