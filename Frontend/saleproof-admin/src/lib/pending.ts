"use client";

import { useEffect, useState } from "react";
import { loadPending } from "@/lib/releases";

// Real number of unpublished changes (same source Publish Center uses).
// Refreshes on tab focus, on storage changes (other tabs) and every 5 seconds.
export function usePendingCount(): number {
  const [n, setN] = useState(0);

  useEffect(() => {
    function refresh() {
      try {
        setN(loadPending().length);
      } catch {
        setN(0);
      }
    }
    refresh();
    const timer = window.setInterval(refresh, 5000);
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  return n;
}

export function draftsLabel(n: number): string {
  return n === 0 ? "No drafts waiting" : n + (n === 1 ? " draft waiting" : " drafts waiting");
}