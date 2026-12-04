import { cookies } from "next/headers";
import { feature } from "@/lib/settings";
import type { SiteData } from "@/lib/types";

export type Lang = "en" | "ur";
export const LANG_COOKIE = "sp-lang";

// Urdu is used only when the admin allows it (Urdu language + Language switcher toggles) and the visitor chose it.
export async function getLang(site: SiteData): Promise<Lang> {
  if (!feature(site, "urdu", true) || !feature(site, "lang-switch", true)) return "en";
  const c = (await cookies()).get(LANG_COOKIE)?.value;
  return c === "ur" ? "ur" : "en";
}

// Text from the admin Content Manager, with a fallback when the key or the Urdu text is missing.
export function tr(site: SiteData, lang: Lang, key: string, fallback: string): string {
  const e = site.settings?.content?.[key];
  if (!e) return fallback;
  const v = lang === "ur" ? (e.ur.trim() !== "" ? e.ur : e.en) : e.en;
  return v.trim() !== "" ? v : fallback;
}