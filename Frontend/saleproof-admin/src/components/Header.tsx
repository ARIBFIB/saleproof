"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import Icon from "@/components/Icon";
import ThemeToggle from "@/components/ThemeToggle";
import { NAV } from "@/lib/nav";
import { canOpen, useRole } from "@/lib/permissions";
import { draftsLabel, usePendingCount } from "@/lib/pending";
import { clearSession, getSession } from "@/lib/session";

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good Morning";
  if (h < 18) return "Good Afternoon";
  return "Good Evening";
}

function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="switch-row">
      <span>{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        className={"switch" + (on ? " on" : "")}
        onClick={() => onChange(!on)}
      >
        <span className="knob" />
      </button>
    </div>
  );
}

function Header({ onToggle }: { onToggle: () => void }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [dnd, setDnd] = useState(false);
  const [notify, setNotify] = useState(true);
  const [who, setWho] = useState({ name: "Admin", role: "Project Admin", initial: "A" });
  const ref = useRef<HTMLDivElement>(null);
  const pending = usePendingCount();
  const role = useRole();

  // ---- module search ----
  const [q, setQ] = useState("");
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    return NAV.filter((n) => canOpen(role, n.href) && (n.label.toLowerCase().includes(t) || n.desc.toLowerCase().includes(t))).slice(0, 6);
  }, [q, role]);

  const showList = focused && q.trim().length > 0;

  function go(href: string) {
    setQ("");
    setFocused(false);
    setActive(0);
    inputRef.current?.blur();
    router.push(href);
  }

  function onSearchKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, Math.max(results.length - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const hit = results[active];
      if (hit) go(hit.href);
    } else if (e.key === "Escape") {
      setQ("");
      setFocused(false);
      inputRef.current?.blur();
    }
  }

  // "/" or Ctrl+K / Cmd+K focuses the search box.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const el = e.target as HTMLElement | null;
      const typing = !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
      const combo = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k";
      if (combo || (e.key === "/" && !typing)) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const s = getSession();
    if (s) setWho({ name: s.name, role: s.role, initial: s.name.charAt(0).toUpperCase() || "A" });
  }, []);

  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  function signOut() {
    clearSession();
    setOpen(false);
    router.replace("/login");
  }

  return (
    <header className="header">
      <button type="button" className="icon-btn icon-btn-accent" onClick={onToggle} aria-label="Toggle sidebar">
        <Icon name="menu" />
      </button>

      <div className="search-wrap">
        <label className="search">
          <Icon name="search" size={20} />
          <input
            ref={inputRef}
            type="search"
            aria-label="Search modules"
            aria-expanded={showList}
            aria-controls="search-results"
            autoComplete="off"
            placeholder="Search modules...  ( / )"
            value={q}
            onChange={(ev) => {
              setQ(ev.target.value);
              setActive(0);
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => window.setTimeout(() => setFocused(false), 150)}
            onKeyDown={onSearchKey}
          />
        </label>
        {showList ? (
          <ul id="search-results" className="search-results" role="listbox">
            {results.length === 0 ? (
              <li className="search-empty muted">No module matches &quot;{q.trim()}&quot;</li>
            ) : (
              results.map((r, i) => (
                <li key={r.href} role="option" aria-selected={i === active}>
                  <button
                    type="button"
                    className={"search-item" + (i === active ? " active" : "")}
                    onMouseEnter={() => setActive(i)}
                    onMouseDown={(ev) => {
                      ev.preventDefault();
                      go(r.href);
                    }}
                  >
                    <Icon name={r.icon} size={18} />
                    <span>
                      <strong>{r.label}</strong>
                      <small className="muted">{r.desc}</small>
                    </span>
                  </button>
                </li>
              ))
            )}
          </ul>
        ) : null}
      </div>

      <div className="spacer" />

      <ThemeToggle />

      <Link
        href="/publish-center"
        className="icon-btn icon-btn-warn"
        aria-label={pending > 0 ? "Notifications: " + draftsLabel(pending) : "Notifications: nothing pending"}
        title={draftsLabel(pending)}
      >
        <Icon name="bell" />
        {pending > 0 ? <span className="bell-count" aria-hidden="true">{pending > 9 ? "9+" : pending}</span> : null}
      </Link>

      <div className="profile" ref={ref}>
        <button type="button" className="profile-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Profile menu">
          <span className="avatar">{who.initial}</span>
          <Icon name="settings" size={22} />
        </button>
        {open ? (
          <div className="menu menu-wide">
            <div className="menu-greet">
              <strong>{greeting()}, {who.name}</strong>
              <span className="muted">{who.role}</span>
            </div>

            <div className="menu-card">
              <strong>{draftsLabel(pending)}</strong>
              <p>Review your changes and publish them to the client site.</p>
              <Link href="/publish-center" className="btn btn-warn" onClick={() => setOpen(false)}>
                Open Publish Center
              </Link>
            </div>

            <div className="menu-switches">
              <Switch label="Start DND Mode" on={dnd} onChange={setDnd} />
              <Switch label="Allow Notifications" on={notify} onChange={setNotify} />
            </div>

            {canOpen(role, "/admin-users") ? (
              <Link href="/admin-users" className="menu-item" onClick={() => setOpen(false)}>
                <Icon name="settings" size={18} /> Account settings
              </Link>
            ) : null}
            <button type="button" className="menu-item" onClick={signOut}>
              <Icon name="logout" size={18} /> Sign out
            </button>
          </div>
        ) : null}
      </div>
    </header>
  );
}

export default memo(Header);