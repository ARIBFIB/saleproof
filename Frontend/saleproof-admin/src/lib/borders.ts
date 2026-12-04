// Animated borders for the client site (change3). Draft -> publish -> site-data.json.

export type BorderDesignId = "none" | "moving-border" | "border-trail" | "border-beam" | "gradient-blob";
export type BorderConfig = {
  design: BorderDesignId;
  color: string;
  width: number;
  size: number;
  radius: number;
  duration: number;
};

export const BORDER_DESIGNS: { id: BorderDesignId; name: string; desc: string }[] = [
  { id: "none", name: "None", desc: "Plain border, no animation." },
  { id: "moving-border", name: "Moving Border", desc: "A soft light circles the edge of a card." },
  { id: "border-trail", name: "Border Trail", desc: "A short solid trail runs along the border." },
  { id: "border-beam", name: "Border Beam", desc: "Two glowing comets orbit the card and speed up on hover." },
  { id: "gradient-blob", name: "Gradient Blob", desc: "A bold gradient blob moves behind a frosted card." },
];

export const DEFAULT_BORDER: BorderConfig = { design: "none", color: "#673ab7", width: 2, size: 80, radius: 14, duration: 4 };

export const BORDER_DRAFT_KEY = "sp-admin-border-draft";
export const BORDER_LIVE_KEY = "sp-admin-border-live";

function num(v: unknown, fallback: number, min: number, max: number): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}

function read(key: string): BorderConfig | null {
  try {
    const o = JSON.parse(localStorage.getItem(key) ?? "null") as Partial<BorderConfig> | null;
    if (!o || typeof o !== "object") return null;
    const D = DEFAULT_BORDER;
    return {
      design: BORDER_DESIGNS.some((d) => d.id === o.design) ? (o.design as BorderDesignId) : D.design,
      color: typeof o.color === "string" && /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : D.color,
      width: num(o.width, D.width, 1, 6),
      size: num(o.size, D.size, 30, 160),
      radius: num(o.radius, D.radius, 0, 32),
      duration: num(o.duration, D.duration, 1, 12),
    };
  } catch {
    return null;
  }
}

export function hasBorderDraft(): boolean {
  return read(BORDER_DRAFT_KEY) !== null;
}

export function loadBorderConfig(): BorderConfig {
  return read(BORDER_DRAFT_KEY) ?? read(BORDER_LIVE_KEY) ?? DEFAULT_BORDER;
}

export function saveBorderDraft(cfg: BorderConfig): boolean {
  try {
    localStorage.setItem(BORDER_DRAFT_KEY, JSON.stringify(cfg));
    return true;
  } catch {
    return false;
  }
}

export function clearBorderDraft(): void {
  try {
    localStorage.removeItem(BORDER_DRAFT_KEY);
  } catch {
    /* ignore */
  }
}

export function publishBorder(): void {
  const draft = read(BORDER_DRAFT_KEY);
  if (!draft) return;
  try {
    localStorage.setItem(BORDER_LIVE_KEY, JSON.stringify(draft));
  } catch {
    /* ignore */
  }
}

// settings.components.border in site-data.json
export function exportBorder() {
  const cfg = read(BORDER_LIVE_KEY) ?? DEFAULT_BORDER;
  const names: Record<BorderDesignId, string | null> = {
    none: null,
    "moving-border": "MovingBorder",
    "border-trail": "BorderTrail",
    "border-beam": "BorderBeamPanel",
    "gradient-blob": "GradientBlobCard",
  };
  return { ...cfg, component: names[cfg.design] };
}
