"use client";

import { useAutoDismiss } from "@/lib/useAutoDismiss";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Icon from "@/components/Icon";
import { useEscape } from "@/lib/a11y";
import MiniStat from "@/components/MiniStat";
import {
  MAX_BYTES,
  dateLabel,
  deleteMediaFile,
  getMediaFile,
  putMediaFile,
  extOf,
  formatSize,
  kindOf,
  loadMedia,
  saveMedia,
  tone,
  type Media,
} from "@/lib/media";

const TABS = ["All", "Images", "Documents", "Other"] as const;
type Tab = (typeof TABS)[number];

function Thumb({ m }: { m: Media }) {
  if (m.kind === "image" && m.url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={m.url} alt={m.name} className="media-img" loading="lazy" decoding="async" />;
  }
  return (
    <div className="media-ph" style={{ background: tone(m.name) }}>
      <Icon name={m.kind === "image" ? "image" : m.kind === "doc" ? "type" : "layout"} size={26} />
      <span>{extOf(m.name)}</span>
    </div>
  );
}

export default function MediaLibrary() {
  const [items, setItems] = useState<Media[]>([]);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<Tab>("All");
  const [selected, setSelected] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  useEscape(confirmDel, () => setConfirmDel(false));
  const [dragging, setDragging] = useState(false);
  const [msg, setMsg] = useState("");
  useAutoDismiss(msg, setMsg);

  const itemsRef = useRef<Media[]>([]);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  // Load the list, then bring back the saved images so thumbnails stay after a refresh.
  useEffect(() => {
    const list = loadMedia();
    setItems(list);
    let alive = true;
    const made: string[] = [];
    (async () => {
      const urls: Record<string, string> = {};
      for (const m of list) {
        if (m.kind !== "image") continue;
        const b = await getMediaFile(m.id);
        if (b) {
          const u = URL.createObjectURL(b);
          made.push(u);
          urls[m.id] = u;
        }
      }
      if (!alive) {
        made.forEach((u) => URL.revokeObjectURL(u));
        return;
      }
      setItems((prev) => prev.map((m) => (urls[m.id] && !m.url ? { ...m, url: urls[m.id] } : m)));
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Other file types: bring back the saved copy when the file is selected (needed for Download).
  useEffect(() => {
    if (!selected) return;
    const cur = itemsRef.current.find((x) => x.id === selected);
    if (!cur || cur.url) return;
    let alive = true;
    getMediaFile(selected).then((b) => {
      if (!alive || !b) return;
      const u = URL.createObjectURL(b);
      setItems((prev) => prev.map((x) => (x.id === selected && !x.url ? { ...x, url: u } : x)));
    });
    return () => {
      alive = false;
    };
  }, [selected]);

  function persist(next: Media[]) {
    setItems(next);
    if (!saveMedia(next)) setMsg("Could not save the list (storage blocked or full).");
  }

  function addFiles(list: FileList | null) {
    if (!list || list.length === 0) return;
    const added: Media[] = [];
    const skipped: string[] = [];
    Array.from(list).forEach((f, i) => {
      const kind = kindOf(f.name, f.type);
      if (!kind) {
        skipped.push(f.name + " (type not supported)");
        return;
      }
      if (f.size > MAX_BYTES) {
        skipped.push(f.name + " (over 25 MB)");
        return;
      }
      const id = "m" + Date.now() + "-" + i;
      void putMediaFile(id, f).then((ok) => {
        if (!ok) setMsg("Could not keep " + f.name + " in this browser. It will be lost on refresh.");
      });
      added.push({ id, name: f.name, size: f.size, kind, date: dateLabel(), url: URL.createObjectURL(f) });
    });
    if (added.length > 0) {
      persist([...added, ...items]);
      setSelected(added[0].id);
      setConfirmDel(false);
    }
    const parts: string[] = [];
    if (added.length > 0) parts.push(added.length + " file" + (added.length === 1 ? "" : "s") + " added.");
    if (skipped.length > 0) parts.push("Skipped: " + skipped.join(", ") + ".");
    setMsg(parts.join(" "));
  }

  function remove(m: Media) {
    if (m.url) URL.revokeObjectURL(m.url);
    void deleteMediaFile(m.id);
    persist(items.filter((x) => x.id !== m.id));
    setSelected(null);
    setConfirmDel(false);
    setMsg(m.name + " deleted.");
  }

  const images = items.filter((m) => m.kind === "image").length;
  const total = items.reduce((sum, m) => sum + m.size, 0);
  const deferredQuery = useDeferredValue(query);
  const rows = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    return items.filter((m) => {
      if (tab === "Images" && m.kind !== "image") return false;
      if (tab === "Documents" && m.kind !== "doc") return false;
      if (tab === "Other" && m.kind !== "other") return false;
      return !q || m.name.toLowerCase().includes(q);
    });
  }, [items, tab, deferredQuery]);
  const current = items.find((m) => m.id === selected) ?? null;

  return (
    <>
      <div className="berry-top">
        <div className="stat-card stat-purple">
          <span className="stat-icon"><Icon name="image" size={22} /></span>
          <div className="stat-value">{items.length}</div>
          <div className="stat-label">Total files</div>
        </div>
        <MiniStat label="Images" value={String(images)} icon="image" variant="plain" tone="light" />
        <MiniStat label="Storage used" value={formatSize(total)} icon="database" variant="plain" tone="dark" />
      </div>

      <div className="media-layout">
        <div className="card">
          <label
            className={"dropzone" + (dragging ? " over" : "")}
            onDragOver={(ev) => {
              ev.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(ev) => {
              ev.preventDefault();
              setDragging(false);
              addFiles(ev.dataTransfer.files);
            }}
          >
            <Icon name="upload" size={26} />
            <strong>Drop files here or click to browse</strong>
            <span className="muted">Images, PDF, documents or any file, up to 25 MB each. Installers (.exe, .apk, .ipa) go in App Downloads.</span>
            <input
              type="file"
              multiple
              className="sr-only"
              onChange={(ev) => {
                addFiles(ev.target.files);
                ev.target.value = "";
              }}
            />
          </label>

          <div className="content-toolbar" style={{ marginTop: 18 }}>
            <label className="search content-search">
              <Icon name="search" size={18} />
              <input type="search" placeholder="Search files..." value={query} onChange={(ev) => setQuery(ev.target.value)} />
            </label>
            <div className="tabs">
              {TABS.map((t) => (
                <button key={t} type="button" aria-pressed={tab === t} className={"tab" + (tab === t ? " active" : "")} onClick={() => setTab(t)}>
                  {t}
                </button>
              ))}
            </div>
          </div>

          {msg ? <p role="status" className="muted notice">{msg}</p> : null}

          {rows.length === 0 ? (
            <p className="muted empty">No files match.</p>
          ) : (
            <div className="media-grid">
              {rows.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={"media-item" + (selected === m.id ? " active" : "")}
                  onClick={() => {
                    setSelected(m.id);
                    setConfirmDel(false);
                  }}
                >
                  <div className="media-thumb"><Thumb m={m} /></div>
                  <span className="media-name">{m.name}</span>
                  <span className="media-meta">{formatSize(m.size)}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="card media-side">
          <div className="card-head"><h3>File details</h3></div>
          {current ? (
            <>
              <div className="media-preview"><Thumb m={current} /></div>
              <strong className="media-fname">{current.name}</strong>
              <dl className="media-info">
                <dt>Type</dt>
                <dd>{extOf(current.name)} {current.kind === "image" ? "image" : current.kind === "doc" ? "document" : "file"}</dd>
                <dt>Size</dt>
                <dd>{formatSize(current.size)}</dd>
                <dt>Uploaded</dt>
                <dd>{current.date}</dd>
              </dl>
              {!current.url ? (
                <p className="muted notice">No stored copy of this file in this browser (sample entry, or uploaded before this update). Upload it again to keep a copy.</p>
              ) : null}
              <div className="pub-actions">
                {confirmDel ? (
                  <>
                    <button type="button" className="btn btn-danger" onClick={() => remove(current)}>Delete file</button>
                    <button type="button" className="btn" autoFocus onClick={() => setConfirmDel(false)}>Cancel</button>
                  </>
                ) : (
                  <>
                    {current.url ? <a className="btn" href={current.url} download={current.name}>Download</a> : null}
                    <button type="button" className="btn" onClick={() => setConfirmDel(true)}>Delete</button>
                  </>
                )}
              </div>
            </>
          ) : (
            <p className="muted">Select a file to see its details.</p>
          )}
        </div>
      </div>
    </>
  );
}