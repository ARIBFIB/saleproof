"use client";

import { useEffect, useState } from "react";
import Icon from "@/components/Icon";
import MiniStat from "@/components/MiniStat";
import { useEscape } from "@/lib/a11y";
import { buildBackup, parseBackup, restoreData, restoreFiles, storageInfo, summarize, type BackupFile } from "@/lib/backup";
import { formatSize } from "@/lib/downloads";

export default function BackupRestore() {
  const [info, setInfo] = useState({ keys: 0, bytes: 0 });
  const [withFiles, setWithFiles] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState<BackupFile | null>(null);
  const [loadedName, setLoadedName] = useState("");
  const [confirm, setConfirm] = useState(false);
  useEscape(confirm, () => setConfirm(false));

  useEffect(() => {
    setInfo(storageInfo());
  }, []);

  async function make() {
    setBusy(true);
    setError("");
    setMsg("");
    try {
      const r = await buildBackup(withFiles);
      const text = JSON.stringify(r.backup);
      const blob = new Blob([text], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "saleproof-admin-backup-" + new Date().toISOString().slice(0, 10) + ".json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setMsg(
        "Backup saved (" + formatSize(blob.size) + ")." +
          (withFiles && r.filesSkipped ? " Files were left out because they are over 60 MB in total." : "") +
          (withFiles && !r.filesSkipped ? " Included " + r.fileCount + " uploaded files." : "")
      );
    } catch {
      setError("Could not build the backup. Try again without files.");
    }
    setBusy(false);
  }

  async function pick(f: File | null) {
    if (!f) return;
    setError("");
    setMsg("");
    setConfirm(false);
    const res = parseBackup(await f.text());
    if (!res.ok) {
      setLoaded(null);
      setError(res.error);
      return;
    }
    setLoaded(res.backup);
    setLoadedName(f.name);
  }

  async function restore() {
    if (!loaded) return;
    setBusy(true);
    setConfirm(false);
    const n = restoreData(loaded);
    const files = await restoreFiles(loaded);
    setMsg("Restored " + n + " saved items and " + files + " files. Reloading...");
    setTimeout(() => window.location.reload(), 1200);
  }

  const summary = loaded ? summarize(loaded) : [];

  return (
    <>
      <div className="berry-top">
        <MiniStat label="Saved items in this browser" value={String(info.keys)} icon="database" variant="plain" tone="light" />
        <MiniStat label="Approx. size" value={formatSize(info.bytes)} icon="clock" variant="plain" tone="dark" />
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-head"><h3>Download a backup</h3></div>
        <p className="muted notice">
          Saves shops, ads, download list, media list, content, themes, components, data sets, features, releases and admin users in one JSON file.
          Login, Integrations and credentials are never included.
        </p>
        <label className="check-row" style={{ display: "flex", gap: 8, alignItems: "center", margin: "10px 0" }}>
          <input type="checkbox" checked={withFiles} onChange={(ev) => setWithFiles(ev.target.checked)} />
          Also include uploaded files (downloads and media, up to 60 MB in total)
        </label>
        <div className="pub-actions">
          <button type="button" className="btn btn-primary" disabled={busy} onClick={make}>
            <Icon name="download" size={18} /> {busy ? "Working..." : "Download backup"}
          </button>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-head"><h3>Restore from a backup</h3></div>
        <label className="dropzone">
          <Icon name="upload" size={26} />
          <strong>{loaded ? loadedName : "Choose a backup .json file"}</strong>
          <span className="muted">Restoring replaces the saved items that are in the file. Others stay as they are.</span>
          <input
            type="file"
            accept=".json,application/json"
            className="sr-only"
            onChange={(ev) => {
              void pick(ev.target.files?.[0] ?? null);
              ev.target.value = "";
            }}
          />
        </label>
        {loaded ? (
          <>
            <p className="muted notice">
              Backup made on {loaded.created ? new Date(loaded.created).toLocaleString("en-GB") : "an unknown date"}
              {loaded.files ? ", with uploaded files" : ", without uploaded files"}.
            </p>
            <ul className="activity">
              {summary.map((s) => (
                <li key={s.label}>
                  <div className="act-body"><strong>{s.label}</strong></div>
                  <span className="badge badge-published">{s.count}</span>
                </li>
              ))}
              <li>
                <div className="act-body"><strong>All saved items</strong></div>
                <span className="badge badge-muted">{Object.keys(loaded.data).length}</span>
              </li>
            </ul>
            <div className="pub-actions" style={{ marginTop: 14 }}>
              {confirm ? (
                <>
                  <button type="button" className="btn btn-danger" disabled={busy} onClick={restore}>Yes, restore now</button>
                  <button type="button" className="btn" autoFocus onClick={() => setConfirm(false)}>Cancel</button>
                </>
              ) : (
                <button type="button" className="btn btn-primary" disabled={busy} onClick={() => setConfirm(true)}>
                  <Icon name="check" size={18} /> Restore this backup
                </button>
              )}
            </div>
          </>
        ) : null}
      </div>

      {error ? <p role="alert" className="form-error" style={{ marginTop: 12 }}>{error}</p> : null}
      {msg ? <p role="status" className="muted notice" style={{ marginTop: 12 }}>{msg}</p> : null}
    </>
  );
}