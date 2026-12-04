"use client";

import { useEffect, useState } from "react";
import Icon from "@/components/Icon";
import MiniStat from "@/components/MiniStat";
import { useEscape } from "@/lib/a11y";
import {
  MAX_FILE_BYTES,
  PLATFORM_LABEL,
  checkDownload,
  dateLabel,
  deleteFile,
  formatSize,
  getFile,
  loadDownloads,
  platformOf,
  putFile,
  safeFileName,
  saveDownloads,
  type DownloadItem,
  type DownloadSource,
  type Platform,
} from "@/lib/downloads";

export default function DownloadsManager() {
  const [items, setItems] = useState<DownloadItem[]>([]);
  const [source, setSource] = useState<DownloadSource>("file");
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [version, setVersion] = useState("");
  const [desc, setDesc] = useState("");
  const [link, setLink] = useState("");
  const [platformSel, setPlatformSel] = useState<Platform | "auto">("auto");
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  useEscape(confirmId !== null, () => setConfirmId(null));

  useEffect(() => {
    setItems(loadDownloads());
  }, []);

  function persist(next: DownloadItem[]) {
    setItems(next);
    if (!saveDownloads(next)) setMsg("Saved for this session only (storage blocked or full).");
  }

  function pickFile(f: File | null) {
    if (!f) return;
    if (f.size > MAX_FILE_BYTES) {
      setError(f.name + " is over 500 MB. Use the External link option for very large files.");
      return;
    }
    setFile(f);
    setError("");
    if (!title.trim()) setTitle(f.name.replace(/\.[^.]+$/, ""));
  }

  function resetForm() {
    setEditId(null);
    setFile(null);
    setTitle("");
    setVersion("");
    setDesc("");
    setLink("");
    setPlatformSel("auto");
    setError("");
  }

  async function add() {
    const err = checkDownload({ title, source, link, hasFile: file !== null || editId !== null });
    if (err) {
      setError(err);
      return;
    }
    setBusy(true);
    if (editId) {
      const cur = items.find((d) => d.id === editId);
      if (cur) {
        const detectedE = cur.source === "link" ? platformOf(link.trim().split("?")[0]) : cur.platform;
        persist(
          items.map((d) =>
            d.id === editId
              ? {
                  ...d,
                  title: title.trim(),
                  version: version.trim(),
                  desc: desc.trim(),
                  url: cur.source === "link" ? link.trim() : d.url,
                  platform: platformSel === "auto" ? detectedE : platformSel,
                }
              : d
          )
        );
        setBusy(false);
        resetForm();
        setMsg(title.trim() + " was updated.");
        return;
      }
    }
    const id = "d" + Date.now();
    let fileName = "";
    let originalName = "";
    let size = 0;
    let detected: Platform = "other";
    if (source === "file" && file) {
      fileName = safeFileName(file.name, items.map((i) => i.fileName));
      originalName = file.name;
      size = file.size;
      detected = platformOf(file.name);
      const ok = await putFile(id, file);
      if (!ok) {
        setBusy(false);
        setError("This browser could not keep the file (storage full or blocked).");
        return;
      }
    } else {
      detected = platformOf(link.trim().split("?")[0]);
    }
    const item: DownloadItem = {
      id,
      title: title.trim(),
      desc: desc.trim(),
      version: version.trim(),
      platform: platformSel === "auto" ? detected : platformSel,
      source,
      fileName,
      originalName,
      size,
      url: source === "link" ? link.trim() : "",
      active: true,
      published: false,
      created: dateLabel(),
    };
    persist([item, ...items]);
    setBusy(false);
    resetForm();
    setMsg(
      source === "file"
        ? item.title + " added. Click Save file, then put it in saleproof-client\\public\\downloads as " + item.fileName + "."
        : item.title + " added."
    );
  }

  function startEdit(d: DownloadItem) {
    setEditId(d.id);
    setSource(d.source);
    setFile(null);
    setTitle(d.title);
    setVersion(d.version);
    setDesc(d.desc);
    setLink(d.url);
    setPlatformSel(d.platform);
    setError("");
    setMsg("");
    setConfirmId(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveFile(d: DownloadItem) {
    const blob = await getFile(d.id);
    if (!blob) {
      setMsg("The file is not stored in this browser (it was added on another browser). Upload it again.");
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = d.fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setMsg("Saved " + d.fileName + ". Put it in saleproof-client\\public\\downloads (same name).");
  }

  function toggle(id: string) {
    persist(items.map((d) => (d.id === id ? { ...d, active: !d.active } : d)));
  }

  async function remove(d: DownloadItem) {
    if (d.source === "file") await deleteFile(d.id);
    persist(items.filter((x) => x.id !== d.id));
    setConfirmId(null);
    setMsg(d.title + " removed.");
  }

  const live = items.filter((d) => d.active && d.published !== false).length;
  const total = items.reduce((sum, d) => sum + d.size, 0);

  return (
    <>
      <div className="berry-top">
        <div className="stat-card stat-purple">
          <span className="stat-icon"><Icon name="download" size={22} /></span>
          <div className="stat-value">{items.length}</div>
          <div className="stat-label">Total downloads</div>
        </div>
        <MiniStat label="Visible on client" value={String(live)} icon="eye" variant="plain" tone="light" />
        <MiniStat label="Uploaded size" value={formatSize(total)} icon="database" variant="plain" tone="dark" />
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-head">
          <h3>{editId ? "Edit download" : "Add a download"}</h3>
          <div className="tabs">
            <button type="button" aria-pressed={source === "file"} className={"tab" + (source === "file" ? " active" : "")} onClick={() => { if (!editId) setSource("file"); setError(""); }}>
              Upload file
            </button>
            <button type="button" aria-pressed={source === "link"} className={"tab" + (source === "link" ? " active" : "")} onClick={() => { if (!editId) setSource("link"); setError(""); }}>
              External link
            </button>
          </div>
        </div>

        {source === "file" && editId ? (
          <p className="muted notice">To replace the file itself, remove this download and add it again. Here you can change the title, version, platform and description.</p>
        ) : source === "file" ? (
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
              pickFile(ev.dataTransfer.files[0] ?? null);
            }}
          >
            <Icon name="upload" size={26} />
            <strong>{file ? file.name : "Drop a file here or click to browse"}</strong>
            <span className="muted">
              {file ? formatSize(file.size) + " - " + PLATFORM_LABEL[platformOf(file.name)] : ".exe, .apk, .ipa, .msi, .dmg, .zip or any other file, up to 500 MB"}
            </span>
            <input
              type="file"
              className="sr-only"
              onChange={(ev) => {
                pickFile(ev.target.files?.[0] ?? null);
                ev.target.value = "";
              }}
            />
          </label>
        ) : (
          <div className="field">
            <label htmlFor="dl-link">File link (Google Drive, GitHub Releases, S3, your server...)</label>
            <input id="dl-link" value={link} onChange={(ev) => { setLink(ev.target.value); setError(""); }} placeholder="https://example.com/app-setup.exe" />
          </div>
        )}

        <div className="shop-form">
          <div className="form-grid">
            <div className="field">
              <label htmlFor="dl-title">Title</label>
              <input id="dl-title" value={title} onChange={(ev) => { setTitle(ev.target.value); setError(""); }} placeholder="SaleProof for Windows" />
            </div>
            <div className="field">
              <label htmlFor="dl-version">Version (optional)</label>
              <input id="dl-version" value={version} onChange={(ev) => setVersion(ev.target.value)} placeholder="1.0.0" />
            </div>
            <div className="field">
              <label htmlFor="dl-platform">Platform</label>
              <select id="dl-platform" className="select-input" value={platformSel} onChange={(ev) => setPlatformSel(ev.target.value as Platform | "auto")}>
                <option value="auto">Auto-detect from file type</option>
                {(Object.keys(PLATFORM_LABEL) as Platform[]).map((p) => (
                  <option key={p} value={p}>{PLATFORM_LABEL[p]}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="field" style={{ marginTop: 14 }}>
            <label htmlFor="dl-desc">Short description (optional)</label>
            <input id="dl-desc" value={desc} onChange={(ev) => setDesc(ev.target.value)} placeholder="Install on Windows 10 or newer" />
          </div>
          {error ? <p role="alert" className="form-error">{error}</p> : null}
          {editId ? <p className="muted"><button type="button" className="btn" onClick={resetForm}>Cancel edit</button></p> : null}
          <div className="pub-actions" style={{ marginTop: 14 }}>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={add}>
              <Icon name="plus" size={18} /> {busy ? "Saving..." : editId ? "Save changes" : "Add download"}
            </button>
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-head"><h3>All downloads</h3></div>
        <p className="muted notice">
          Uploaded files stay in this browser. To show them on the client site: click <strong>Save file</strong>, put the file in{" "}
          <strong>saleproof-client\public\downloads</strong> (same name), then use <strong>Export site data</strong> in Subdomain Manager.
          External links need no copying. New downloads stay as Draft until you publish them in Publish Center.
        </p>
        {msg ? <p role="status" className="muted notice">{msg}</p> : null}
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Download</th>
                <th>Platform</th>
                <th>Size</th>
                <th>Status</th>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {items.map((d) => (
                <tr key={d.id}>
                  <td>
                    <strong>{d.title}</strong>{d.version ? " v" + d.version.replace(/^v/i, "") : ""}
                    <div className="muted pages-line">{d.source === "file" ? "public/downloads/" + d.fileName : d.url}</div>
                  </td>
                  <td>{PLATFORM_LABEL[d.platform]}</td>
                  <td>{d.source === "file" ? formatSize(d.size) : "Link"}</td>
                  <td><span className={"badge " + (d.active && d.published !== false ? "badge-published" : "badge-draft")}>{d.published === false ? "Draft" : d.active ? "Visible" : "Hidden"}</span></td>
                  <td>
                    <div className="row-actions">
                      {confirmId === d.id ? (
                        <>
                          <button type="button" className="btn btn-danger" onClick={() => remove(d)}>Delete</button>
                          <button type="button" className="btn" autoFocus onClick={() => setConfirmId(null)}>Cancel</button>
                        </>
                      ) : (
                        <>
                          <button type="button" className="btn" onClick={() => startEdit(d)}>Edit</button>
                          {d.source === "file" ? <button type="button" className="btn" onClick={() => saveFile(d)}>Save file</button> : null}
                          <button type="button" className="btn" onClick={() => toggle(d.id)}>{d.active ? "Hide" : "Show"}</button>
                          <button type="button" className="btn" aria-label={"Remove " + d.title} onClick={() => setConfirmId(d.id)}>Remove</button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="muted empty">No downloads yet. Add one above.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}