"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// Sends an old page address to its new home (used for pages that moved into Settings).
export default function RedirectTo({ to }: { to: string }) {
  const router = useRouter();
  useEffect(() => {
    router.replace(to);
  }, [router, to]);
  return <p className="muted" role="status">Opening Settings...</p>;
}