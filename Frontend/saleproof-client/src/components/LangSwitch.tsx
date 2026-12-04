"use client";

import { useRouter } from "next/navigation";
import type { Lang } from "@/lib/i18n";

// Label of the other language: Urdu written with escapes (keeps this file ASCII).
const UR_LABEL = "\u0627\u0631\u062f\u0648";

export default function LangSwitch({ current }: { current: Lang }) {
  const router = useRouter();

  function flip() {
    const next: Lang = current === "ur" ? "en" : "ur";
    document.cookie = "sp-lang=" + next + "; path=/; max-age=31536000; samesite=lax";
    router.refresh();
  }

  return (
    <button type="button" className="btn lang-btn" onClick={flip} aria-label="Change language">
      {current === "ur" ? "English" : UR_LABEL}
    </button>
  );
}