// Animated backgrounds for the client site (change1).
// The admin picks ONE background + its settings here. Only the choice goes to site-data.json.
// Replace the localStorage parts with api() calls (src/lib/api.ts) when the backend is ready.

export type BackgroundDesignId = "none" | "chrome-arcs" | "shader-metal" | "halftone-nebula" | "animated-gradient";
export type NebulaPresetId = "crimson" | "ultraviolet" | "abyssal" | "solar" | "phosphor";
export type GradientPresetId = "Prism" | "Lava" | "Plasma" | "Pulse" | "Vortex" | "Mist";
export type BackgroundArea = "hero" | "page";
export type MetalId = "chrome" | "gold" | "copper" | "graphite";

export type ChromeSettings = {
  speed: number;
  rings: number;
  intensity: number;
  useTint: boolean;
  warm: string;
  cool: string;
};

export type MetalSettings = {
  metal: MetalId;
  ribbons: number;
  speed: number;
  iridescence: number;
};

export type NebulaSettings = { preset: NebulaPresetId; pixel: number; speed: number; planet: boolean };
export type GradientSettings = { preset: GradientPresetId; speed: number; noise: number };

export const NEBULA_IDS: NebulaPresetId[] = ["crimson", "ultraviolet", "abyssal", "solar", "phosphor"];
export const GRADIENT_IDS: GradientPresetId[] = ["Prism", "Lava", "Plasma", "Pulse", "Vortex", "Mist"];

export type BackgroundConfig = {
  design: BackgroundDesignId;
  area: BackgroundArea;
  interactive: boolean;
  chrome: ChromeSettings;
  metal: MetalSettings;
  nebula: NebulaSettings;
  gradient: GradientSettings;
};

export type BackgroundInfo = { id: BackgroundDesignId; name: string; desc: string; tags: string[] };

export const BACKGROUND_DESIGNS: BackgroundInfo[] = [
  { id: "none", name: "None", desc: "No animation. The plain theme background is used. Fastest option.", tags: ["Plain", "Fast"] },
  { id: "chrome-arcs", name: "Chrome Arcs", desc: "Glossy black rings flowing outward, each catching a streak of iridescent light. Always dark.", tags: ["WebGL", "Dark"] },
  { id: "shader-metal", name: "Liquid Metal", desc: "Brushed metal ribbons twisting through studio lights. Follows light and dark mode.", tags: ["WebGL", "Metal"] },
  { id: "halftone-nebula", name: "Halftone Nebula", desc: "Pixel-art night sky printed in dots, with stars and a planet. Always dark.", tags: ["WebGL", "Dark"] },
  { id: "animated-gradient", name: "Animated Gradient", desc: "Flowing three-color gradient with six ready-made looks.", tags: ["WebGL", "Color"] },
];

export const BG_METALS: { key: MetalId; label: string }[] = [
  { key: "chrome", label: "Chrome" },
  { key: "gold", label: "Gold" },
  { key: "copper", label: "Copper" },
  { key: "graphite", label: "Graphite" },
];

export const BG_AREAS: { key: BackgroundArea; label: string }[] = [
  { key: "hero", label: "Hero section only" },
  { key: "page", label: "Whole page" },
];

export const DEFAULT_BACKGROUND: BackgroundConfig = {
  design: "none",
  area: "hero",
  interactive: true,
  chrome: { speed: 1, rings: 1, intensity: 1, useTint: false, warm: "#ff9a3c", cool: "#4aa3ff" },
  metal: { metal: "chrome", ribbons: 3, speed: 0.3, iridescence: 0.2 },
  nebula: { preset: "crimson", pixel: 6, speed: 1, planet: true },
  gradient: { preset: "Lava", speed: 30, noise: 0 },
};

export const BACKGROUND_DRAFT_KEY = "sp-admin-background-draft";
export const BACKGROUND_LIVE_KEY = "sp-admin-background-live";

const DESIGN_IDS: BackgroundDesignId[] = BACKGROUND_DESIGNS.map((d) => d.id);
const METAL_IDS: MetalId[] = BG_METALS.map((m) => m.key);
const AREA_IDS: BackgroundArea[] = BG_AREAS.map((a) => a.key);

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function pick<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(v as T) ? (v as T) : fallback;
}

function num(v: unknown, fallback: number, min: number, max: number): number {
  if (typeof v !== "number" || !Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, v));
}

function hex(v: unknown, fallback: string): string {
  return typeof v === "string" && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v) ? v : fallback;
}

// Accepts anything read from storage and returns a safe, complete config.
export function normalizeBackground(v: unknown): BackgroundConfig {
  const o = isObj(v) ? v : {};
  const c = isObj(o.chrome) ? o.chrome : {};
  const m = isObj(o.metal) ? o.metal : {};
  const n = isObj(o.nebula) ? o.nebula : {};
  const g = isObj(o.gradient) ? o.gradient : {};
  const D = DEFAULT_BACKGROUND;
  return {
    design: pick(o.design, DESIGN_IDS, D.design),
    area: pick(o.area, AREA_IDS, D.area),
    interactive: typeof o.interactive === "boolean" ? o.interactive : D.interactive,
    chrome: {
      speed: num(c.speed, D.chrome.speed, 0, 3),
      rings: num(c.rings, D.chrome.rings, 0.5, 2),
      intensity: num(c.intensity, D.chrome.intensity, 0.3, 2),
      useTint: c.useTint === true,
      warm: hex(c.warm, D.chrome.warm),
      cool: hex(c.cool, D.chrome.cool),
    },
    metal: {
      metal: pick(m.metal, METAL_IDS, D.metal.metal),
      ribbons: Math.round(num(m.ribbons, D.metal.ribbons, 1, 5)),
      speed: num(m.speed, D.metal.speed, 0, 1.5),
      iridescence: num(m.iridescence, D.metal.iridescence, 0, 1),
    },
    nebula: {
      preset: pick(n.preset, NEBULA_IDS, D.nebula.preset),
      pixel: Math.round(num(n.pixel, D.nebula.pixel, 3, 12)),
      speed: num(n.speed, D.nebula.speed, 0, 2),
      planet: typeof n.planet === "boolean" ? n.planet : D.nebula.planet,
    },
    gradient: {
      preset: pick(g.preset, GRADIENT_IDS, D.gradient.preset),
      speed: num(g.speed, D.gradient.speed, 0, 60),
      noise: num(g.noise, D.gradient.noise, 0, 1),
    },
  };
}

function readBackground(key: string): BackgroundConfig | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return isObj(parsed) ? normalizeBackground(parsed) : null;
  } catch {
    return null;
  }
}

export function hasBackgroundDraft(): boolean {
  return readBackground(BACKGROUND_DRAFT_KEY) !== null;
}

// Draft first, then what is live, then the default.
export function loadBackgroundConfig(): BackgroundConfig {
  return readBackground(BACKGROUND_DRAFT_KEY) ?? readBackground(BACKGROUND_LIVE_KEY) ?? DEFAULT_BACKGROUND;
}

export function saveBackgroundDraft(cfg: BackgroundConfig): boolean {
  try {
    localStorage.setItem(BACKGROUND_DRAFT_KEY, JSON.stringify(cfg));
    return true;
  } catch {
    return false;
  }
}

export function clearBackgroundDraft(): void {
  try {
    localStorage.removeItem(BACKGROUND_DRAFT_KEY);
  } catch {
    /* ignore */
  }
}

// Called when you publish: the saved draft becomes the live background.
export function publishBackground(): void {
  const draft = readBackground(BACKGROUND_DRAFT_KEY);
  if (!draft) return;
  try {
    localStorage.setItem(BACKGROUND_LIVE_KEY, JSON.stringify(draft));
  } catch {
    /* ignore */
  }
}

// Component the client site needs for each design.
const COMPONENT_NAMES: Record<BackgroundDesignId, string | null> = {
  none: null,
  "chrome-arcs": "ChromeArcs",
  "shader-metal": "ShaderMetal",
  "halftone-nebula": "HalftoneNebula",
  "animated-gradient": "AnimatedGradient",
};

// What goes into site-data.json (settings.components.background).
export function exportBackground() {
  const cfg = readBackground(BACKGROUND_LIVE_KEY) ?? DEFAULT_BACKGROUND;
  const c = cfg.chrome;
  const options: Record<BackgroundDesignId, object | null> = {
    none: null,
    "chrome-arcs": { speed: c.speed, rings: c.rings, intensity: c.intensity, tint: c.useTint ? [c.warm, c.cool] : null },
    "shader-metal": { ...cfg.metal },
    "halftone-nebula": { ...cfg.nebula },
    "animated-gradient": { ...cfg.gradient },
  };
  return {
    design: cfg.design,
    area: cfg.area,
    interactive: cfg.interactive,
    options: options[cfg.design],
    // The client site must contain this component (copy it from src/components/ui in the admin).
    component: COMPONENT_NAMES[cfg.design],
    needsScript: cfg.design !== "none",
  };
}
