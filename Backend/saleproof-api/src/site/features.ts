// Every feature switch the admin screen shows (Feature Toggles) and its starting value.
// A key that is not in this list is refused, so a typo can never switch on something that does not exist.
export const FEATURE_DEFAULTS: Record<string, boolean> = {
  "invoice-export": true,
  udhaar: true,
  barcode: false,
  thermal: true,
  urdu: true,
  rtl: true,
  "lang-switch": true,
  ordering: false,
  whatsapp: true,
  reviews: false,
  "shop-search": true,
  "ad-top": false,
  "ad-list": false,
  "ad-detail": true,
  dark: true,
  downloads: true,
  pwa: false,
};
export const FEATURE_KEYS = Object.keys(FEATURE_DEFAULTS);

// Only the known keys with a true / false value.
export function knownOnly(v: unknown): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  if (v && typeof v === "object" && !Array.isArray(v)) {
    for (const k of FEATURE_KEYS) {
      const x = (v as Record<string, unknown>)[k];
      if (typeof x === "boolean") out[k] = x;
    }
  }
  return out;
}

// Starting values with the saved ones on top.
export const withDefaults = (v: unknown): Record<string, boolean> => ({ ...FEATURE_DEFAULTS, ...knownOnly(v) });