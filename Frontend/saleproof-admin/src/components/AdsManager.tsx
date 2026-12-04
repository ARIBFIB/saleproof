"use client";

import { useAutoDismiss } from "@/lib/useAutoDismiss";

import { useEffect, useState } from "react";
import Icon from "@/components/Icon";
import { useEscape } from "@/lib/a11y";
import MiniStat from "@/components/MiniStat";
import {
  AD_STATE_BADGE,
  AD_STATE_LABEL,
  SLOTS,
  SLOT_ORDER,
  adState,
  checkAd,
  dateLabel,
  loadAds,
  saveAds,
  type Ad,
  type AdSlot,
} from "@/lib/ads";
import { loadShops, type Shop } from "@/lib/shops";

export default function AdsManager() {
  const [ads, setAds] = useState<Ad[]>([]);
  const [shops, setShops] = useState<Shop[]>([]);
  const [msg, setMsg] = useState("");
  useAutoDismiss(msg, setMsg);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  useEscape(confirmId !== null, () => setConfirmId(null));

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

  useEffect(() => {
    setAds(loadAds());
    setShops(loadShops());
  }, []);

  function persist(next: Ad[]) {
    setAds(next);
    if (!saveAds(next)) setMsg("Saved for this session only (storage blocked or full).");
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

  function create() {
    const err = checkAd({ title, link, image, start, end });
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
    persist(prev ? ads.map((a) => (a.id === prev.id ? ad : a)) : [ad, ...ads]);
    setMsg('"' + ad.title + '" was ' + (prev ? "updated" : "created") + '. Use Subdomain Manager > Export site data to send it to the client site.');
    closeForm();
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

  // Resizes the chosen picture to 800 px wide and keeps it inside the ad, so it travels with Export site data.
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
      setImage(c.toDataURL("image/jpeg", 0.82));
      setError("");
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setError("Could not read that picture.");
    };
    img.src = url;
  }

  function toggle(id: string) {
    persist(ads.map((a) => (a.id === id ? { ...a, active: !a.active } : a)));
    setMsg("");
  }

  function remove(id: string) {
    persist(ads.filter((a) => a.id !== id));
    setConfirmId(null);
    setMsg("Ad removed.");
  }

  function where(a: Ad): string {
    if (a.target.length === 0) return "All shops";
    const names = a.target.map((id) => shops.find((s) => s.id === id)?.name).filter(Boolean) as string[];
    if (names.length === 0) return "Removed shops";
    return names.length <= 2 ? names.join(", ") : names.slice(0, 2).join(", ") + " +" + (names.length - 2);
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
          <button type="button" className="btn btn-primary" onClick={() => (formOpen ? closeForm() : setFormOpen(true))}>
            <Icon name="plus" size={18} /> {formOpen ? "Close" : "New ad"}
          </button>
        </div>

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
              <button type="button" className="btn btn-primary" onClick={create}>
                <Icon name="check" size={18} /> {editId ? "Save changes" : "Create ad"}
              </button>
              <button type="button" className="btn" onClick={closeForm}>Cancel</button>
            </div>
          </div>
        ) : null}

        {msg ? <p role="status" className="muted notice">{msg}</p> : null}

        <div className="table-wrap">
          <table className="table">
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
                    <td>{where(a)}</td>
                    <td>{dates(a)}</td>
                    <td><span className={"badge " + AD_STATE_BADGE[st]}>{AD_STATE_LABEL[st]}</span></td>
                    <td>
                      <div className="row-actions">
                        {confirmId === a.id ? (
                          <>
                            <button type="button" className="btn btn-danger" onClick={() => remove(a.id)}>Delete</button>
                            <button type="button" className="btn" autoFocus onClick={() => setConfirmId(null)}>Cancel</button>
                          </>
                        ) : (
                          <>
                            <button type="button" className="btn" onClick={() => startEdit(a)}>Edit</button>
                            <button type="button" className="btn" onClick={() => toggle(a.id)}>{a.active ? "Pause" : "Activate"}</button>
                            <button type="button" className="btn" aria-label={"Remove " + a.title} onClick={() => setConfirmId(a.id)}>Remove</button>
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