"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AUTH_MODE, resetPassword } from "@/lib/auth";
import { PASSWORD_MIN, checkNewPassword } from "@/lib/password";

export default function ResetPasswordPage() {
  const [token, setToken] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  // The link from the email looks like /reset-password?token=...
  useEffect(() => {
    setToken(new URLSearchParams(window.location.search).get("token") ?? "");
  }, []);

  async function submit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    setError("");
    const problem = checkNewPassword(password, confirm);
    if (problem) return setError(problem);
    setLoading(true);
    const res = await resetPassword(token ?? "", password);
    setLoading(false);
    if (res.ok) setDone(true);
    else setError(res.error);
  }

  const missing = token !== null && token.length < 20;

  return (
    <div className="login-wrap">
      <div className="card login-card berry-login">
        <div className="brand center">
          <span className="brand-mark">S</span>
          <span className="brand-text">Sale<span>Proof</span></span>
        </div>
        <h1 className="login-title">Set a new password</h1>

        {done ? (
          <p role="status" className="notice" style={{ margin: 0, textAlign: "center" }}>
            Your password was changed. You can sign in with it now.
          </p>
        ) : missing ? (
          <p role="alert" className="form-error" style={{ margin: 0, textAlign: "center" }}>
            This reset link is incomplete. Open the link from your email again, or ask for a new one.
          </p>
        ) : (
          <form className="login-form" onSubmit={submit} noValidate>
            <div className="float-field">
              <label htmlFor="new-password">New password</label>
              <input id="new-password" type="password" autoComplete="new-password" minLength={PASSWORD_MIN} value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            <div className="float-field">
              <label htmlFor="confirm-password">Repeat new password</label>
              <input id="confirm-password" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </div>
            <p className="muted login-note" style={{ margin: 0 }}>At least {PASSWORD_MIN} characters.</p>
            {AUTH_MODE === "demo" ? <p className="muted login-note">Demo mode: this needs the backend.</p> : null}
            {error ? <p role="alert" className="form-error" style={{ margin: 0 }}>{error}</p> : null}
            <button type="submit" className="btn btn-primary btn-block" disabled={loading || token === null}>
              {loading ? "Saving..." : "Change password"}
            </button>
          </form>
        )}

        <p className="login-back">
          <Link href="/login" className="link">Back to Sign In</Link>
        </p>
      </div>
    </div>
  );
}
