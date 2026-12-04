"use client";

import { useEffect, useMemo, useState } from "react";
import Icon from "@/components/Icon";
import ConfirmDialog from "@/components/ConfirmDialog";
import { ChromeArcs } from "@/components/ui/ChromeArcs";
import { ShaderMetal } from "@/components/ui/ShaderMetal";
import HalftoneNebula from "@/components/ui/HalftoneNebula";
import AnimatedGradient from "@/components/ui/AnimatedGradient";
import {
  BACKGROUND_DESIGNS,
  BG_AREAS,
  BG_METALS,
  DEFAULT_BACKGROUND,
  GRADIENT_IDS,
  NEBULA_IDS,
  clearBackgroundDraft,
  loadBackgroundConfig,
  saveBackgroundDraft,
  type BackgroundConfig,
  type ChromeSettings,
  type MetalSettings,
  type NebulaSettings,
  type GradientSettings,
} from "@/lib/backgrounds";
import { useDebounce } from "@/lib/useDebounce";
import { useUnsavedChanges } from "@/lib/useUnsavedChanges";

type Mode = "light" | "dark";

function Stage({ cfg, mode, height, sample }: { cfg: BackgroundConfig; mode: Mode; height: number; sample?: boolean }) {
  const dark = mode === "dark";
  const c = cfg.chrome;
  const m = cfg.metal;
  const light = !dark && (cfg.design === "none" || cfg.design === "shader-metal");
  const n = cfg.nebula;
  const g = cfg.gradient;
  // Memoised so the components are not rebuilt on every render.
  const sky = useMemo(() => ({ pixel: n.pixel, speed: n.speed, planet: n.planet }), [n.pixel, n.speed, n.planet]);
  const grad = useMemo(() => ({ preset: g.preset, speed: g.speed }), [g.preset, g.speed]);
  return (
    <div
      style={{
        position: "relative",
        height,
        borderRadius: 12,
        overflow: "hidden",
        border: "1px solid var(--border)",
        background: dark ? "#0b0b0c" : "#f4f4f5",
      }}
    >
      {cfg.design === "chrome-arcs" ? (
        <ChromeArcs
          style={{ position: "absolute", inset: 0 }}
          speed={c.speed}
          rings={c.rings}
          intensity={c.intensity}
          tint={c.useTint ? [c.warm, c.cool] : undefined}
          interactive={cfg.interactive}
        />
      ) : null}
      {cfg.design === "shader-metal" ? (
        <ShaderMetal
          metal={m.metal}
          ribbons={m.ribbons}
          speed={m.speed}
          iridescence={m.iridescence}
          interactive={cfg.interactive}
          theme={mode}
        />
      ) : null}
      {cfg.design === "halftone-nebula" ? (
        <div style={{ position: "absolute", inset: 0 }}>
          <HalftoneNebula height="100%" preset={n.preset} params={sky} interactive={cfg.interactive} />
        </div>
      ) : null}
      {cfg.design === "animated-gradient" ? <AnimatedGradient config={grad} noise={{ opacity: g.noise }} /> : null}
      {cfg.design === "none" ? (
        <div className="muted" style={{ display: "grid", placeItems: "center", height: "100%", fontSize: 13 }}>
          Plain theme background
        </div>
      ) : null}
      {sample ? (
        <div
          style={{
            position: "relative",
            zIndex: 1,
            height: "100%",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
            pointerEvents: "none",
            color: light ? "#111" : "#fff",
            textAlign: "center",
            padding: 16,
          }}
        >
          <strong style={{ fontSize: 26, color: "inherit" }}>Welcome to your shop</strong>
          <span style={{ fontSize: 14, opacity: 0.85 }}>Fresh stock, fair prices and fast billing.</span>
        </div>
      ) : null}
    </div>
  );
}

function Range(props: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <div className="ctl">
      <label className="ctl-label">
        {props.label}: <strong>{props.value}</strong>
        <input
          type="range"
          min={props.min}
          max={props.max}
          step={props.step}
          value={props.value}
          onChange={(e) => props.onChange(Number(e.target.value))}
          style={{ width: "100%", display: "block", marginTop: 6 }}
        />
      </label>
    </div>
  );
}

export default function BackgroundDesigner() {
  const [cfg, setCfg] = useState<BackgroundConfig>(DEFAULT_BACKGROUND);
  const [mode, setMode] = useState<Mode>("dark");
  const [msg, setMsg] = useState("");
  const [ask, setAsk] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    setCfg(loadBackgroundConfig());
  }, []);

  useUnsavedChanges(dirty);

  // Previews follow the settings a moment after the slider stops, so the shader is not rebuilt on every tick.
  const shown = useDebounce(cfg, 250);

  function change(fn: (c: BackgroundConfig) => BackgroundConfig) {
    setCfg(fn);
    setDirty(true);
    setMsg("");
  }
  const setChrome = (p: Partial<ChromeSettings>) => change((c) => ({ ...c, chrome: { ...c.chrome, ...p } }));
  const setMetal = (p: Partial<MetalSettings>) => change((c) => ({ ...c, metal: { ...c.metal, ...p } }));

  const setNebula = (p: Partial<NebulaSettings>) => change((c) => ({ ...c, nebula: { ...c.nebula, ...p } }));
  const setGradient = (p: Partial<GradientSettings>) => change((c) => ({ ...c, gradient: { ...c.gradient, ...p } }));

  function save() {
    if (saveBackgroundDraft(cfg)) {
      setDirty(false);
      setMsg("Draft saved. Open Publish Center to publish it, then export the site data for the client.");
    } else {
      setMsg("Could not save (storage full or blocked).");
    }
  }

  function reset() {
    clearBackgroundDraft();
    setCfg(DEFAULT_BACKGROUND);
    setDirty(false);
    setMsg("Reset to no background.");
  }

  const active = BACKGROUND_DESIGNS.find((d) => d.id === cfg.design) ?? BACKGROUND_DESIGNS[0];
  const c = cfg.chrome;
  const m = cfg.metal;

  return (
    <div>
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-head">
          <h3>1. Choose a background</h3>
          <span className="muted">Selected: {active.name}</span>
        </div>
        <div className="cd-gallery">
          {BACKGROUND_DESIGNS.map((d) => {
            const selected = d.id === cfg.design;
            return (
              <div key={d.id} className={"cd-card" + (selected ? " selected" : "")}>
                <Stage cfg={{ ...shown, design: d.id }} mode={mode} height={140} />
                <div className="cd-meta">
                  <strong>{d.name}</strong>
                  <span className="cd-tags">
                    {d.tags.map((t) => (
                      <span key={t} className="badge badge-muted">{t}</span>
                    ))}
                  </span>
                </div>
                <p className="muted" style={{ margin: 0, fontSize: 13 }}>{d.desc}</p>
                <button
                  type="button"
                  className={"btn" + (selected ? "" : " btn-primary")}
                  aria-pressed={selected}
                  aria-label={(selected ? "Selected: " : "Select ") + d.name}
                  disabled={selected}
                  onClick={() => change((x) => ({ ...x, design: d.id }))}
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
          <div className="card-head"><h3>2. Settings</h3></div>

          {cfg.design === "none" ? (
            <p className="muted" style={{ margin: "0 0 16px", fontSize: 13 }}>
              No animated background. Pick a design above to see its settings.
            </p>
          ) : null}

          {cfg.design === "chrome-arcs" ? (
            <>
              <Range label="Speed" value={c.speed} min={0} max={3} step={0.1} onChange={(v) => setChrome({ speed: v })} />
              <Range label="Ring density" value={c.rings} min={0.5} max={2} step={0.1} onChange={(v) => setChrome({ rings: v })} />
              <Range label="Streak brightness" value={c.intensity} min={0.3} max={2} step={0.1} onChange={(v) => setChrome({ intensity: v })} />
              <div className="ctl">
                <label className="cd-check">
                  <input type="checkbox" checked={c.useTint} onChange={(e) => setChrome({ useTint: e.target.checked })} />
                  <span>Custom sheen colors (otherwise natural spectrum)</span>
                </label>
                {c.useTint ? (
                  <div style={{ display: "flex", gap: 16, marginTop: 10, alignItems: "center", flexWrap: "wrap" }}>
                    <label className="cd-check">
                      <input type="color" value={c.warm} onChange={(e) => setChrome({ warm: e.target.value })} />
                      <span>Outer</span>
                    </label>
                    <label className="cd-check">
                      <input type="color" value={c.cool} onChange={(e) => setChrome({ cool: e.target.value })} />
                      <span>Inner</span>
                    </label>
                  </div>
                ) : null}
              </div>
            </>
          ) : null}

          {cfg.design === "shader-metal" ? (
            <>
              <div className="ctl">
                <span className="ctl-label">Metal</span>
                <div className="tabs" style={{ flexWrap: "wrap" }}>
                  {BG_METALS.map((x) => (
                    <button key={x.key} type="button" aria-pressed={m.metal === x.key} className={"tab" + (m.metal === x.key ? " active" : "")} onClick={() => setMetal({ metal: x.key })}>
                      {x.label}
                    </button>
                  ))}
                </div>
              </div>
              <Range label="Ribbons" value={m.ribbons} min={1} max={5} step={1} onChange={(v) => setMetal({ ribbons: v })} />
              <Range label="Speed" value={m.speed} min={0} max={1.5} step={0.05} onChange={(v) => setMetal({ speed: v })} />
              <Range label="Rainbow sheen" value={m.iridescence} min={0} max={1} step={0.05} onChange={(v) => setMetal({ iridescence: v })} />
            </>
          ) : null}

          {cfg.design === "halftone-nebula" ? (
            <>
              <div className="ctl">
                <span className="ctl-label">Style</span>
                <div className="tabs" style={{ flexWrap: "wrap" }}>
                  {NEBULA_IDS.map((id) => (
                    <button key={id} type="button" aria-pressed={cfg.nebula.preset === id} className={"tab" + (cfg.nebula.preset === id ? " active" : "")} style={{ textTransform: "capitalize" }} onClick={() => setNebula({ preset: id })}>
                      {id}
                    </button>
                  ))}
                </div>
              </div>
              <Range label="Pixel size" value={cfg.nebula.pixel} min={3} max={12} step={1} onChange={(v) => setNebula({ pixel: v })} />
              <Range label="Speed" value={cfg.nebula.speed} min={0} max={2} step={0.1} onChange={(v) => setNebula({ speed: v })} />
              <div className="ctl">
                <label className="cd-check">
                  <input type="checkbox" checked={cfg.nebula.planet} onChange={(e) => setNebula({ planet: e.target.checked })} />
                  <span>Show planet</span>
                </label>
              </div>
            </>
          ) : null}

          {cfg.design === "animated-gradient" ? (
            <>
              <div className="ctl">
                <span className="ctl-label">Style</span>
                <div className="tabs" style={{ flexWrap: "wrap" }}>
                  {GRADIENT_IDS.map((id) => (
                    <button key={id} type="button" aria-pressed={cfg.gradient.preset === id} className={"tab" + (cfg.gradient.preset === id ? " active" : "")} style={{ textTransform: "capitalize" }} onClick={() => setGradient({ preset: id })}>
                      {id}
                    </button>
                  ))}
                </div>
              </div>
              <Range label="Speed" value={cfg.gradient.speed} min={0} max={60} step={1} onChange={(v) => setGradient({ speed: v })} />
              <Range label="Grain" value={cfg.gradient.noise} min={0} max={1} step={0.05} onChange={(v) => setGradient({ noise: v })} />
            </>
          ) : null}

          {cfg.design !== "none" ? (
            <>
              <div className="ctl">
                <span className="ctl-label">Where it shows</span>
                <div className="tabs" style={{ flexWrap: "wrap" }}>
                  {BG_AREAS.map((a) => (
                    <button key={a.key} type="button" aria-pressed={cfg.area === a.key} className={"tab" + (cfg.area === a.key ? " active" : "")} onClick={() => change((x) => ({ ...x, area: a.key }))}>
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>
              {cfg.design !== "animated-gradient" ? (
                <div className="ctl">
                  <label className="cd-check">
                    <input type="checkbox" checked={cfg.interactive} onChange={(e) => change((x) => ({ ...x, interactive: e.target.checked }))} />
                    <span>Light follows the mouse</span>
                  </label>
                </div>
              ) : null}
            </>
          ) : null}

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
              {(["light", "dark"] as Mode[]).map((x) => (
                <button key={x} type="button" aria-pressed={mode === x} className={"tab" + (mode === x ? " active" : "")} onClick={() => setMode(x)}>
                  {x === "light" ? "Light" : "Dark"}
                </button>
              ))}
            </div>
          </div>
          <Stage cfg={shown} mode={mode} height={340} sample />
          <p className="muted" style={{ margin: "10px 0 0", fontSize: 13 }}>
            Design: <strong>{active.name}</strong>. {cfg.design === "animated-gradient" ? "" : "Move the mouse over the preview to see the light follow it. "}
            Animation pauses when the visitor prefers reduced motion.
          </p>
          {cfg.design !== "none" ? (
            <p className="muted" style={{ margin: "8px 0 0", fontSize: 13 }}>
              This background is drawn with WebGL, so the client site needs the {active.name} component too (copy it from <code>src/components/ui</code>).
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
