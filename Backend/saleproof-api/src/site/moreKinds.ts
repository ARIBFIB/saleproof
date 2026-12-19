import { knownOnly, withDefaults } from "./features.ts";
import type { DocKind } from "./kinds.ts";

// Feature Toggles. The draft holds only the switches that were changed.
export const featuresKind: DocKind = {
  id: "features",
  toApi: withDefaults,
  promote: (live, draft) => ({ ...withDefaults(live), ...knownOnly(draft) }),
  pending(draft) {
    const n = Object.keys(knownOnly(draft)).length;
    if (n === 0) return null;
    return { title: n + (n === 1 ? " feature change" : " feature changes"), meta: "Feature Toggles - switched on / off" };
  },
};

// Ads Manager. The draft is the whole list of ads (so removing an ad is a change too).
const asList = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
export const adsKind: DocKind = {
  id: "ads",
  toApi: asList,
  promote: (_live, draft) => asList(draft),
  pending(draft) {
    if (!Array.isArray(draft)) return null;
    const n = draft.length;
    return { title: n === 0 ? "All ads removed" : n + (n === 1 ? " ad updated" : " ads updated"), meta: "Ads Manager - banners and schedules" };
  },
};