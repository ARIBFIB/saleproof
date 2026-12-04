import type { SiteData } from "@/lib/types";

// Feature toggle from the admin. When the toggle is missing from the data, the fallback is used.
export function feature(site: SiteData, key: string, fallback = true): boolean {
  const f = site.settings?.features;
  if (!f || typeof f[key] !== "boolean") return fallback;
  return f[key];
}

const FONTS: Record<string, string> = {
  sans: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  mono: 'ui-monospace, "Cascadia Code", Consolas, monospace',
};

type Rgb = [number, number, number];

function parseHex(hex: string): Rgb | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex(c: Rgb): string {
  return "#" + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
}

function mix(a: Rgb, b: Rgb, t: number): string {
  return toHex([a[0] * (1 - t) + b[0] * t, a[1] * (1 - t) + b[1] * t, a[2] * (1 - t) + b[2] * t]);
}

export type ThemeAttrs = { vars: Record<string, string>; dataTheme?: "light" | "dark" };

// CSS variables and light/dark choice for the whole client site.
export function themeAttrs(site: SiteData): ThemeAttrs {
  const theme = site.settings?.theme;
  const vars: Record<string, string> = {};

  if (theme) {
    const rgb = typeof theme.primary === "string" ? parseHex(theme.primary) : null;
    if (rgb) {
      const lum = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
      vars["--brand"] = toHex(rgb);
      vars["--brand-dark"] = mix(rgb, [0, 0, 0], 0.2);
      vars["--on-brand"] = lum > 160 ? "#111111" : "#ffffff";
      vars["--bl-l"] = mix(rgb, [255, 255, 255], 0.88);
      vars["--bl-d"] = mix(rgb, [17, 25, 54], 0.78);
    }
    if (typeof theme.radius === "number" && Number.isFinite(theme.radius)) {
      vars["--radius"] = Math.max(0, Math.min(24, theme.radius)) + "px";
    }
    if (typeof theme.font === "string" && FONTS[theme.font]) vars["--font"] = FONTS[theme.font];
  }

  const darkOn = feature(site, "dark", true);
  const mode = theme?.mode ?? "system";
  let dataTheme: "light" | "dark" | undefined;
  if (!darkOn) dataTheme = "light";
  else if (mode === "light" || mode === "dark") dataTheme = mode;

  return { vars, dataTheme };
}