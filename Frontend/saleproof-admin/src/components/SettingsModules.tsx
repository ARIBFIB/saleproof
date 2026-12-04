"use client";

import Link from "next/link";
import { useState } from "react";
import { MODULES, blockersFor, setModule, useModules, type OptionalModule } from "@/lib/modules";
import { useRole } from "@/lib/permissions";

const ALWAYS = [
  "Overview",
  "Content Manager",
  "Media Library",
  "Theme Manager",
  "Data Manager",
  "Subdomain Manager",
  "Publish Center",
  "Feature Toggles",
  "Integrations",
  "Admin Users",
  "Settings",
];

export default function SettingsModules() {
  const modules = useModules();
  const role = useRole();
  const canChange = role === "Owner";
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [blocked, setBlocked] = useState<{ id: string; reasons: string[] } | null>(null);
  const [msg, setMsg] = useState("");

  function turnOn(m: OptionalModule) {
    setModule(m.id, true);
    setBlocked(null);
    setConfirmId(null);
    setMsg(m.label + " is on. You can find it in the sidebar.");
  }

  function askOff(m: OptionalModule) {
    const reasons = blockersFor(m.id);
    setMsg("");
    if (reasons.length > 0) {
      setBlocked({ id: m.id, reasons });
      setConfirmId(null);
      return;
    }
    setBlocked(null);
    setConfirmId(m.id);
  }

  function turnOff(m: OptionalModule) {
    setModule(m.id, false);
    setConfirmId(null);
    setMsg(m.label + " is off. Your data is kept and the live client site does not change.");
  }

  return (
    <>
      <div className="card">
        <div className="card-head">
          <div>
            <h3>Optional tools</h3>
            <span className="muted">Turn on only what you use. Tools that are off disappear from the sidebar. Your data is always kept.</span>
          </div>
        </div>

        {!modules.ready ? (
          <p className="muted">Loading...</p>
        ) : (
          <ul className="feat-list">
            {MODULES.map((m) => {
              const on = modules.isOn(m.id);
              return (
                <li key={m.id} className="feat-row">
                  <div className="feat-text">
                    <strong>{m.label}</strong>
                    <span className="muted">{m.desc}</span>
                    <ul className="module-adds muted">
                      {m.adds.map((a) => (
                        <li key={a}>{a}</li>
                      ))}
                    </ul>
                    {blocked && blocked.id === m.id ? (
                      <span role="alert" className="form-error">
                        Cannot turn off yet: {blocked.reasons.join(" ")} <Link href="/publish-center">Open Publish Center</Link>
                      </span>
                    ) : null}
                    {confirmId === m.id ? (
                      <span className="muted">Turn off {m.label}? Your data is kept and the live client site does not change.</span>
                    ) : null}
                  </div>
                  <span className={"badge " + (on ? "badge-live" : "badge-muted")}>{on ? "On" : "Off"}</span>
                  {confirmId === m.id ? (
                    <>
                      <button type="button" className="btn btn-danger" onClick={() => turnOff(m)}>Turn off</button>
                      <button type="button" className="btn" autoFocus onClick={() => setConfirmId(null)}>Cancel</button>
                    </>
                  ) : (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={on}
                      aria-label={m.label}
                      className={"switch" + (on ? " on" : "")}
                      disabled={!canChange}
                      onClick={() => (on ? askOff(m) : turnOn(m))}
                    >
                      <span className="knob" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {!canChange ? <p className="muted notice settings-note">Only Owners can turn tools on or off.</p> : null}
        {msg ? <p role="status" className="muted notice settings-note">{msg}</p> : null}
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-head">
          <div>
            <h3>Always available</h3>
            <span className="muted">These are part of every account and cannot be turned off.</span>
          </div>
        </div>
        <p className="muted" style={{ margin: 0 }}>{ALWAYS.join(", ")}</p>
      </div>
    </>
  );
}