// Button designs for the client site (change26).
// The admin picks ONE design + style here. Only the choice (and its small CSS) goes to site-data.json.
// Replace the localStorage parts with api() calls (src/lib/api.ts) when the backend is ready.

import { loadDraftTheme, loadLiveTheme } from "@/lib/live";
import { buttonCss } from "@/lib/buttonCss";

export type ButtonDesignId = "classic" | "texture" | "geist" | "shiny" | "figma" | "arrow" | "glow" | "flame" | "metal" | "liquid" | "join" | "water" | "paint" | "cyber" | "iso" | "gradient" | "coupon" | "shimmer" | "rainbow" | "trace" | "chrome" | "gulp" | "glare" | "create";
export type ButtonVariant = "primary" | "secondary" | "accent" | "danger" | "minimal";
export type ButtonSize = "sm" | "md" | "lg";
export type ButtonShape = "native" | "square" | "rounded" | "pill";
export type ButtonFont = "inherit" | "sans" | "serif" | "mono";
export type ButtonWeight = 400 | 500 | 600 | 700;

export type ButtonConfig = {
  design: ButtonDesignId;
  variant: ButtonVariant;
  size: ButtonSize;
  shape: ButtonShape;
  font: ButtonFont;
  weight: ButtonWeight;
  uppercase: boolean;
};

export type DesignInfo = { id: ButtonDesignId; name: string; desc: string; tags: string[] };

export const BUTTON_DESIGNS: DesignInfo[] = [
  { id: "classic", name: "Classic", desc: "Clean flat buttons that use your theme color. Safe choice for any shop.", tags: ["Flat", "Fast"] },
  { id: "texture", name: "Texture", desc: "Soft layered gradient with a raised, tactile feel.", tags: ["Gradient", "3D"] },
  { id: "geist", name: "Geist", desc: "Minimal black and white buttons with a crisp focus ring.", tags: ["Minimal", "Mono"] },
  { id: "shiny", name: "Shiny", desc: "Animated glowing edge that sweeps around the button on hover.", tags: ["Animated", "Premium"] },
  { id: "figma", name: "Gradient Outline", desc: "Outlined button with a colorful gradient border.", tags: ["Outline", "Colorful"] },
  { id: "arrow", name: "Arrow Fill", desc: "Pill with an arrow circle that grows to fill the whole button on hover.", tags: ["Animated", "Pill"] },
  { id: "glow", name: "Glow", desc: "Black pill with soft blue and magenta light sweeping around the edge.", tags: ["Animated", "Dark"] },
  { id: "flame", name: "Flame", desc: "Grey pill with a fire glow that follows your mouse and flares near the edges.", tags: ["Animated", "Mouse"] },
  { id: "metal", name: "Liquid Metal", desc: "Black pill with a silver metallic ring that keeps turning, faster on hover.", tags: ["Animated", "Metal"] },
  { id: "liquid", name: "Liquid Glass", desc: "See-through glass pill with blur and soft light edges. Best on colorful backgrounds.", tags: ["Glass", "Soft"] },
  { id: "join", name: "Join 3D", desc: "3D press button. Letters roll, arrow slides and splash lines burst on hover.", tags: ["Animated", "3D"] },
  { id: "water", name: "Water Ripple", desc: "Water-pool pill. Rings spread from where you press and it squashes like a water balloon.", tags: ["Animated", "Click"] },
  { id: "paint", name: "Wet Paint", desc: "Fresh paint look: drips hang from the bottom edge, stretch and fall.", tags: ["Animated", "Fun"] },
  { id: "cyber", name: "Cyber", desc: "Mono slab with a glowing scanline frame and a dotted halo on hover.", tags: ["Glow", "Mono"] },
  { id: "iso", name: "Iso", desc: "Flat slab standing on its own depth. It sinks into it when pressed.", tags: ["Flat", "3D"] },
  { id: "gradient", name: "Gradient Glow", desc: "Dark button. A colored glow sweeps up from the corner on hover and the border light turns.", tags: ["Animated", "Gradient"] },
  { id: "coupon", name: "Coupon Reveal", desc: "Sticker you peel back to show a code. Press again to copy it.", tags: ["Click", "Promo"] },
  { id: "shimmer", name: "Shimmer", desc: "3D key that sinks on hover. Glowing sparks follow your mouse across the top.", tags: ["Animated", "3D"] },
  { id: "rainbow", name: "Rainbow Border", desc: "Dark button with a slowly moving rainbow border and a soft glow behind it.", tags: ["Animated", "Colorful"] },
  { id: "trace", name: "Border Trace", desc: "Dark pill with a bright light that runs around the border. Faster and glowing on hover.", tags: ["Animated", "Dark"] },
  { id: "chrome", name: "Chrome", desc: "Dark pill with liquid silver metal flowing inside. It speeds up and brightens on hover.", tags: ["Animated", "Metal"] },
  { id: "gulp", name: "Gulp", desc: "The bin eats the label letter by letter, the pill folds into a disc, a ring draws while it works, then it opens again.", tags: ["Animated", "Click"] },
  { id: "glare", name: "Glass Glare", desc: "Dark glass pill. A blue, pink and amber light front sweeps across it, rests, then sweeps again.", tags: ["Animated", "Glass"] },
  { id: "create", name: "Create Menu", desc: "Technical CREATE NEW button with corner marks. Press it and it opens into a small menu of 6 choices.", tags: ["Click", "Menu"] },
];

export const DESIGN_IDS: ButtonDesignId[] = BUTTON_DESIGNS.map((d) => d.id);

export const VARIANTS: { key: ButtonVariant; label: string }[] = [
  { key: "primary", label: "Primary" },
  { key: "secondary", label: "Secondary" },
  { key: "accent", label: "Accent" },
  { key: "danger", label: "Danger" },
  { key: "minimal", label: "Minimal" },
];

export const SIZES: { key: ButtonSize; label: string }[] = [
  { key: "sm", label: "Small" },
  { key: "md", label: "Medium" },
  { key: "lg", label: "Large" },
];

export const SHAPES: { key: ButtonShape; label: string }[] = [
  { key: "native", label: "Design default" },
  { key: "square", label: "Square" },
  { key: "rounded", label: "Rounded" },
  { key: "pill", label: "Pill" },
];

export const FONTS: { key: ButtonFont; label: string; stack: string }[] = [
  { key: "inherit", label: "Same as theme", stack: "inherit" },
  { key: "sans", label: "Sans", stack: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
  { key: "serif", label: "Serif", stack: 'Georgia, "Times New Roman", serif' },
  { key: "mono", label: "Mono", stack: 'ui-monospace, "Cascadia Code", Consolas, monospace' },
];

export const WEIGHTS: { key: ButtonWeight; label: string }[] = [
  { key: 400, label: "Regular" },
  { key: 500, label: "Medium" },
  { key: 600, label: "Semibold" },
  { key: 700, label: "Bold" },
];

// Other parts of the site that will get designs later (one at a time).
export const COMPONENT_TYPES: { key: string; label: string; ready: boolean }[] = [
  { key: "button", label: "Buttons", ready: true },
  { key: "background", label: "Backgrounds", ready: true },
  { key: "border", label: "Borders", ready: true },
  { key: "header", label: "Header / Navbar", ready: false },
  { key: "footer", label: "Footer", ready: false },
  { key: "login", label: "Login", ready: false },
  { key: "signup", label: "Signup", ready: false },
  { key: "hero", label: "Hero", ready: false },
  { key: "product-card", label: "Product card", ready: false },
];

export const DEFAULT_BUTTON: ButtonConfig = {
  design: "classic",
  variant: "primary",
  size: "md",
  shape: "native",
  font: "inherit",
  weight: 500,
  uppercase: false,
};

export const COMPONENTS_DRAFT_KEY = "sp-admin-components-draft";
export const COMPONENTS_LIVE_KEY = "sp-admin-components-live";
const DEFAULT_ACCENT = "#673ab7";

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function pick<T extends string | number>(v: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(v as T) ? (v as T) : fallback;
}

// Accepts anything read from storage and returns a safe, complete config.
export function normalizeButton(v: unknown): ButtonConfig {
  const o = isObj(v) ? v : {};
  return {
    design: pick(o.design, DESIGN_IDS, DEFAULT_BUTTON.design),
    variant: pick(o.variant, VARIANTS.map((x) => x.key), DEFAULT_BUTTON.variant),
    size: pick(o.size, SIZES.map((x) => x.key), DEFAULT_BUTTON.size),
    shape: pick(o.shape, SHAPES.map((x) => x.key), DEFAULT_BUTTON.shape),
    font: pick(o.font, FONTS.map((x) => x.key), DEFAULT_BUTTON.font),
    weight: pick(o.weight, WEIGHTS.map((x) => x.key), DEFAULT_BUTTON.weight),
    uppercase: o.uppercase === true,
  };
}

function readButton(key: string): ButtonConfig | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!isObj(parsed) || !isObj(parsed.button)) return null;
    return normalizeButton(parsed.button);
  } catch {
    return null;
  }
}

export function hasComponentDraft(): boolean {
  return readButton(COMPONENTS_DRAFT_KEY) !== null;
}

// Draft first, then what is live, then the default.
export function loadButtonConfig(): ButtonConfig {
  return readButton(COMPONENTS_DRAFT_KEY) ?? readButton(COMPONENTS_LIVE_KEY) ?? DEFAULT_BUTTON;
}

export function saveButtonDraft(cfg: ButtonConfig): boolean {
  try {
    localStorage.setItem(COMPONENTS_DRAFT_KEY, JSON.stringify({ button: cfg }));
    return true;
  } catch {
    return false;
  }
}

export function clearButtonDraft(): void {
  try {
    localStorage.removeItem(COMPONENTS_DRAFT_KEY);
  } catch {
    /* ignore */
  }
}

// Called when you publish: the saved draft becomes the live design.
export function publishComponents(): void {
  const draft = readButton(COMPONENTS_DRAFT_KEY);
  if (!draft) return;
  try {
    localStorage.setItem(COMPONENTS_LIVE_KEY, JSON.stringify({ button: draft }));
  } catch {
    /* ignore */
  }
}

function isHex(v: unknown): v is string {
  return typeof v === "string" && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v);
}

// The accent color comes from Theme Manager (draft first, then live).
export function themePrimary(): string {
  const d = loadDraftTheme()?.primary;
  if (isHex(d)) return d;
  const l = loadLiveTheme()?.primary;
  return isHex(l) ? l : DEFAULT_ACCENT;
}

function lum(hex: string): number {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = parseInt(full, 16);
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}

// Black or white text, whichever reads better on this color.
export function readableOn(hex: string): string {
  if (!isHex(hex)) return "#ffffff";
  const l = lum(hex);
  const dark = lum("#111111");
  const vsDark = (Math.max(l, dark) + 0.05) / (Math.min(l, dark) + 0.05);
  const vsWhite = 1.05 / (l + 0.05);
  return vsDark >= vsWhite ? "#111111" : "#ffffff";
}

const SIZE_VARS: Record<ButtonSize, { fs: string; py: string; px: string }> = {
  sm: { fs: "12px", py: "6px", px: "12px" },
  md: { fs: "14px", py: "10px", px: "18px" },
  lg: { fs: "16px", py: "14px", px: "26px" },
};
const RADIUS: Record<Exclude<ButtonShape, "native">, string> = { square: "4px", rounded: "10px", pill: "999px" };

// CSS variables for the wrapper (admin preview) or the client site root.
export function buttonVars(cfg: ButtonConfig, accent: string): Record<string, string> {
  const s = SIZE_VARS[cfg.size];
  const stack = FONTS.find((f) => f.key === cfg.font)?.stack ?? "inherit";
  const vars: Record<string, string> = {
    "--spb-accent": accent,
    "--spb-on-accent": readableOn(accent),
    "--spb-fs": s.fs,
    "--spb-py": s.py,
    "--spb-px": s.px,
    "--spb-font": stack,
    "--spb-weight": String(cfg.weight),
    "--spb-tt": cfg.uppercase ? "uppercase" : "none",
    "--spb-ls": cfg.uppercase ? "0.04em" : "0",
  };
  if (cfg.shape !== "native") vars["--spb-r"] = RADIUS[cfg.shape];
  return vars;
}

// What goes into site-data.json (settings.components).
export function exportComponents() {
  const cfg = readButton(COMPONENTS_LIVE_KEY) ?? DEFAULT_BUTTON;
  const livePrimary = loadLiveTheme()?.primary;
  return {
    button: {
      ...cfg,
      vars: buttonVars(cfg, isHex(livePrimary) ? livePrimary : DEFAULT_ACCENT),
      css: buttonCss([cfg.design]),
      // "glow" is drawn by a small script (GlowCore.tsx), so the client needs that component too.
      needsScript: cfg.design === "glow" || cfg.design === "flame" || cfg.design === "water" || cfg.design === "coupon" || cfg.design === "shimmer" || cfg.design === "gulp" || cfg.design === "create",
    },
  };
}
