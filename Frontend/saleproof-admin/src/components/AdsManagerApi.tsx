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