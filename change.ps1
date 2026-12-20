# change4.ps1  -  Module: Ads Manager (Admin)
# What it does: in api mode (NEXT_PUBLIC_AUTH_MODE=api) the Ads Manager reads the ads from the backend (GET /ads) and every
# change (new ad, edit, pause / activate, remove) is saved at once as a draft with PUT /ads/draft. Discard draft uses
# DELETE /ads/draft. Publish Center then makes the draft live. The shops list for "Selected shops" comes from /shops.
# This also fixes a mismatch: the Overview (api mode) already counted ads from the backend, but Ads Manager saved in the browser.
# Viewers can look but not change. Demo mode is not touched.
#
# Run from Code2 (or from anywhere):   .\change4.ps1
# Options:  -Repo "D:\path\to\saleproof"   -SkipChecks (skip typecheck and tests)
# Safe to run twice. Backups of changed files go to Frontend\saleproof-admin\.backup\change4

param(
  [string]$Repo = "",
  [switch]$SkipChecks
)

$ErrorActionPreference = "Stop"

# ---- find the admin folder ----
$here = (Get-Location).Path
$candidates = @($Repo, (Join-Path $here "saleproof"), $here, (Join-Path $PSScriptRoot "saleproof"), $PSScriptRoot) | Where-Object { $_ }
$Admin = $null
foreach ($c in $candidates) {
  $p = Join-Path $c "Frontend\saleproof-admin"
  if (Test-Path (Join-Path $p "package.json")) { $Admin = $p; break }
}
if (-not $Admin) { throw "Could not find Frontend\saleproof-admin. Run this from Code2, or pass -Repo ""D:\path\to\saleproof""." }
Write-Host "Admin folder: $Admin" -ForegroundColor Cyan

$utf8 = New-Object System.Text.UTF8Encoding($false)
$backup = Join-Path $Admin ".backup\change4"
New-Item -ItemType Directory -Force -Path $backup | Out-Null

function Save-File([string]$Rel, [string]$Text) {
  $path = Join-Path $Admin $Rel
  if (Test-Path -LiteralPath $path) {
    Copy-Item -LiteralPath $path -Destination (Join-Path $backup (($Rel -replace "[\\/]", "_") + ".bak")) -Force
  }
  New-Item -ItemType Directory -Force -Path (Split-Path $path) | Out-Null
  [System.IO.File]::WriteAllText($path, $Text, $utf8)
  Write-Host "  wrote $Rel" -ForegroundColor Green
}

# ---- file 1: src\lib\adsApi.ts ----
$f1 = @'
// Small pure helpers for Ads Manager in api mode. No imports, so they can be unit tested with `node --test`.

// GET /ads, and what PUT / DELETE /ads/draft send back. draft is null when there is no saved draft.
export type AdsRes<A> = { draft: A[] | null; live: A[]; hasDraft: boolean; liveUpdatedAt: string | null };

export const ADS_PATH = "/ads";
export const ADS_DRAFT_PATH = "/ads/draft";
// Shops for the "Selected shops" list (the server allows at most 100 per page).
export const ADS_SHOPS_PATH = "/shops?page=1&limit=100&sort=name";

// The same limits the server checks, so a too long text is caught in the form and not by an error after Save.
export const AD_LIMITS = { title: 120, text: 300, link: 2000, image: 700_000 } as const;

// JPEG qualities tried in turn when a resized picture is still too big for the server.
export const IMAGE_QUALITIES = [0.82, 0.65, 0.5, 0.35] as const;

// The list the screen works on: the saved draft when there is one, else what is live.
export function workingList<A>(res: AdsRes<A>): A[] {
  return res.draft ?? res.live;
}

// "" when the texts fit the server limits, else a sentence for the form.
export function checkAdLimits(f: { title: string; text: string; link: string; image: string }): string {
  if (f.title.trim().length > AD_LIMITS.title) return "The title is too long (at most " + AD_LIMITS.title + " characters).";
  if (f.text.trim().length > AD_LIMITS.text) return "The short line is too long (at most " + AD_LIMITS.text + " characters).";
  if (f.link.trim().length > AD_LIMITS.link) return "The link is too long.";
  if (f.image.trim().length > AD_LIMITS.image) return "The picture is too big. Choose a smaller one.";
  return "";
}

// Which shops an ad shows on. A shop that is not in the list (removed, or beyond the first 100) is counted, not named.
export function whereLabel(target: string[], shops: { id: string; name: string }[]): string {
  if (target.length === 0) return "All shops";
  const names = target.map((id) => shops.find((s) => s.id === id)?.name).filter((n): n is string => !!n);
  if (names.length === 0) return target.length + (target.length === 1 ? " selected shop" : " selected shops");
  return names.length <= 2 ? names.join(", ") : names.slice(0, 2).join(", ") + " +" + (names.length - 2);
}
'@
Save-File "src\lib\adsApi.ts" $f1

# ---- file 2: src\components\AdsManagerApi.tsx ----
$f2 = @'
"use client";

// Ads Manager on the real backend (NEXT_PUBLIC_AUTH_MODE=api). Same look as AdsManager (demo mode, saved in the browser),
// but the list comes from /ads and every change is saved at once as a draft (PUT /ads/draft, the whole list).
// Publish Center then makes the draft live on the client site.

import { useEffect, useState } from "react";
import ConfirmDialog from "@/components/ConfirmDialog";
import Icon from "@/components/Icon";
import MiniStat from "@/components/MiniStat";
import { useEscape } from "@/lib/a11y";
import {
  AD_STATE_BADGE,
  AD_STATE_LABEL,
  SLOTS,
  SLOT_ORDER,
  adState,
  checkAd,
  dateLabel,
  type Ad,
  type AdSlot,
} from "@/lib/ads";
import {
  ADS_DRAFT_PATH,
  ADS_PATH,
  ADS_SHOPS_PATH,
  IMAGE_QUALITIES,
  AD_LIMITS,
  checkAdLimits,
  whereLabel,
  workingList,
  type AdsRes,
} from "@/lib/adsApi";
import { canEdit, useRole } from "@/lib/permissions";
import { keys, useApiMutation, useApiQuery } from "@/lib/queries";
import { useAutoDismiss } from "@/lib/useAutoDismiss";
import { errorText } from "@/lib/usersApi";

type ShopsRes = { items: { id: string; name: string; sub: string }[]; total: number };

const ADS_KEY = ["ads"] as const;

export default function AdsManagerApi() {
  const role = useRole();
  const editable = canEdit(role);
  const [ads, setAds] = useState<Ad[]>([]);
  const [msg, setMsg] = useState("");
  useAutoDismiss(msg, setMsg);
  const [saveErr, setSaveErr] = useState("");
  const [confirmId, setConfirmId] = useState<string | null>(null);
  useEscape(confirmId !== null, () => setConfirmId(null));
  const [askDiscard, setAskDiscard] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [image, setImage] = useState("");
  const [link, setLink] = useState("");
  const [slot, setSlot] = useState<AdSlot>("top");
  const [mode, setMode] = useState<"all" | "some">("all");
  const [picked, setPicked] = useState<string[]>([]);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [error, setError] = useState("");
  const [editId, setEditId] = useState<string | null>(null);

  const adsQ = useApiQuery<AdsRes<Ad>>(ADS_KEY, ADS_PATH, { staleTime: 0 });
  const shopsQ = useApiQuery<ShopsRes>(["ads", "shops"], ADS_SHOPS_PATH, { staleTime: 30_000 });
  const invalidate = [ADS_KEY, keys.publish.all, ["overview"]];
  const save = useApiMutation<AdsRes<Ad>, { ads: Ad[] }>("PUT", ADS_DRAFT_PATH, { invalidate });
  const drop = useApiMutation<AdsRes<Ad>, void>("DELETE", ADS_DRAFT_PATH, { invalidate });

  useEffect(() => {
    if (adsQ.data) setAds(workingList(adsQ.data));
  }, [adsQ.data]);

  if (adsQ.isPending) return <div className="card muted" aria-busy="true">Loading ads...</div>;
  if (adsQ.isError || !adsQ.data) {
    return (
      <div className="card">
        <span role="alert" className="form-error">{errorText(adsQ.error, "Could not load the ads.")}</span>{" "}
        <button type="button" className="btn" onClick={() => adsQ.refetch()}>Try again</button>
      </div>
    );
  }

  const shops = shopsQ.data?.items ?? [];
  const hasDraft = adsQ.data.hasDraft;
  const busy = save.isPending || drop.isPending;

  // Sends the whole list as the draft. The screen shows what the server kept.
  async function persist(next: Ad[], done: string): Promise<boolean> {
    setSaveErr("");
    try {
      const res = await save.mutateAsync({ ads: next });
      setAds(workingList(res));
      setMsg(done);
      return true;
    } catch (e) {
      setSaveErr(errorText(e, "Could not save the ads."));
      return false;
    }
  }

  async function discardDraft() {
    setSaveErr("");
    try {
      const res = await drop.mutateAsync();
      setAds(workingList(res));
      setMsg("Draft discarded. The live ads are shown again.");
    } catch (e) {
      setSaveErr(errorText(e, "Could not discard the draft."));
    }
  }

  function closeForm() {
    setEditId(null);
    setFormOpen(false);
    setTitle("");
    setText("");
    setImage("");
    setLink("");
    setSlot("top");
    setMode("all");
    setPicked([]);
    setStart("");
    setEnd("");
    setError("");
  }

  function togglePick(id: string) {
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
    setError("");
  }

  async function create() {
    const err = checkAd({ title, link, image, start, end }) || checkAdLimits({ title, text, link, image });
    if (err) {
      setError(err);
      return;
    }
    if (mode === "some" && picked.length === 0) {
      setError("Choose at least one shop, or switch to All shops.");
      return;
    }
    const prev = editId ? ads.find((a) => a.id === editId) : undefined;
    const ad: Ad = {
      id: prev ? prev.id : "a" + Date.now(),
      title: title.trim(),
      text: text.trim(),
      image: image.trim(),
      link: link.trim(),
      slot,
      target: mode === "all" ? [] : picked,
      start,
      end,
      active: prev ? prev.active : true,
      created: prev ? prev.created : dateLabel(),
    };
    const ok = await persist(
      prev ? ads.map((a) => (a.id === prev.id ? ad : a)) : [ad, ...ads],
      '"' + ad.title + '" was ' + (prev ? "updated" : "created") + " as a draft. Open Publish Center to make it live.",
    );
    if (ok) closeForm();
  }

  function startEdit(a: Ad) {
    setEditId(a.id);
    setTitle(a.title);
    setText(a.text);
    setImage(a.image);
    setLink(a.link);
    setSlot(a.slot);
    setMode(a.target.length === 0 ? "all" : "some");
    setPicked(a.target);
    setStart(a.start);
    setEnd(a.end);
    setError("");
    setMsg("");
    setConfirmId(null);
    setFormOpen(true);
  }

  // Resizes the chosen picture to 800 px wide and keeps it inside the ad. If the result is still too big for the server,
  // it is saved again with a lower JPEG quality.
  function pickImage(f: File | null) {
    if (!f) return;
    if (!f.type.startsWith("image/") || f.type === "image/svg+xml") {
      setError("Choose a PNG, JPG, WebP or GIF picture.");
      return;
    }
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 800 / img.width);
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * scale));
      c.height = Math.max(1, Math.round(img.height * scale));
      const ctx = c.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(url);
        setError("This browser cannot resize pictures.");
        return;
      }
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      let data = "";
      for (const q of IMAGE_QUALITIES) {
        data = c.toDataURL("image/jpeg", q);
        if (data.length <= AD_LIMITS.image) break;
      }
      if (data.length > AD_LIMITS.image) {
        setError("That picture is too big even after resizing. Choose a smaller one.");
        return;
      }
      setImage(data);
      setError("");
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setError("Could not read that picture.");
    };
    img.src = url;
  }

  function toggle(id: string) {
    void persist(ads.map((a) => (a.id === id ? { ...a, active: !a.active } : a)), "Saved as a draft. Open Publish Center to make it live.");
  }

  async function remove(id: string) {
    setConfirmId(null);
    await persist(ads.filter((a) => a.id !== id), "Ad removed in the draft. Open Publish Center to make it live.");
  }

  function dates(a: Ad): string {
    if (!a.start && !a.end) return "Always";
    return (a.start || "now") + " to " + (a.end || "open");
  }

  const running = ads.filter((a) => adState(a) === "live").length;
  const slotsUsed = new Set(ads.map((a) => a.slot)).size;

  return (
    <>
      <div className="berry-top">
        <div className="stat-card stat-purple">
          <span className="stat-icon"><Icon name="trending" size={22} /></span>
          <div className="stat-value">{ads.length}</div>
          <div className="stat-label">Total ads</div>
        </div>
        <MiniStat label="Running now" value={String(running)} icon="eye" variant="plain" tone="light" />
        <MiniStat label="Slots in use" value={String(slotsUsed) + " of 3"} icon="image" variant="plain" tone="dark" />
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="content-toolbar">
          <strong>Where ads can appear</strong>
          <div className="spacer" />
          {hasDraft ? (
            <>
              <span className="badge badge-draft">Draft waiting</span>
              <button type="button" className="btn" disabled={!editable || busy} onClick={() => setAskDiscard(true)}>Discard draft</button>
              <ConfirmDialog
                open={askDiscard}
                danger
                title="Discard the ad draft?"
                message="All unpublished ad changes are removed and the live ads are shown again."
                confirmLabel="Discard"
                onCancel={() => setAskDiscard(false)}
                onConfirm={() => {
                  setAskDiscard(false);
                  void discardDraft();
                }}
              />
            </>
          ) : null}
          <button type="button" className="btn btn-primary" disabled={!editable} onClick={() => (formOpen ? closeForm() : setFormOpen(true))}>
            <Icon name="plus" size={18} /> {formOpen ? "Close" : "New ad"}
          </button>
        </div>
        {!editable ? <p className="muted notice">You can look at the ads but not change them (Viewer).</p> : null}

        <div className="slot-grid">
          {SLOT_ORDER.map((s) => (
            <div key={s} className="slot-box">
              <strong>{SLOTS[s].label}</strong>
              <span className="muted">{SLOTS[s].desc}</span>
            </div>
          ))}
        </div>

        {formOpen ? (
          <div className="shop-form">
            <div className="form-grid">
              <div className="field">
                <label htmlFor="ad-title">Ad title</label>
                <input id="ad-title" value={title} onChange={(ev) => { setTitle(ev.target.value); setError(""); }} placeholder="Eid sale: 20% off" />
              </div>
              <div className="field">
                <label htmlFor="ad-text">Short line (optional)</label>
                <input id="ad-text" value={text} onChange={(ev) => setText(ev.target.value)} placeholder="This week only" />
              </div>
              <div className="field">
                <label htmlFor="ad-link">Link when clicked</label>
                <input id="ad-link" value={link} onChange={(ev) => { setLink(ev.target.value); setError(""); }} placeholder="https://example.com/offer" />
              </div>
              <div className="field">
                <label htmlFor="ad-image">Image (optional)</label>
                {image.startsWith("data:image/") ? (
                  <div className="pub-actions">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={image} alt="Ad picture" style={{ height: 48, borderRadius: 8 }} />
                    <button type="button" className="btn" onClick={() => setImage("")}>Remove picture</button>
                  </div>
                ) : (
                  <>
                    <input id="ad-image" value={image} onChange={(ev) => { setImage(ev.target.value); setError(""); }} placeholder="https://example.com/banner.jpg" />
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      aria-label="Upload an ad picture"
                      onChange={(ev) => {
                        pickImage(ev.target.files?.[0] ?? null);
                        ev.target.value = "";
                      }}
                    />
                  </>
                )}
              </div>
              <div className="field">
                <label htmlFor="ad-slot">Where it shows</label>
                <select id="ad-slot" className="select-input" value={slot} onChange={(ev) => setSlot(ev.target.value as AdSlot)}>
                  {SLOT_ORDER.map((s) => (
                    <option key={s} value={s}>{SLOTS[s].label}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="ad-mode">Which shops</label>
                <select id="ad-mode" className="select-input" value={mode} onChange={(ev) => setMode(ev.target.value as "all" | "some")}>
                  <option value="all">All shops</option>
                  <option value="some">Selected shops</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="ad-start">Start date (optional)</label>
                <input id="ad-start" type="date" value={start} onChange={(ev) => { setStart(ev.target.value); setError(""); }} />
              </div>
              <div className="field">
                <label htmlFor="ad-end">End date (optional)</label>
                <input id="ad-end" type="date" value={end} onChange={(ev) => { setEnd(ev.target.value); setError(""); }} />
              </div>
            </div>

            {mode === "some" ? (
              <div className="check-grid">
                {shops.map((s) => (
                  <label key={s.id} className="check-row">
                    <input type="checkbox" checked={picked.includes(s.id)} onChange={() => togglePick(s.id)} />
                    <span>{s.name} <span className="muted">({s.sub})</span></span>
                  </label>
                ))}
                {shopsQ.isPending ? <span className="muted">Loading shops...</span> : null}
                {shopsQ.isError ? <span className="muted">Could not load the shops. Close and open the form to try again.</span> : null}
                {shopsQ.data && shopsQ.data.total > shops.length ? <span className="muted">Showing the first {shops.length} of {shopsQ.data.total} shops.</span> : null}
              </div>
            ) : null}

            <div className="ad-preview">
              <span className="ad-preview-tag">Ad</span>
              <div className="ad-preview-body">
                <strong>{title || "Your ad title"}</strong>
                <span className="muted">{text || "Short line"}</span>
              </div>
            </div>

            {error ? <p role="alert" className="form-error">{error}</p> : null}
            <div className="pub-actions">
              <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void create()}>
                <Icon name="check" size={18} /> {save.isPending ? "Saving..." : editId ? "Save changes" : "Create ad"}
              </button>
              <button type="button" className="btn" onClick={closeForm}>Cancel</button>
            </div>
          </div>
        ) : null}

        {saveErr ? <p role="alert" className="form-error">{saveErr}</p> : null}
        {msg ? <p role="status" className="muted notice">{msg}</p> : null}

        <div className="table-wrap">
          <table className="table" aria-busy={busy}>
            <thead>
              <tr>
                <th>Ad</th>
                <th>Slot</th>
                <th>Shows on</th>
                <th>Dates</th>
                <th>Status</th>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {ads.map((a) => {
                const st = adState(a);
                return (
                  <tr key={a.id}>
                    <td>
                      <strong>{a.title}</strong>
                      {a.text ? <div className="muted pages-line">{a.text}</div> : null}
                    </td>
                    <td>{SLOTS[a.slot].label}</td>
                    <td>{whereLabel(a.target, shops)}</td>
                    <td>{dates(a)}</td>
                    <td><span className={"badge " + AD_STATE_BADGE[st]}>{AD_STATE_LABEL[st]}</span></td>
                    <td>
                      <div className="row-actions">
                        {confirmId === a.id ? (
                          <>
                            <button type="button" className="btn btn-danger" disabled={busy} onClick={() => void remove(a.id)}>Delete</button>
                            <button type="button" className="btn" autoFocus onClick={() => setConfirmId(null)}>Cancel</button>
                          </>
                        ) : (
                          <>
                            <button type="button" className="btn" disabled={!editable || busy} onClick={() => startEdit(a)}>Edit</button>
                            <button type="button" className="btn" disabled={!editable || busy} onClick={() => toggle(a.id)}>{a.active ? "Pause" : "Activate"}</button>
                            <button type="button" className="btn" disabled={!editable || busy} aria-label={"Remove " + a.title} onClick={() => setConfirmId(a.id)}>Remove</button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {ads.length === 0 ? (
                <tr>
                  <td colSpan={6} className="muted empty">No ads yet. Click New ad.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
'@
Save-File "src\components\AdsManagerApi.tsx" $f2

# ---- file 3: tests\adsApi.test.mjs ----
$f3 = @'
import test from "node:test";
import assert from "node:assert/strict";
import { ADS_DRAFT_PATH, ADS_PATH, ADS_SHOPS_PATH, AD_LIMITS, IMAGE_QUALITIES, checkAdLimits, whereLabel, workingList } from "../src/lib/adsApi.ts";

test("paths match the backend routes", () => {
  assert.equal(ADS_PATH, "/ads");
  assert.equal(ADS_DRAFT_PATH, "/ads/draft");
  assert.match(ADS_SHOPS_PATH, /limit=100/);
});

test("workingList shows the draft when there is one, else live", () => {
  const live = [{ id: "a" }];
  assert.deepEqual(workingList({ draft: [{ id: "b" }, { id: "c" }], live, hasDraft: true, liveUpdatedAt: null }), [{ id: "b" }, { id: "c" }]);
  assert.deepEqual(workingList({ draft: null, live, hasDraft: false, liveUpdatedAt: null }), live);
  // an empty draft is still a draft (all ads removed, waiting to publish)
  assert.deepEqual(workingList({ draft: [], live, hasDraft: true, liveUpdatedAt: null }), []);
});

test("checkAdLimits follows the server limits", () => {
  const ok = { title: "Eid sale", text: "", link: "https://a.pk", image: "" };
  assert.equal(checkAdLimits(ok), "");
  assert.match(checkAdLimits({ ...ok, title: "x".repeat(AD_LIMITS.title + 1) }), /title is too long/);
  assert.match(checkAdLimits({ ...ok, text: "x".repeat(AD_LIMITS.text + 1) }), /short line/);
  assert.match(checkAdLimits({ ...ok, link: "https://" + "a".repeat(AD_LIMITS.link) }), /link is too long/);
  assert.match(checkAdLimits({ ...ok, image: "x".repeat(AD_LIMITS.image + 1) }), /picture is too big/);
  assert.equal(checkAdLimits({ ...ok, title: "x".repeat(AD_LIMITS.title) }), "");
});

test("whereLabel names up to two shops and counts the rest", () => {
  const shops = [{ id: "1", name: "Ali" }, { id: "2", name: "Noor" }, { id: "3", name: "Khan" }];
  assert.equal(whereLabel([], shops), "All shops");
  assert.equal(whereLabel(["1"], shops), "Ali");
  assert.equal(whereLabel(["1", "2"], shops), "Ali, Noor");
  assert.equal(whereLabel(["1", "2", "3"], shops), "Ali, Noor +1");
  // shops that are not in the list are counted, not called "removed"
  assert.equal(whereLabel(["9"], shops), "1 selected shop");
  assert.equal(whereLabel(["8", "9"], shops), "2 selected shops");
  assert.equal(whereLabel(["1", "9"], shops), "Ali");
});

test("image qualities go from best to smallest", () => {
  const q = [...IMAGE_QUALITIES];
  assert.deepEqual(q, [...q].sort((a, b) => b - a));
  assert.ok(q.length >= 3);
});
'@
Save-File "tests\adsApi.test.mjs" $f3

# ---- edit the Ads Manager page: use the api version when NEXT_PUBLIC_AUTH_MODE=api ----
$pageRel = "src\app\(dashboard)\ads-manager\page.tsx"
$pagePath = Join-Path $Admin $pageRel
if (-not (Test-Path -LiteralPath $pagePath)) { throw "Missing $pageRel" }
$page = [System.IO.File]::ReadAllText($pagePath)
if ($page.Contains("AdsManagerApi")) {
  Write-Host "  ads-manager page.tsx already patched, skipped" -ForegroundColor Yellow
} else {
  $nl = if ($page.Contains("`r`n")) { "`r`n" } else { "`n" }
  $impOld = 'import AdsManager from "@/components/AdsManager";'
  $useOld = '<AdsManager />'
  if (-not $page.Contains($impOld) -or -not $page.Contains($useOld)) { throw "ads-manager page.tsx is not in the expected shape. Nothing changed there." }
  Copy-Item -LiteralPath $pagePath -Destination (Join-Path $backup "ads-manager_page.tsx.bak") -Force
  $page = $page.Replace($impOld, $impOld + $nl + 'import AdsManagerApi from "@/components/AdsManagerApi";')
  $page = $page.Replace($useOld, '{process.env.NEXT_PUBLIC_AUTH_MODE === "api" ? <AdsManagerApi /> : <AdsManager />}')
  [System.IO.File]::WriteAllText($pagePath, $page, $utf8)
  Write-Host "  patched $pageRel" -ForegroundColor Green
}

# ---- checks ----
if ($SkipChecks) {
  Write-Host "Checks skipped." -ForegroundColor Yellow
} elseif (-not (Test-Path (Join-Path $Admin "node_modules"))) {
  Write-Host "node_modules not found, checks skipped. Run 'npm install' in the admin folder, then 'npm run check'." -ForegroundColor Yellow
} else {
  Push-Location $Admin
  try {
    Write-Host "Running typecheck..." -ForegroundColor Cyan
    npm run typecheck
    if ($LASTEXITCODE -ne 0) { throw "Typecheck failed. Backups are in $backup" }
    Write-Host "Running tests..." -ForegroundColor Cyan
    npm test
    if ($LASTEXITCODE -ne 0) { throw "Tests failed. Backups are in $backup" }
  } finally { Pop-Location }
}

Write-Host ""
Write-Host "Done. If the admin is running (npm run dev) it reloads by itself." -ForegroundColor Green
Write-Host "Open http://localhost:3001/ads-manager (NEXT_PUBLIC_AUTH_MODE must be api in .env.local)."