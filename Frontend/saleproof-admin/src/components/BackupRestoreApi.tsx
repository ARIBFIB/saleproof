"use client";

// Backup / Restore on the real backend (NEXT_PUBLIC_AUTH_MODE=api). Owner only (the server checks it too).
// Download = GET /backup. Restore = POST /backup/restore: it saves DRAFTS, Publish Center then publishes them.

import { useState } from "react";
import Icon from "@/components/Icon";
import { useEscape } from "@/lib/a11y";
import { apiBlob } from "@/lib/apiFiles";
import { BACKUP_PATH, RESTORE_PATH, backupFileName, docLabel, parseApiBackup, summarizeApi, type ApiBackup } from "@/lib/backupApi";
import { keys, useApiMutation } from "@/lib/queries";
import { errorText } from "@/lib/usersApi";

export default function BackupRestoreApi() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState<ApiBackup | null>(null);
  const [loadedName, setLoadedName] = useState("");
  const [confirm, setConfirm] = useState(false);
  useEscape(confirm, () => setConfirm(false));

  const restore = useApiMutation<{ restoredAsDrafts: string[] }, ApiBackup>("POST", RESTORE_PATH, {
    invalidate: [keys.publish.all, ["content"], ["features"], ["ads"]],
  });

  async function make() {
    setBusy(true);
    setError("");
    setMsg("");
    try {
      const blob = await apiBlob(BACKUP_PATH);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = backupFileName();
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setMsg("Backup saved. Shops, data sets, files and users are not in this file: back up MongoDB and the uploads folder separately.");
    } catch (e) {
      setError(errorText(e, "Could not make the backup. Try again."));
    }
    setBusy(false);
  }

  async function pick(f: File | null) {
    if (!f) return;
    setError("");
    setMsg("");
    setConfirm(false);
    const res = parseApiBackup(await f.text());
    if (!res.ok) {
      setLoaded(null);
      setError(res.error);
      return;
    }
    setLoaded(res.backup);
    setLoadedName(f.name);
  }

  async function doRestore() {
    if (!loaded) return;
    setConfirm(false);
    setError("");
    try {
      const r = await restore.mutateAsync(loaded);
      const names = r.restoredAsDrafts.map(docLabel);
      setMsg(names.length ? "Saved as drafts: " + names.join(", ") + ". Open Publish Center to make them live." : "Nothing in the file could be restored.");
      setLoaded(null);
    } catch (e) {
      setError(errorText(e, "Could not restore the backup."));
    }
  }

  const summary = loaded ? summarizeApi(loaded) : [];
  const working = busy || restore.isPending;

  return (
    <>
      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-head">
          <h3>Download a backup</h3>
        </div>
        <p className="muted notice">
          Saves the website content, theme, feature toggles and ads (live and draft) in one JSON file. Passwords and Integrations are never included.
        </p>
        <div className="pub-actions">
          <button type="button" className="btn btn-primary" disabled={working} onClick={make}>
            <Icon name="download" size={18} /> {busy ? "Working..." : "Download backup"}
          </button>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-head">
          <h3>Restore from a backup</h3>
        </div>
        <label className="dropzone">
          <Icon name="upload" size={26} />
          <strong>{loaded ? loadedName : "Choose a backup .json file"}</strong>
          <span className="muted">Restoring saves drafts only. Nothing changes on the live site until you publish.</span>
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
            <p className="muted notice">Backup made on {loaded.createdAt ? new Date(loaded.createdAt).toLocaleString("en-GB") : "an unknown date"}.</p>
            <ul className="activity">
              {summary.map((s) => (
                <li key={s.label}>
                  <div className="act-body">
                    <strong>{s.label}</strong>
                  </div>
                  <span className={s.usable ? "badge badge-published" : "badge badge-muted"}>{s.usable ? "will be restored" : "empty"}</span>
                </li>
              ))}
            </ul>
            <div className="pub-actions" style={{ marginTop: 14 }}>
              {confirm ? (
                <>
                  <button type="button" className="btn btn-danger" disabled={working} onClick={doRestore}>
                    Yes, save as drafts
                  </button>
                  <button type="button" className="btn" autoFocus onClick={() => setConfirm(false)}>
                    Cancel
                  </button>
                </>
              ) : (
                <button type="button" className="btn btn-primary" disabled={working} onClick={() => setConfirm(true)}>
                  <Icon name="check" size={18} /> Restore this backup
                </button>
              )}
            </div>
          </>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="form-error" style={{ marginTop: 12 }}>
          {error}
        </p>
      ) : null}
      {msg ? (
        <p role="status" className="muted notice" style={{ marginTop: 12 }}>
          {msg}
        </p>
      ) : null}
    </>
  );
}
