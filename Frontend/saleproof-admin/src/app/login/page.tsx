"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Icon from "@/components/Icon";
import { AUTH_MODE, login } from "@/lib/auth";
import { getSession } from "@/lib/session";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [keep, setKeep] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (getSession()) {
      router.replace("/");
      return;
    }
    if (new URLSearchParams(window.location.search).get("expired") === "1") {
      setNotice("Your session ended. Please sign in again.");
    }
  }, [router]);

  async function submit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);
    const res = await login(email, password, keep);
    setLoading(false);
    if (res.ok) router.replace("/");
    else setError(res.error);
  }

  return (
    <div className="login-wrap">
      <div className="card login-card berry-login">
        <div className="brand center">
          <span className="brand-mark">S</span>
          <span className="brand-text">Sale<span>Proof</span></span>
        </div>

        <h1 className="login-title">Hi, Welcome Back</h1>
        <p className="login-sub">Enter your credentials to continue</p>

        {notice ? <p role="status" className="muted notice" style={{ margin: 0, textAlign: "center" }}>{notice}</p> : null}

        <form className="login-form" onSubmit={submit}>
          <div className="float-field">
            <label htmlFor="email">Email Address / Username</label>
            <input
              id="email"
              type="email"
              placeholder="you@getsaleproof.com"
              autoComplete="username"
              value={email}
              onChange={(ev) => setEmail(ev.target.value)}
            />
          </div>

          <div className="float-field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type={show ? "text" : "password"}
              placeholder="Password"
              autoComplete="current-password"
              value={password}
              onChange={(ev) => setPassword(ev.target.value)}
            />
            <button type="button" className="eye" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"}>
              <Icon name={show ? "eye" : "eyeOff"} size={22} />
            </button>
          </div>

          <div className="login-row">
            <label className="check">
              <input type="checkbox" checked={keep} onChange={(ev) => setKeep(ev.target.checked)} />
              Keep me logged in
            </label>
            <Link href="/forgot-password" className="link">Forgot Password?</Link>
          </div>

          {error ? <p role="alert" className="form-error" style={{ margin: 0 }}>{error}</p> : null}

          <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>

        {AUTH_MODE === "demo" ? (
          <p className="muted login-note">
            Demo mode: sign in with an email from Admin Users (for example admin@getsaleproof.com) and any password of 6 or more
            characters. Roles (Owner, Editor, Viewer) are applied. This is for testing only and is not real security.
          </p>
        ) : null}
      </div>
    </div>
  );
}