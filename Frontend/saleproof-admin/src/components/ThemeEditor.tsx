"use client";

import { useAutoDismiss } from "@/lib/useAutoDismiss";

import { useEffect, useState } from "react";
import Icon from "@/components/Icon";
import ConfirmDialog from "@/components/ConfirmDialog";
import { useUnsavedChanges } from "@/lib/useUnsavedChanges";

type Mode = "light" | "dark" | "system";
type FontKey = "sans" | "serif" | "mono";
type Config = { primary: string; radius: number; font: FontKey; mode: Mode; logo: string | null };

const KEY = "sp-admin-theme-draft";
const DEFAULTS: Config = { primary: "#673ab7", radius: 12, font: "sans", mode: "system", logo: null };
const SWATCHES = ["#673ab7", "#2196f3", "#00897b", "#e53935", "#fb8c00", "#43a047", "#d81b60", "#3949ab"];
const FONTS: Record<FontKey, { label: string; stack: string }> = {
  sans: { label: "Sans", stack: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
  serif: { label: "Serif", stack: 'Georgia, "Times New Roman", serif' },
  mono: { label: "Mono", stack: 'ui-monospace, "Cascadia Code", Consolas, monospace' },
};
const MODES: { key: Mode; label: string }[] = [
  { key: "light", label: "Light" },
  { key: "dark", label: "Dark" },
  { key: "system", label: "System" },
];

function rgbOf(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function luminance(hex: string): number {
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const [r, g, b] = rgbOf(hex);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

// WCAG contrast ratio between two colors (1 to 21). Normal text needs 4.5 or more.
function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

// Picks black or white text, whichever reads better on this color.
function readableOn(hex: string): string {
  return contrast(hex, "#111111") >= contrast(hex, "#ffffff") ? "#111111" : "#ffffff";
}

export default function ThemeEditor() {
  const [c, setC] = useState<Config>(DEFAULTS);
  const [msg, setMsg] = useState("");
  useAutoDismiss(msg, setMsg);
  const [ask, setAsk] = useState(false);
  const [dirty, setDirty] = useState(false);
  useUnsavedChanges(dirty);
  const ratio = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c.primary) ? contrast(c.primary, readableOn(c.primary)) : 21;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY) ?? localStorage.getItem("sp-admin-theme-live");
      if (raw) setC({ ...DEFAULTS, ...(JSON.parse(raw) as Partial<Config>) });
    } catch {
      /* no saved draft */
    }
  }, []);

  const set = (patch: Partial<Config>) => {
    setC((prev) => ({ ...prev, ...patch }));
    setMsg("");
    setDirty(true);
  };

  function onLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (!f.type.startsWith("image/")) {
      setMsg("Please choose an image file.");
      return;
    }
    if (f.size > 512 * 1024) {
      setMsg("Logo must be under 512 KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => set({ logo: typeof reader.result === "string" ? reader.result : null });
    reader.readAsDataURL(f);
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(c));
      setDirty(false);
      setMsg("Draft saved on this device. Publishing will be connected to the backend later.");
    } catch {
      setMsg("Could not save (storage full or blocked). Try a smaller logo.");
    }
  }

  function reset() {
    setC(DEFAULTS);
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
    setDirty(false);
    setMsg("Reset to defaults.");
  }

  const previewStyle = {
    "--pv": c.primary,
    "--pv-on": readableOn(c.primary),
    "--pv-r": c.radius + "px",
    fontFamily: FONTS[c.font].stack,
  } as React.CSSProperties;

  return (
    <div className="theme-grid">
      <div className="card theme-controls">
        <div className="card-head"><h3>Customize</h3></div>

        <div className="ctl">
          <span className="ctl-label">Primary color</span>
          <div className="swatches">
            {SWATCHES.map((s) => (
              <button
                key={s}
                type="button"
                className={"swatch" + (c.primary === s ? " active" : "")}
                style={{ background: s }}
                onClick={() => set({ primary: s })}
                aria-label={"Use " + s}
                aria-pressed={c.primary === s}
              />
            ))}
            <input
              type="color"
              className="swatch-input"
              value={c.primary}
              onChange={(e) => set({ primary: e.target.value })}
              aria-label="Custom color"
            />
            <code className="muted">{c.primary}</code>
          </div>
          {ratio < 4.5 ? (
            <p className="form-error" role="status" style={{ margin: "8px 0 0" }}>
              Low contrast: text on this color is {ratio.toFixed(1)}:1. Pick a darker or lighter color (4.5:1 is the minimum for easy reading).
            </p>
          ) : (
            <p className="muted" style={{ margin: "8px 0 0", fontSize: 13 }}>
              Text contrast {ratio.toFixed(1)}:1 - good.
            </p>
          )}
        </div>

        <div className="ctl">
          <span className="ctl-label">Corner radius: {c.radius}px</span>
          <input
            type="range"
            min={0}
            max={24}
            value={c.radius}
            onChange={(e) => set({ radius: Number(e.target.value) })}
            className="range"
          />
        </div>

        <div className="ctl">
          <span className="ctl-label">Font</span>
          <div className="tabs">
            {(Object.keys(FONTS) as FontKey[]).map((k) => (
              <button key={k} type="button" aria-pressed={c.font === k} className={"tab" + (c.font === k ? " active" : "")} onClick={() => set({ font: k })}>
                {FONTS[k].label}
              </button>
            ))}
          </div>
        </div>

        <div className="ctl">
          <span className="ctl-label">Client site default mode</span>
          <div className="tabs">
            {MODES.map((m) => (
              <button key={m.key} type="button" aria-pressed={c.mode === m.key} className={"tab" + (c.mode === m.key ? " active" : "")} onClick={() => set({ mode: m.key })}>
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="ctl">
          <span className="ctl-label">Logo (PNG, JPG or SVG, max 512 KB)</span>
          <div className="logo-row">
            {c.logo ? <img src={c.logo} alt="Logo preview" className="logo-thumb" /> : <span className="logo-thumb logo-empty">S</span>}
            <label className="btn">
              <Icon name="upload" size={18} /> Choose file
              <input type="file" accept="image/*" onChange={onLogo} className="sr-only" />
            </label>
            {c.logo ? (
              <button type="button" className="btn" onClick={() => set({ logo: null })}>Remove</button>
            ) : null}
          </div>
        </div>

        <div className="theme-actions">
          <button type="button" className="btn btn-primary" onClick={save}>
            <Icon name="check" size={18} /> Save draft
          </button>
          <button type="button" className="btn" onClick={() => setAsk(true)}>Reset</button>
<ConfirmDialog open={ask} danger title="Reset theme?" message="The saved theme draft will be removed and default values shown." confirmLabel="Reset" onCancel={() => setAsk(false)} onConfirm={() => { setAsk(false); reset(); }} />
        </div>
        {msg ? <p role="status" className="muted" style={{ margin: "12px 0 0", fontSize: 13 }}>{msg}</p> : null}
      </div>

      <div className="card">
        <div className="card-head"><h3>Live preview</h3><span className="muted">Client site</span></div>
        <div className={"preview" + (c.mode === "dark" ? " pv-dark" : "")} style={previewStyle}>
          <div className="pv-bar">
            {c.logo ? <img src={c.logo} alt="" className="pv-logo" /> : <span className="pv-mark">S</span>}
            <strong>Ali Traders</strong>
            <span className="pv-spacer" />
            <span className="pv-link">Products</span>
            <span className="pv-link">Contact</span>
          </div>
          <div className="pv-body">
            <h4>Welcome to your shop</h4>
            <p>Fresh stock, fair prices and fast billing. This is how your theme looks to customers.</p>
            <div className="pv-actions">
              <span className="pv-btn">Shop now</span>
              <span className="pv-btn pv-btn-outline">Learn more</span>
            </div>
            <div className="pv-card">
              <div>
                <strong>Basmati Rice 5kg</strong>
                <span className="pv-muted">In stock</span>
              </div>
              <span className="pv-price">Rs 1,450</span>
            </div>
          </div>
        </div>
        {c.mode === "system" ? (
          <p className="muted" style={{ margin: "10px 0 0", fontSize: 13 }}>
            System mode follows each visitor&apos;s device setting. Preview shows light.
          </p>
        ) : null}
      </div>
    </div>
  );
}