"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import Icon from "@/components/Icon";
import ConfirmDialog from "@/components/ConfirmDialog";
import Skeleton from "@/components/Skeleton";
import DesignButton from "@/components/DesignButton";
import { buttonCss } from "@/lib/buttonCss";
import {
  BUTTON_DESIGNS,
  COMPONENT_TYPES,
  DEFAULT_BUTTON,
  DESIGN_IDS,
  FONTS,
  SHAPES,
  SIZES,
  VARIANTS,
  WEIGHTS,
  buttonVars,
  clearButtonDraft,
  loadButtonConfig,
  saveButtonDraft,
  themePrimary,
  type ButtonConfig,
} from "@/lib/buttons";
import { useUnsavedChanges } from "@/lib/useUnsavedChanges";


// Only the designer that is open is downloaded; the other one stays out of the page's first load.
const designerLoading = () => <Skeleton height={320} radius={12} />;
const BackgroundDesigner = dynamic(() => import("@/components/BackgroundDesigner"), { ssr: false, loading: designerLoading });
const BorderDesigner = dynamic(() => import("@/components/BorderDesigner"), { ssr: false, loading: designerLoading });

type Mode = "light" | "dark";

// Urdu "Shop now" (written with escapes so this file stays ASCII-safe).
const URDU_CTA = "\u0627\u0628\u06be\u06cc \u062e\u0631\u06cc\u062f\u0627\u0631\u06cc \u06a9\u0631\u06cc\u06ba";

function ButtonDesigner() {
  const [cfg, setCfg] = useState<ButtonConfig>(DEFAULT_BUTTON);
  const [accent, setAccent] = useState("#673ab7");
  const [mode, setMode] = useState<Mode>("light");
  const [msg, setMsg] = useState("");
  const [ask, setAsk] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    setCfg(loadButtonConfig());
    setAccent(themePrimary());
  }, []);

  useUnsavedChanges(dirty);

  const css = useMemo(() => buttonCss(DESIGN_IDS), []);
  const vars = useMemo(() => buttonVars(cfg, accent) as React.CSSProperties, [cfg, accent]);

  const set = (patch: Partial<ButtonConfig>) => {
    setCfg((prev) => ({ ...prev, ...patch }));
    setDirty(true);
    setMsg("");
  };

  function save() {
    if (saveButtonDraft(cfg)) {
      setDirty(false);
      setMsg("Draft saved. Open Publish Center to publish it, then export the site data for the client.");
    } else {
      setMsg("Could not save (storage full or blocked).");
    }
  }

  function reset() {
    clearButtonDraft();
    setCfg(DEFAULT_BUTTON);
    setDirty(false);
    setMsg("Reset to the default design.");
  }

  const active = BUTTON_DESIGNS.find((d) => d.id === cfg.design) ?? BUTTON_DESIGNS[0];

  return (
    <div>
      <style>{css}</style>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-head">
          <h3>1. Choose a button design</h3>
          <span className="muted">Selected: {active.name}</span>
        </div>
        <div className="cd-gallery" style={vars} data-spb-mode={mode}>
          {BUTTON_DESIGNS.map((d) => {
            const selected = d.id === cfg.design;
            return (
              <div key={d.id} className={"cd-card" + (selected ? " selected" : "")}>
                <div className="cd-stage" data-spb-mode={mode}>
                  <DesignButton accent={accent} design={d.id} variant="primary" tabIndex={-1}>Primary</DesignButton>
                  <DesignButton accent={accent} design={d.id} variant="secondary" tabIndex={-1}>Secondary</DesignButton>
                  <DesignButton accent={accent} design={d.id} variant="accent" tabIndex={-1}>Accent</DesignButton>
                </div>
                <div className="cd-meta">
                  <strong>{d.name}</strong>
                  <span className="cd-tags">{d.tags.map((t) => <span key={t} className="badge badge-muted">{t}</span>)}</span>
                </div>
                <p className="muted" style={{ margin: 0, fontSize: 13 }}>{d.desc}</p>
                <button
                  type="button"
                  className={"btn" + (selected ? "" : " btn-primary")}
                  aria-pressed={selected}
                  aria-label={(selected ? "Selected: " : "Select ") + d.name}
                  disabled={selected}
                  onClick={() => set({ design: d.id })}
                >
                  <Icon name="check" size={18} /> {selected ? "Selected" : "Select"}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="theme-grid">
        <div className="card theme-controls">
          <div className="card-head"><h3>2. Style</h3></div>

          <div className="ctl">
            <span className="ctl-label">Main button style</span>
            <div className="tabs" style={{ flexWrap: "wrap" }}>
              {VARIANTS.map((v) => (
                <button key={v.key} type="button" aria-pressed={cfg.variant === v.key} className={"tab" + (cfg.variant === v.key ? " active" : "")} onClick={() => set({ variant: v.key })}>
                  {v.label}
                </button>
              ))}
            </div>
          </div>

          <div className="ctl">
            <span className="ctl-label">Size</span>
            <div className="tabs">
              {SIZES.map((s) => (
                <button key={s.key} type="button" aria-pressed={cfg.size === s.key} className={"tab" + (cfg.size === s.key ? " active" : "")} onClick={() => set({ size: s.key })}>
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="ctl">
            <span className="ctl-label">Corners</span>
            <div className="tabs" style={{ flexWrap: "wrap" }}>
              {SHAPES.map((s) => (
                <button key={s.key} type="button" aria-pressed={cfg.shape === s.key} className={"tab" + (cfg.shape === s.key ? " active" : "")} onClick={() => set({ shape: s.key })}>
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="ctl">
            <span className="ctl-label">Font</span>
            <div className="tabs" style={{ flexWrap: "wrap" }}>
              {FONTS.map((f) => (
                <button key={f.key} type="button" aria-pressed={cfg.font === f.key} className={"tab" + (cfg.font === f.key ? " active" : "")} onClick={() => set({ font: f.key })}>
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="ctl">
            <span className="ctl-label">Text weight</span>
            <div className="tabs" style={{ flexWrap: "wrap" }}>
              {WEIGHTS.map((w) => (
                <button key={w.key} type="button" aria-pressed={cfg.weight === w.key} className={"tab" + (cfg.weight === w.key ? " active" : "")} onClick={() => set({ weight: w.key })}>
                  {w.label}
                </button>
              ))}
            </div>
          </div>

          <div className="ctl">
            <label className="cd-check">
              <input type="checkbox" checked={cfg.uppercase} onChange={(e) => set({ uppercase: e.target.checked })} />
              <span>UPPERCASE text (English only)</span>
            </label>
          </div>

          <p className="muted" style={{ margin: "0 0 16px", fontSize: 13 }}>
            Button color follows the primary color from Theme Manager (<code>{accent}</code>).
          </p>

          <div className="theme-actions">
            <button type="button" className="btn btn-primary" onClick={save}>
              <Icon name="check" size={18} /> Save draft
            </button>
            <button type="button" className="btn" onClick={() => setAsk(true)}>Reset</button>
<ConfirmDialog open={ask} danger title="Reset design?" message="The saved draft for this design will be removed." confirmLabel="Reset" onCancel={() => setAsk(false)} onConfirm={() => { setAsk(false); reset(); }} />
          </div>
          {msg ? <p role="status" className="muted" style={{ margin: "12px 0 0", fontSize: 13 }}>{msg}</p> : null}
        </div>

        <div className="card">
          <div className="card-head">
            <h3>Live preview</h3>
            <div className="tabs">
              {(["light", "dark"] as Mode[]).map((m) => (
                <button key={m} type="button" aria-pressed={mode === m} className={"tab" + (mode === m ? " active" : "")} onClick={() => setMode(m)}>
                  {m === "light" ? "Light" : "Dark"}
                </button>
              ))}
            </div>
          </div>
          <div className="cd-stage cd-stage-big" style={vars} data-spb-mode={mode}>
            <div className="cd-row">
              {VARIANTS.map((v) => (
                <DesignButton accent={accent} key={v.key} design={cfg.design} variant={v.key}>{v.label}</DesignButton>
              ))}
            </div>
            <div className="cd-row">
              <DesignButton accent={accent} design={cfg.design} variant={cfg.variant}>Shop now</DesignButton>
              <DesignButton accent={accent} design={cfg.design} variant={cfg.variant} dir="rtl" lang="ur">{URDU_CTA}</DesignButton>
              <DesignButton accent={accent} design={cfg.design} variant={cfg.variant} disabled>Disabled</DesignButton>
            </div>
          </div>
          <p className="muted" style={{ margin: "10px 0 0", fontSize: 13 }}>
            Design: <strong>{active.name}</strong>. Hover the buttons to see their effect. In the client site, dark mode follows the Theme Manager mode.
          </p>
          {cfg.design === "glow" || cfg.design === "flame" || cfg.design === "water" || cfg.design === "coupon" || cfg.design === "shimmer" || cfg.design === "gulp" || cfg.design === "create" ? (
            <p className="muted" style={{ margin: "8px 0 0", fontSize: 13 }}>
              {cfg.design === "glow" ? "Glow is drawn" : cfg.design === "flame" ? "Flame follows the mouse" : cfg.design === "water" ? "Water rings are made" : cfg.design === "coupon" ? "The coupon peel works" : cfg.design === "shimmer" ? "The shimmer follows the mouse" : cfg.design === "gulp" ? "The gulp animation runs" : "The menu opens and closes"} by a small script, so the client site needs that script too (added in the client step).
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

// Component type tabs (Buttons, Backgrounds, ...). Added in change1.
export default function ComponentDesigner() {
  const [type, setType] = useState("button");
  return (
    <div>
      <div className="cd-types" role="group" aria-label="Component type">
        {COMPONENT_TYPES.map((t) => (
          <button
            key={t.key}
            type="button"
            className={"cd-chip" + (t.key === type ? " active" : "")}
            disabled={!t.ready}
            aria-pressed={t.key === type}
            onClick={() => setType(t.key)}
          >
            {t.label}
            {t.ready ? null : <small>Soon</small>}
          </button>
        ))}
      </div>
      {type === "background" ? <BackgroundDesigner /> : type === "border" ? <BorderDesigner /> : <ButtonDesigner />}
    </div>
  );
}
