"use client";

import { useEffect, useState } from "react";
import Icon from "@/components/Icon";
import ConfirmDialog from "@/components/ConfirmDialog";
import { BorderBeamPanel } from "@/components/ui/BorderBeamPanel";
import { BorderTrail } from "@/components/ui/BorderTrail";
import GradientBlobCard from "@/components/ui/GradientBlobCard";
import { MovingBorder } from "@/components/ui/MovingBorder";
import {
  BORDER_DESIGNS,
  DEFAULT_BORDER,
  clearBorderDraft,
  loadBorderConfig,
  saveBorderDraft,
  type BorderConfig,
} from "@/lib/borders";
import { useUnsavedChanges } from "@/lib/useUnsavedChanges";

function Sample({ cfg, height }: { cfg: BorderConfig; height: number }) {
  const body = (
    <div style={{ height, display: "grid", placeItems: "center", fontWeight: 600 }}>Sample card</div>
  );
  if (cfg.design === "moving-border") {
    return (
      <MovingBorder borderWidth={cfg.width} gradientWidth={cfg.size} radius={cfg.radius} duration={cfg.duration} colors={[cfg.color]} style={{ background: "var(--border)" }}>
        {body}
      </MovingBorder>
    );
  }
  if (cfg.design === "border-beam") {
    return (
      <BorderBeamPanel colors={[cfg.color]} thickness={cfg.width} radius={cfg.radius} idleSpeed={360 / cfg.duration}>
        {body}
      </BorderBeamPanel>
    );
  }
  if (cfg.design === "gradient-blob") {
    // "Border width" is the frame the blob shows through; "Light size" scales the blob.
    return (
      <GradientBlobCard color={cfg.color} inset={cfg.width + 3} size={cfg.size * 2} radius={cfg.radius} duration={cfg.duration}>
        {body}
      </GradientBlobCard>
    );
  }
  return (
    <div style={{ position: "relative", borderRadius: cfg.radius, border: "1px solid var(--border)" }}>
      {cfg.design === "border-trail" ? <BorderTrail size={cfg.size} width={cfg.width} duration={cfg.duration} color={cfg.color} /> : null}
      {body}
    </div>
  );
}

const RANGES = [
  { key: "width", label: "Border width", min: 1, max: 6, step: 1 },
  { key: "size", label: "Light size", min: 30, max: 160, step: 5 },
  { key: "radius", label: "Corner radius", min: 0, max: 32, step: 1 },
  { key: "duration", label: "Seconds per round", min: 1, max: 12, step: 0.5 },
] as const;

export default function BorderDesigner() {
  const [cfg, setCfg] = useState<BorderConfig>(DEFAULT_BORDER);
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState("");
  const [ask, setAsk] = useState(false);

  useEffect(() => {
    setCfg(loadBorderConfig());
  }, []);
  useUnsavedChanges(dirty);

  function change(p: Partial<BorderConfig>) {
    setCfg((c) => ({ ...c, ...p }));
    setDirty(true);
    setMsg("");
  }

  function save() {
    if (saveBorderDraft(cfg)) {
      setDirty(false);
      setMsg("Draft saved. Publish it in Publish Center, then export the site data.");
    } else setMsg("Could not save (storage full or blocked).");
  }

  function reset() {
    clearBorderDraft();
    setCfg(DEFAULT_BORDER);
    setDirty(false);
    setMsg("Draft removed.");
  }

  return (
    <div>
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-head"><h3>1. Choose a border</h3></div>
        <div className="cd-gallery">
          {BORDER_DESIGNS.map((d) => {
            const selected = d.id === cfg.design;
            return (
              <div key={d.id} className={"cd-card" + (selected ? " selected" : "")}>
                <Sample cfg={{ ...cfg, design: d.id }} height={110} />
                <strong>{d.name}</strong>
                <p className="muted" style={{ margin: 0, fontSize: 13 }}>{d.desc}</p>
                <button type="button" className={"btn" + (selected ? "" : " btn-primary")} disabled={selected} aria-label={(selected ? "Selected: " : "Select ") + d.name} onClick={() => change({ design: d.id })}>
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
          {cfg.design !== "none" ? (
            <>
              <div className="ctl">
                <label className="cd-check">
                  <input type="color" value={cfg.color} onChange={(e) => change({ color: e.target.value })} />
                  <span>Light color</span>
                </label>
              </div>
              {RANGES.map((r) => (
                <div className="ctl" key={r.key}>
                  <label className="ctl-label">
                    {r.label}: <strong>{cfg[r.key]}</strong>
                    <input type="range" min={r.min} max={r.max} step={r.step} value={cfg[r.key]} onChange={(e) => change({ [r.key]: Number(e.target.value) })} style={{ width: "100%", display: "block", marginTop: 6 }} />
                  </label>
                </div>
              ))}
            </>
          ) : (
            <p className="muted">Select a border above to see its settings.</p>
          )}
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
          <div className="card-head"><h3>Live preview</h3></div>
          <Sample cfg={cfg} height={260} />
        </div>
      </div>
    </div>
  );
}
