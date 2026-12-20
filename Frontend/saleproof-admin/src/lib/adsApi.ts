// Small pure helpers for Ads Manager in api mode. No imports, so they can be unit tested with `node --test`.

// GET /ads, and what PUT / DELETE /ads/draft send back. draft is null when there is no saved draft.
export type AdsRes<A> = { draft: A[] | null; live: A[]; hasDraft: boolean; liveUpdatedAt: string | null };

export const ADS_PATH = "/ads";
export const ADS_DRAFT_PATH = "/ads/draft";
// Shops for the "Selected shops" list (the server allows at most 100 per page).
export const ADS_SHOPS_PATH = "/shops?page=1&limit=100&sort=name";

// The same limits the server checks, so a too long text is caught in the form and not by an error after Save.
export const AD_LIMITS = { title: 120, text: 300, link: 2000, image: 700_000 } as const;

// JPEG qualities tried in turn when a resized picture is still too big for the server.
export const IMAGE_QUALITIES = [0.82, 0.65, 0.5, 0.35] as const;

// The list the screen works on: the saved draft when there is one, else what is live.
export function workingList<A>(res: AdsRes<A>): A[] {
  return res.draft ?? res.live;
}

// "" when the texts fit the server limits, else a sentence for the form.
export function checkAdLimits(f: { title: string; text: string; link: string; image: string }): string {
  if (f.title.trim().length > AD_LIMITS.title) return "The title is too long (at most " + AD_LIMITS.title + " characters).";
  if (f.text.trim().length > AD_LIMITS.text) return "The short line is too long (at most " + AD_LIMITS.text + " characters).";
  if (f.link.trim().length > AD_LIMITS.link) return "The link is too long.";
  if (f.image.trim().length > AD_LIMITS.image) return "The picture is too big. Choose a smaller one.";
  return "";
}

// Which shops an ad shows on. A shop that is not in the list (removed, or beyond the first 100) is counted, not named.
export function whereLabel(target: string[], shops: { id: string; name: string }[]): string {
  if (target.length === 0) return "All shops";
  const names = target.map((id) => shops.find((s) => s.id === id)?.name).filter((n): n is string => !!n);
  if (names.length === 0) return target.length + (target.length === 1 ? " selected shop" : " selected shops");
  return names.length <= 2 ? names.join(", ") : names.slice(0, 2).join(", ") + " +" + (names.length - 2);
}