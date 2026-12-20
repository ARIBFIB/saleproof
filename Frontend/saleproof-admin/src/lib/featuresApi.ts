// Small pure helpers for Feature Toggles in api mode. No imports, so they can be unit tested with `node --test`.

// GET /features, and what PUT / DELETE /features/draft send back.
export type FeaturesRes = {
  draft: Record<string, boolean>;
  live: Record<string, boolean>;
  hasDraft: boolean;
  liveUpdatedAt: string | null;
};

export const FEATURES_PATH = "/features";
export const FEATURES_DRAFT_PATH = "/features/draft";

// What the switches show: the live values with the saved draft on top.
export function valuesFrom(res: FeaturesRes): Record<string, boolean> {
  return { ...res.live, ...res.draft };
}

// The keys whose switch is not the same as live.
export function changedKeys(keys: string[], values: Record<string, boolean>, live: Record<string, boolean>): string[] {
  return keys.filter((k) => !!values[k] !== !!live[k]);
}

// What PUT /features/draft receives: only the switches that differ from live.
// An empty object is fine: the server then clears the draft.
export function draftBody(keys: string[], values: Record<string, boolean>, live: Record<string, boolean>): { features: Record<string, boolean> } {
  const features: Record<string, boolean> = {};
  for (const k of changedKeys(keys, values, live)) features[k] = !!values[k];
  return { features };
}