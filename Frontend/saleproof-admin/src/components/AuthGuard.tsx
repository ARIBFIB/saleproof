"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { SESSION_KEY, getSession, syncSessionUser } from "@/lib/session";
import { api } from "@/lib/api";
import { AUTH_MODE } from "@/lib/auth";
import { keys } from "@/lib/queries";
import { setRemotePerms } from "@/lib/permissions";

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [ok, setOk] = useState(false);

  useEffect(() => {
    if (!getSession()) {
      router.replace("/login");
      return;
    }
    setOk(true);
  }, [router]);

  // Ask the server who this is. If it says the session is over, api() signs out.
  // The role it returns replaces whatever is saved in the browser, so editing storage by hand changes nothing.
  const me = useQuery({
    queryKey: keys.me,
    queryFn: ({ signal }) => api<{ user: { name?: string; email?: string; role?: string } }>("/auth/me", { signal }),
    enabled: ok && AUTH_MODE === "api",
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: true,
  });
  useEffect(() => {
    if (me.data?.user) syncSessionUser(me.data.user);
  }, [me.data]);

  // Which pages Editors and Viewers may not open. Re-read when the tab is focused again, so an Owner's change
  // reaches everyone without a sign-in. If it cannot be read the pages stay open (this is a menu rule; the data
  // is protected by the backend).
  const rules = useQuery({
    queryKey: keys.permissions,
    queryFn: ({ signal }) => api<{ permissions: unknown }>("/admin/permissions", { signal }),
    enabled: ok && AUTH_MODE === "api",
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  });
  useEffect(() => {
    if (rules.data) setRemotePerms(rules.data.permissions);
    else if (rules.isError) setRemotePerms({});
  }, [rules.data, rules.isError]);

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