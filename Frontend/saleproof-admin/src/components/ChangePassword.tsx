"use client";

import { useState } from "react";
import { AUTH_MODE, changePassword } from "@/lib/auth";
import { PASSWORD_MIN, checkNewPassword, strength } from "@/lib/password";
import { useAutoDismiss } from "@/lib/useAutoDismiss";

const LEVEL = ["Too short", "OK", "Good", "Strong"];

export default function ChangePassword() {
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  useAutoDismiss(msg, setMsg);

  async function submit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    setError("");
    if (!current) return setError("Enter your current password.");
    const problem = checkNewPassword(password, confirm, current);
    if (problem) return setError(problem);
    setBusy(true);
    const res = await changePassword(current, password);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setCurrent("");
    setPassword("");
    setConfirm("");
    setMsg("Password changed. Other devices were signed out.");
  }

  if (AUTH_MODE !== "api") {
    return <div className="card"><p className="muted" style={{ margin: 0 }}>Changing your password needs the backend. Set NEXT_PUBLIC_AUTH_MODE=api.</p></div>;
  }

  return (
    <div className="card" style={{ maxWidth: 480 }}>
      <form onSubmit={submit} noValidate style={{ display: "grid", gap: 14 }}>
        <div className="field">
          <label htmlFor="cp-current">Current password</label>
          <input id="cp-current" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="cp-new">New password</label>
          <input id="cp-new" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby="cp-hint" />
          <span id="cp-hint" className="muted" style={{ fontSize: 12.5 }}>
            At least {PASSWORD_MIN} characters.{password ? " Strength: " + LEVEL[strength(password)] + "." : ""}
          </span>
        </div>
        <div className="field">
          <label htmlFor="cp-confirm">Repeat new password</label>
          <input id="cp-confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </div>
        {error ? <p role="alert" className="form-error" style={{ margin: 0 }}>{error}</p> : null}
        {msg ? <p role="status" className="notice" style={{ margin: 0 }}>{msg}</p> : null}
        <div><button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Saving..." : "Change password"}</button></div>
      </form>
    </div>
  );
}
