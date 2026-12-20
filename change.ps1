# change47.ps1 - Integrations on the real backend (Admin, api mode)
#
# Problem: Settings > Integrations still keeps values in the browser (secrets only until the tab closes),
#          but the API already has GET /integrations, PUT /integrations/:id and DELETE /integrations/:id (Owner only, secrets encrypted).
# Fix: in NEXT_PUBLIC_AUTH_MODE=api the screen reads and saves on the server. A saved secret is never sent back:
#      it shows as "Saved", and typing a new value replaces it. Demo mode keeps the old screen.
#
# Admin (Frontend\saleproof-admin):
#   NEW  src\lib\integrationsApi.ts               small pure helpers (what is filled, what changed, request body)
#   NEW  tests\integrationsApi.test.mjs
#   NEW  src\components\IntegrationsApi.tsx
#   EDIT src\components\SettingsHub.tsx           picks the right component by mode
#
# Server note: set SECRETS_KEY in Backend\saleproof-api\.env first, or keys and tokens cannot be saved (the screen tells you).
# No new npm packages. No backup files are created. Safe to run twice. If a file does not look as expected, NOTHING is changed.
# Run:  powershell -ExecutionPolicy Bypass -File .\change47.ps1

$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Find-Dir([string]$rel) {
    $found = $null
    foreach ($start in @($PSScriptRoot, (Get-Location).Path)) {
        $d = $start
        while ($d -and -not $found) {
            $try = Join-Path $d $rel
            if (Test-Path -LiteralPath (Join-Path $try 'package.json')) { $found = $try }
            $d = Split-Path -Parent $d
        }
    }
    return $found
}
$adm = Find-Dir 'Frontend\saleproof-admin'
if (-not $adm) { Write-Host 'Could not find Frontend\saleproof-admin. Put this script inside the Code2 folder.' -ForegroundColor Red; exit 1 }
Write-Host ('Admin: ' + $adm) -ForegroundColor Cyan

# ---------- checks first (nothing is written until all pass) ----------
$hub = Join-Path $adm 'src\components\SettingsHub.tsx'
foreach ($f in @($hub, (Join-Path $adm 'src\lib\integrations.ts'), (Join-Path $adm 'src\lib\queries.ts'), (Join-Path $adm 'src\lib\usersApi.ts'))) {
    if (-not (Test-Path -LiteralPath $f)) { Write-Host ('Missing file: ' + $f + ' (apply the earlier changes first)') -ForegroundColor Red; exit 1 }
}
$raw = [System.IO.File]::ReadAllText($hub)
$crlf = $raw.Contains("`r`n")
$hubText = $raw.Replace("`r`n", "`n")
$already = $hubText.Contains('IntegrationsApi')
if (-not $already) {
    $imp = [regex]::Matches($hubText, '(?m)^import Integrations from "@/components/Integrations";[ \t]*$').Count
    $use = [regex]::Matches($hubText, '(?m)^([ \t]*)if \(id === "integrations"\) return <Integrations />;[ \t]*$').Count
    if ($imp -ne 1 -or $use -ne 1) { Write-Host 'SettingsHub.tsx does not look as expected. Nothing changed.' -ForegroundColor Red; exit 1 }
}

# ---------- NEW src\lib\integrationsApi.ts ----------
$lib = @'
// Small pure helpers for Integrations in api mode. No imports, so they can be unit tested with `node --test`.
// The server never sends a secret back: it only says WHICH secret fields are filled in (secretsSet).

export const INTEGRATIONS_PATH = "/integrations";
export const INTEGRATIONS_KEY = ["integrations"] as const;

export type ApiEntry = { id: string; enabled: boolean; values: Record<string, string>; secretsSet: string[]; updatedAt: string; updatedBy: string };
export type ListRes = { items: ApiEntry[]; count: number; canSaveSecrets: boolean };
// What the screen edits. For a secret field, values holds only what the person typed now (empty = keep the saved secret).
export type Draft = { enabled: boolean; values: Record<string, string> };

type F = { key: string; label: string; secret?: boolean; optional?: boolean };
type S = { fields: F[] };

export function integrationPath(id: string): string {
  return INTEGRATIONS_PATH + "/" + encodeURIComponent(id);
}

export function baseDraft(rec?: ApiEntry): Draft {
  return { enabled: rec?.enabled ?? false, values: { ...(rec?.values ?? {}) } };
}

const typed = (d: Draft, key: string): string => (d.values[key] ?? "").trim();

export function isFilled(f: F, d: Draft, rec?: ApiEntry): boolean {
  if (typed(d, f.key) !== "") return true;
  return !!f.secret && !!rec?.secretsSet.includes(f.key);
}

export function missingRequired(svc: S, d: Draft, rec?: ApiEntry): string[] {
  return svc.fields.filter((f) => !f.optional && !isFilled(f, d, rec)).map((f) => f.label);
}

export function filledCount(svc: S, d: Draft, rec?: ApiEntry): number {
  return svc.fields.filter((f) => isFilled(f, d, rec)).length;
}

export function isConfigured(svc: S, d: Draft, rec?: ApiEntry): boolean {
  return missingRequired(svc, d, rec).length === 0;
}

export function statusOf(svc: S, d: Draft, rec?: ApiEntry): "Configured" | "Partly filled" | "Not set" {
  if (isConfigured(svc, d, rec)) return "Configured";
  return filledCount(svc, d, rec) > 0 ? "Partly filled" : "Not set";
}

// True when saving would change something on the server.
export function isChanged(svc: S, d: Draft, rec?: ApiEntry): boolean {
  const base = baseDraft(rec);
  if (d.enabled !== base.enabled) return true;
  for (const f of svc.fields) {
    if (f.secret) {
      if (typed(d, f.key) !== "") return true;
    } else if (typed(d, f.key) !== typed(base, f.key)) return true;
  }
  return false;
}

// True when the draft has a new secret to send.
export function hasNewSecret(svc: S, d: Draft): boolean {
  return svc.fields.some((f) => f.secret && typed(d, f.key) !== "");
}

// PUT /integrations/:id. Normal fields are sent as they are (an empty one is cleared). A secret is sent only when typed,
// and secretKeys lists every secret field of the service, so the server keeps the saved ones that are not mentioned.
export function putBody(svc: S, d: Draft): { enabled: boolean; values: Record<string, string>; secretKeys: string[] } {
  const values: Record<string, string> = {};
  const secretKeys: string[] = [];
  for (const f of svc.fields) {
    const v = typed(d, f.key);
    if (f.secret) secretKeys.push(f.key);
    if (v !== "") values[f.key] = v;
  }
  return { enabled: d.enabled, values, secretKeys };
}
'@

# ---------- NEW tests\integrationsApi.test.mjs ----------
$test = @'
import test from "node:test";
import assert from "node:assert/strict";
import { INTEGRATIONS_PATH, baseDraft, hasNewSecret, integrationPath, isChanged, missingRequired, putBody, statusOf } from "../src/lib/integrationsApi.ts";
import { SERVICES } from "../src/lib/integrations.ts";

const stripe = SERVICES.find((s) => s.id === "stripe");
const rec = { id: "stripe", enabled: true, values: { mode: "test", publishable: "pk_test_1" }, secretsSet: ["secret"], updatedAt: "2026-12-20T10:00:00Z", updatedBy: "a@b.c" };

test("paths match the backend routes", () => {
  assert.equal(INTEGRATIONS_PATH, "/integrations");
  assert.equal(integrationPath("google-login"), "/integrations/google-login");
});

test("a saved secret counts as filled even though the screen never sees it", () => {
  assert.deepEqual(missingRequired(stripe, baseDraft(rec), rec), []);
  assert.equal(statusOf(stripe, baseDraft(rec), rec), "Configured");
  assert.deepEqual(missingRequired(stripe, baseDraft(), undefined), ["Mode", "Publishable key", "Secret key"]);
  assert.equal(statusOf(stripe, baseDraft(), undefined), "Not set");
  assert.equal(statusOf(stripe, { enabled: false, values: { mode: "test" } }, undefined), "Partly filled");
});

test("isChanged: nothing typed means no change, a typed secret or other value does", () => {
  assert.equal(isChanged(stripe, baseDraft(rec), rec), false);
  assert.equal(isChanged(stripe, { ...baseDraft(rec), enabled: false }, rec), true);
  assert.equal(isChanged(stripe, { enabled: true, values: { ...rec.values, publishable: "pk_test_2" } }, rec), true);
  assert.equal(isChanged(stripe, { enabled: true, values: { ...rec.values, secret: "sk_test_9" } }, rec), true);
  assert.equal(isChanged(stripe, { enabled: true, values: { ...rec.values, secret: "   " } }, rec), false);
});

test("putBody sends a secret only when typed and always lists the secret fields", () => {
  const keep = putBody(stripe, baseDraft(rec));
  assert.deepEqual(keep, { enabled: true, values: { mode: "test", publishable: "pk_test_1" }, secretKeys: ["secret", "webhook"] });
  const next = putBody(stripe, { enabled: true, values: { ...rec.values, secret: " sk_new " } });
  assert.equal(next.values.secret, "sk_new");
  assert.equal(hasNewSecret(stripe, baseDraft(rec)), false);
  assert.equal(hasNewSecret(stripe, { enabled: true, values: { secret: "x" } }), true);
});
'@

# ---------- NEW src\components\IntegrationsApi.tsx ----------
$comp = @'
"use client";

// Integrations on the real backend (NEXT_PUBLIC_AUTH_MODE=api). Same look as Integrations (demo mode), but the values are
// read from /integrations and saved with PUT /integrations/:id. The server encrypts secret fields and never sends them back:
// a saved secret shows as "Saved" and is replaced only when a new value is typed.

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import Icon from "@/components/Icon";
import MiniStat from "@/components/MiniStat";
import { api } from "@/lib/api";
import { CATEGORIES, SERVICES, type Field, type Service } from "@/lib/integrations";
import {
  INTEGRATIONS_KEY,
  INTEGRATIONS_PATH,
  baseDraft,
  hasNewSecret,
  integrationPath,
  isChanged,
  isConfigured,
  filledCount,
  missingRequired,
  putBody,
  statusOf,
  type ApiEntry,
  type Draft,
  type ListRes,
} from "@/lib/integrationsApi";
import { useRole } from "@/lib/permissions";
import { useApiQuery } from "@/lib/queries";
import { errorText } from "@/lib/usersApi";

function dayLabel(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export default function IntegrationsApi() {
  const qc = useQueryClient();
  const canEdit = useRole() === "Owner";
  const list = useApiQuery<ListRes>(INTEGRATIONS_KEY, INTEGRATIONS_PATH, { staleTime: 0 });
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("All");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [askClear, setAskClear] = useState("");

  if (list.isPending) return <div className="card muted" aria-busy="true">Loading integrations...</div>;
  if (list.isError || !list.data) {
    return (
      <div className="card">
        <span role="alert" className="form-error">{errorText(list.error, "Could not load the integrations.")}</span>{" "}
        <button type="button" className="btn" onClick={() => list.refetch()}>Try again</button>
      </div>
    );
  }

  const recs = new Map<string, ApiEntry>(list.data.items.map((r) => [r.id, r]));
  const canSaveSecrets = list.data.canSaveSecrets;
  const draftOf = (id: string): Draft => drafts[id] ?? baseDraft(recs.get(id));
  const changedIds = SERVICES.filter((s) => drafts[s.id] && isChanged(s, drafts[s.id], recs.get(s.id))).map((s) => s.id);
  const configured = SERVICES.filter((s) => recs.has(s.id) && isConfigured(s, baseDraft(recs.get(s.id)), recs.get(s.id))).length;
  const enabledCount = SERVICES.filter((s) => recs.get(s.id)?.enabled).length;

  function edit(id: string, fn: (d: Draft) => Draft) {
    setDrafts((all) => ({ ...all, [id]: fn(all[id] ?? baseDraft(recs.get(id))) }));
    setMsg("");
    setErr("");
  }
  const setValue = (id: string, key: string, val: string) => edit(id, (d) => ({ ...d, values: { ...d.values, [key]: val } }));
  const setEnabled = (id: string, on: boolean) => edit(id, (d) => ({ ...d, enabled: on }));

  function discard(ids: string[]) {
    setDrafts((all) => {
      const next = { ...all };
      for (const id of ids) delete next[id];
      return next;
    });
    setMsg("");
    setErr("");
  }

  async function commit(ids: string[]) {
    setBusy(true);
    setMsg("");
    setErr("");
    const problems: string[] = [];
    let saved = 0;
    for (const id of ids) {
      const d = drafts[id];
      const svc = SERVICES.find((x) => x.id === id);
      if (!d || !svc) continue;
      const missing = missingRequired(svc, d, recs.get(id));
      if (d.enabled && missing.length > 0) {
        problems.push(svc.name + " needs: " + missing.join(", "));
        continue;
      }
      if (!canSaveSecrets && hasNewSecret(svc, d)) {
        problems.push(svc.name + ": secrets cannot be saved yet because SECRETS_KEY is not set on the server");
        continue;
      }
      try {
        await api<ApiEntry>(integrationPath(id), { method: "PUT", body: JSON.stringify(putBody(svc, d)) });
        setDrafts((all) => {
          const next = { ...all };
          delete next[id];
          return next;
        });
        saved += 1;
      } catch (e) {
        problems.push(svc.name + ": " + errorText(e, "could not be saved"));
      }
    }
    await qc.invalidateQueries({ queryKey: INTEGRATIONS_KEY });
    const parts: string[] = [];
    if (saved > 0) parts.push(saved + (saved === 1 ? " service saved." : " services saved."));
    if (problems.length > 0) setErr("Not saved: " + problems.join("; ") + ".");
    setMsg(parts.join(" "));
    setBusy(false);
  }

  async function clearService(id: string) {
    setAskClear("");
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      if (recs.has(id)) await api<void>(integrationPath(id), { method: "DELETE" });
      discard([id]);
      await qc.invalidateQueries({ queryKey: INTEGRATIONS_KEY });
      setMsg("Cleared. The saved values were removed.");
    } catch (e) {
      setErr(errorText(e, "Could not clear this service."));
    }
    setBusy(false);
  }

  const q = query.trim().toLowerCase();
  const matches = (s: Service) => (cat === "All" || s.cat === cat) && (!q || (s.name + " " + s.desc + " " + s.cat).toLowerCase().includes(q));

  function control(svc: Service, f: Field, d: Draft) {
    const id = "int-" + svc.id + "-" + f.key;
    const val = d.values[f.key] ?? "";
    const isSet = !!f.secret && !!recs.get(svc.id)?.secretsSet.includes(f.key);
    const rk = svc.id + "." + f.key;
    const revealed = !!shown[rk];
    const flip = () => setShown((s) => ({ ...s, [rk]: !s[rk] }));
    const onText = (ev: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setValue(svc.id, f.key, ev.target.value);
    const place = isSet ? "Saved. Type a new value to replace it." : f.place;
    const eye =
      f.secret && val !== "" ? (
        <button type="button" className="int-eye" onClick={flip} aria-label={(revealed ? "Hide " : "Show ") + f.label}>
          <Icon name={revealed ? "eyeOff" : "eye"} size={18} />
        </button>
      ) : null;

    if (f.kind === "select") {
      return (
        <select id={id} className="select-input" value={val} disabled={!canEdit} onChange={(ev) => setValue(svc.id, f.key, ev.target.value)}>
          <option value="">Choose...</option>
          {(f.options ?? []).map((o) => (
            <option key={o} value={o}>{o}</option>
          ))}
        </select>
      );
    }
    if (f.kind === "area") {
      return (
        <div className="int-input">
          <textarea id={id} rows={4} value={val} placeholder={place} disabled={!canEdit} spellCheck={false} onChange={onText} />
        </div>
      );
    }
    return (
      <div className="int-input">
        <input
          id={id}
          name={id}
          type={f.secret && !revealed ? "password" : "text"}
          value={val}
          placeholder={place}
          disabled={!canEdit}
          autoComplete={f.secret ? "new-password" : "off"}
          spellCheck={false}
          onChange={onText}
        />
        {eye}
      </div>
    );
  }

  return (
    <>
      <div className="berry-top">
        <div className="stat-card stat-purple">
          <span className="stat-icon"><Icon name="key" size={22} /></span>
          <div className="stat-value">{configured}<span className="stat-of"> / {SERVICES.length}</span></div>
          <div className="stat-label">Services configured</div>
        </div>
        <MiniStat label="Turned on" value={String(enabledCount)} icon="toggle" variant="plain" tone="light" />
        <MiniStat label="Unsaved changes" value={String(changedIds.length)} icon="clock" variant="plain" tone="dark" />
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="content-toolbar" style={{ marginBottom: 0 }}>
          <label className="search content-search">
            <Icon name="search" size={18} />
            <input type="search" placeholder="Search services..." value={query} onChange={(ev) => setQuery(ev.target.value)} />
          </label>
          <select className="select-input select-sm" value={cat} onChange={(ev) => setCat(ev.target.value)} aria-label="Category">
            <option value="All">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c.key} value={c.key}>{c.key}</option>
            ))}
          </select>
          <div className="spacer" />
          <button type="button" className="btn" disabled={changedIds.length === 0 || busy} onClick={() => discard(changedIds)}>Discard</button>
          <button type="button" className="btn btn-primary" disabled={changedIds.length === 0 || !canEdit || busy} onClick={() => void commit(changedIds)}>
            <Icon name="check" size={18} /> {busy ? "Saving..." : "Save all"}
          </button>
        </div>
        <p className="muted notice" style={{ margin: "12px 0 0" }}>
          Saved on the server. Keys and tokens are encrypted there and are never shown again: a saved secret shows as &quot;Saved&quot;, and typing a new value replaces it.
          Nothing here is added to the client site.
        </p>
        {!canSaveSecrets ? (
          <p role="alert" className="form-error" style={{ margin: "8px 0 0" }}>
            SECRETS_KEY is not set on the server, so keys and tokens cannot be saved yet. Other fields work.
          </p>
        ) : null}
        {!canEdit ? <p className="muted notice" style={{ margin: "8px 0 0" }}>Only Owners can change integrations.</p> : null}
        {err ? <p role="alert" className="form-error" style={{ margin: "8px 0 0" }}>{err}</p> : null}
        {msg ? <p role="status" className="muted notice" style={{ margin: "8px 0 0" }}>{msg}</p> : null}
      </div>

      <div className="int-groups">
        {CATEGORIES.map((c) => {
          const items = SERVICES.filter((s) => s.cat === c.key && matches(s));
          if (items.length === 0) return null;
          return (
            <div key={c.key} className="card">
              <div className="card-head">
                <div className="feat-head">
                  <span className="card-icon" style={{ marginBottom: 0 }}><Icon name={c.icon} size={22} /></span>
                  <div>
                    <h3>{c.key}</h3>
                    <span className="muted">{c.desc}</span>
                  </div>
                </div>
              </div>
              <ul className="int-list">
                {items.map((svc) => {
                  const rec = recs.get(svc.id);
                  const d = draftOf(svc.id);
                  const isOpen = !!open[svc.id];
                  const changed = !!drafts[svc.id] && isChanged(svc, drafts[svc.id], rec);
                  const status = statusOf(svc, d, rec);
                  const badge = status === "Configured" ? "badge-published" : filledCount(svc, d, rec) > 0 ? "badge-review" : "badge-muted";
                  const savedAt = rec?.updatedAt ? dayLabel(rec.updatedAt) : "";
                  return (
                    <li key={svc.id} className="int-row">
                      <div className="int-head">
                        <button type="button" className="int-toggle" aria-expanded={isOpen} onClick={() => setOpen((o) => ({ ...o, [svc.id]: !o[svc.id] }))}>
                          <span className={"int-chev" + (isOpen ? " open" : "")}><Icon name="chevron" size={18} /></span>
                          <span className="feat-text">
                            <strong>{svc.name}</strong>
                            <span className="muted">{svc.desc}</span>
                          </span>
                        </button>
                        {changed ? <span className="badge badge-draft">Unsaved</span> : null}
                        <span className={"badge " + badge}>{status}</span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={d.enabled}
                          aria-label={"Turn " + svc.name + " on or off"}
                          className={"switch" + (d.enabled ? " on" : "")}
                          disabled={!canEdit}
                          onClick={() => setEnabled(svc.id, !d.enabled)}
                        >
                          <span className="knob" />
                        </button>
                      </div>

                      {isOpen ? (
                        <div className="int-body">
                          {svc.note ? <p className="muted int-note">{svc.note}</p> : null}
                          <div className="form-grid">
                            {svc.fields.map((f) => (
                              <div key={f.key} className="field">
                                <label htmlFor={"int-" + svc.id + "-" + f.key}>
                                  {f.label}
                                  {f.optional ? <span className="muted"> (optional)</span> : null}
                                </label>
                                {control(svc, f, d)}
                              </div>
                            ))}
                          </div>
                          <div className="int-foot">
                            {svc.link ? <a className="muted" href={svc.link} target="_blank" rel="noreferrer">Open provider page</a> : null}
                            <div className="spacer" />
                            {savedAt ? <span className="muted">Saved {savedAt}</span> : null}
                            {askClear === svc.id ? (
                              <>
                                <button type="button" className="btn btn-danger" disabled={busy} onClick={() => void clearService(svc.id)}>Yes, remove saved values</button>
                                <button type="button" className="btn" autoFocus onClick={() => setAskClear("")}>Cancel</button>
                              </>
                            ) : (
                              <button type="button" className="btn btn-danger" disabled={!canEdit || busy || !rec} onClick={() => setAskClear(svc.id)}>Clear</button>
                            )}
                            <button type="button" className="btn" disabled={!changed || busy} onClick={() => discard([svc.id])}>Discard</button>
                            <button type="button" className="btn btn-primary" disabled={!changed || !canEdit || busy} onClick={() => void commit([svc.id])}>
                              <Icon name="check" size={18} /> Save
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
      {SERVICES.every((s) => !matches(s)) ? <p className="muted empty">No services match.</p> : null}
    </>
  );
}
'@

# ---------- write everything ----------
function Put([string]$path, [string]$text) {
    $dir = Split-Path -Parent $path
    if (-not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
    [System.IO.File]::WriteAllText($path, $text.Replace("`r`n", "`n"), $utf8)
    Write-Host ('  wrote ' + $path.Substring($adm.Length + 1)) -ForegroundColor Green
}
Put (Join-Path $adm 'src\lib\integrationsApi.ts') $lib
Put (Join-Path $adm 'tests\integrationsApi.test.mjs') $test
Put (Join-Path $adm 'src\components\IntegrationsApi.tsx') $comp

if (-not $already) {
    $hubText = [regex]::Replace($hubText, '(?m)^import Integrations from "@/components/Integrations";[ \t]*$',
        "import Integrations from `"@/components/Integrations`";`nimport IntegrationsApi from `"@/components/IntegrationsApi`";")
    $hubText = [regex]::Replace($hubText, '(?m)^([ \t]*)if \(id === "integrations"\) return <Integrations />;[ \t]*$',
        '$1if (id === "integrations") return process.env.NEXT_PUBLIC_AUTH_MODE === "api" ? <IntegrationsApi /> : <Integrations />;')
    if ($crlf) { $hubText = $hubText.Replace("`n", "`r`n") }
    [System.IO.File]::WriteAllText($hub, $hubText, $utf8)
    Write-Host '  edited src\components\SettingsHub.tsx' -ForegroundColor Green
} else {
    Write-Host '  SettingsHub.tsx already updated' -ForegroundColor Yellow
}

# ---------- verify ----------
Push-Location $adm
try {
    Write-Host 'Running typecheck and tests...' -ForegroundColor Cyan
    npm run typecheck
    if ($LASTEXITCODE -ne 0) { throw 'typecheck failed' }
    npm test
    if ($LASTEXITCODE -ne 0) { throw 'tests failed' }
    Write-Host 'change47 done. Set NEXT_PUBLIC_AUTH_MODE=api, sign in as Owner, open Settings > Integrations.' -ForegroundColor Green
} finally { Pop-Location }