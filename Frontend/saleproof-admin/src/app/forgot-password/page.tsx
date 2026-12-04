"use client";

import Link from "next/link";
import { useState } from "react";
import { AUTH_MODE, requestReset } from "@/lib/auth";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    setError("");
    setLoading(true);
    const res = await requestReset(email);
    setLoading(false);
    if (res.ok) setDone(true);
    else setError(res.error);
  }

  return (
    <div className="login-wrap">
      <div className="card login-card berry-login">
        <div className="brand center">
          <span className="brand-mark">S</span>
          <span className="brand-text">Sale<span>Proof</span></span>
        </div>

        <h1 className="login-title">Forgot Password?</h1>
        <p className="login-sub">We will send reset instructions to your email</p>

        {done ? (
          <>
            <p role="status" className="notice" style={{ margin: 0, textAlign: "center" }}>
              If an admin account exists for <strong>{email.trim().toLowerCase()}</strong>, reset instructions are on their way.
              Check your inbox and spam folder.
            </p>
            {AUTH_MODE === "demo" ? (
              <p className="muted login-note">Demo mode: no email is sent. Any password of 6 or more characters works here.</p>
            ) : null}
          </>
        ) : (
          <form className="login-form" onSubmit={submit}>
            <div className="float-field">
              <label htmlFor="reset-email">Email Address</label>
              <input
                id="reset-email"
                type="email"
                placeholder="you@getsaleproof.com"
                autoComplete="email"
                value={email}
                onChange={(ev) => setEmail(ev.target.value)}
              />
            </div>
            {error ? <p role="alert" className="form-error" style={{ margin: 0 }}>{error}</p> : null}
            <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
              {loading ? "Sending..." : "Send reset link"}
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