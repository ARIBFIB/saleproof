"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Icon from "@/components/Icon";
import ConfirmDialog from "@/components/ConfirmDialog";
import { useToast } from "@/components/Toast";
import MiniStat from "@/components/MiniStat";
import { useEscape } from "@/lib/a11y";
import {
  discardDrafts,
  loadPending,
  loadStore,
  nextVersion,
  publishDrafts,
  saveStore,
  todayLabel,
  type Pending,
  type Release,
  type Store,
} from "@/lib/releases";
import { MAX_SNAPSHOTS, applySnapshot, captureLive, hasSnapshot, saveSnapshot, snapshotVersions } from "@/lib/snapshots";

export default function PublishCenter() {
  const [store, setStore] = useState<Store>({ list: [], live: "" });
  const [pending, setPending] = useState<Pending[]>([]);
  const [snaps, setSnaps] = useState<string[]>([]);
  const [confirmV, setConfirmV] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const toast = useToast();
  const [ask, setAsk] = useState(false);
  const [askPublish, setAskPublish] = useState(false);
  useEscape(confirmV !== null, () => setConfirmV(null));

  useEffect(() => {
    const s = loadStore();
    setStore(s);
    setPending(loadPending());
    // First time after this update: remember what is live now, so the live version can be restored later.
    if (s.live && !hasSnapshot(s.live)) saveSnapshot(captureLive(s.live));
    setSnaps(snapshotVersions());
  }, []);

  const liveIdx = store.list.findIndex((r) => r.version === store.live);
  const live: Release | undefined = liveIdx >= 0 ? store.list[liveIdx] : undefined;

  function publish() {
    if (pending.length === 0) return;
    const version = nextVersion(store.list);
    const rel: Release = {
      version,
      scope: note.trim() || pending.map((p) => p.title).join(", "),
      items: pending.length,
      date: todayLabel(),
    };
    const next: Store = { list: [rel, ...store.list], live: version };
    if (!saveStore(next)) {
      toast.error("Could not publish (storage blocked or full).");
      return;
    }
    publishDrafts();
    const saved = saveSnapshot(captureLive(version));
    setSnaps(snapshotVersions());
    setStore(next);
    setPending([]);
    setNote("");
    toast.success(version + " is now live. (Simulated for now; it will be connected to the backend later.)");
    if (!saved) toast.error("Rollback data for " + version + " could not be saved (storage full).");
  }

  function discardAll() {
    discardDrafts();
    setPending([]);
    toast.success("All drafts discarded.");
  }

  function makeLive(version: string, verb: string) {
    setConfirmV(null);
    if (!hasSnapshot(version)) {
      toast.error("No saved data for " + version + ", so it cannot be restored.");
      return;
    }
    if (!applySnapshot(version)) {
      toast.error("Could not restore " + version + " (storage blocked or full). Nothing was changed on the version list.");
      return;
    }
    const next: Store = { list: store.list, live: version };
    setStore(next);
    setPending(loadPending());
    if (!saveStore(next)) {
      toast.error(verb + ": the data of " + version + " is live again, but the version label could not be saved.");
      return;
    }
    toast.success(verb + ": " + version + " is live again. Your saved drafts were kept.");
  }

  function statusOf(i: number): { cls: string; label: string } {
    if (i === liveIdx) return { cls: "badge-live", label: "Live" };
    if (liveIdx >= 0 && i < liveIdx) return { cls: "badge-draft", label: "Rolled back" };
    return { cls: "badge-muted", label: "Previous" };
  }

  return (
    <>
      <div className="berry-top">
        <div className="stat-card stat-purple">
          <span className="stat-icon"><Icon name="globe" size={22} /></span>
          <div className="stat-value">{live ? live.version : "-"}</div>
          <div className="stat-label">Live version</div>
          {live ? (
            <div className="stat-delta">
              <Icon name="check" size={14} /> {live.date}
            </div>
          ) : null}
        </div>
        <MiniStat label="Pending changes" value={String(pending.length)} icon="clock" variant="plain" tone="light" />
        <MiniStat label="Total releases" value={String(store.list.length)} icon="upload" variant="plain" tone="dark" />
      </div>


      <div className="dash-row">
        <div className="card">
          <div className="card-head">
            <h3>Pending changes</h3>
            <span className="muted">{pending.length} waiting</span>
          </div>

          {pending.length === 0 ? (
            <div className="pub-empty">
              <strong>Nothing to publish</strong>
              <p className="muted" style={{ margin: "4px 0 0" }}>Save a draft in Content Manager or Theme Manager and it will show up here.</p>
              <div className="quick">
                <Link href="/content-manager" className="btn">Content Manager</Link>
                <Link href="/theme-manager" className="btn">Theme Manager</Link>
              </div>
            </div>
          ) : (
            <>
              <ul className="activity">
                {pending.map((p) => (
                  <li key={p.id}>
                    <span className="act-icon"><Icon name={p.icon} size={18} /></span>
                    <div className="act-body">
                      <strong>{p.title}</strong>
                      <span className="muted">{p.meta}</span>
                    </div>
                    <span className="badge badge-draft">Draft</span>
                  </li>
                ))}
              </ul>

              <div className="pub-note">
                <label htmlFor="release-note">Release note (optional)</label>
                <textarea
                  id="release-note"
                  className="cell-input"
                  placeholder="What changed? Example: New Urdu texts and purple theme"
                  value={note}
                  onChange={(ev) => setNote(ev.target.value)}
                />
              </div>

              <div className="pub-actions">
                <button type="button" className="btn btn-primary" onClick={() => setAskPublish(true)}>
                  <Icon name="upload" size={18} /> Publish changes
                </button>
                <button type="button" className="btn" onClick={() => setAsk(true)}>Discard all</button>
<ConfirmDialog open={ask} danger title="Discard all drafts?" message="All saved drafts and never published data sets will be removed. This cannot be undone." confirmLabel="Discard all" onCancel={() => setAsk(false)} onConfirm={() => { setAsk(false); discardAll(); }} />
<ConfirmDialog open={askPublish} title="Publish these changes?" message={pending.length + (pending.length === 1 ? " change group goes" : " change groups go") + " live on the client site. You can roll back afterwards from Release history."} confirmLabel="Publish now" onCancel={() => setAskPublish(false)} onConfirm={() => { setAskPublish(false); publish(); }} />
              </div>
            </>
          )}
        </div>

        <div className="card">
          <div className="card-head">
            <h3>How publishing works</h3>
          </div>
          <ol className="flow">
            <li>
              <strong>Edit</strong>
              <span>Change texts or theme and save a draft.</span>
            </li>
            <li>
              <strong>Review</strong>
              <span>Check the pending list on this page.</span>
            </li>
            <li>
              <strong>Publish</strong>
              <span>Creates a new version, saves a copy of what is live, and sends it live.</span>
            </li>
            <li>
              <strong>Roll back</strong>
              <span>Brings back the saved copy of any of the last {MAX_SNAPSHOTS} versions. Your drafts stay as they are.</span>
            </li>
          </ol>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-head">
          <h3>Release history</h3>
          <span className="muted">{store.list.length} versions</span>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Version</th>
                <th>Scope</th>
                <th>Items</th>
                <th>Date</th>
                <th>Status</th>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {store.list.map((r, i) => {
                const st = statusOf(i);
                const isLive = i === liveIdx;
                const newer = liveIdx >= 0 && i < liveIdx;
                const verb = newer ? "Restored" : "Rolled back";
                const hasData = snaps.includes(r.version);
                return (
                  <tr key={r.version} className={isLive ? "row-live" : ""}>
                    <td><strong>{r.version}</strong></td>
                    <td>{r.scope}</td>
                    <td>{r.items}</td>
                    <td>{r.date}</td>
                    <td><span className={"badge " + st.cls}>{st.label}</span></td>
                    <td>
                      <div className="row-actions">
                        {isLive ? null : !hasData ? (
                          <span className="muted" title="This version was published before saved copies existed, or its copy was removed to save space.">
                            No saved copy
                          </span>
                        ) : confirmV === r.version ? (
                          <>
                            <button type="button" className="btn btn-danger" onClick={() => makeLive(r.version, verb)}>
                              Confirm
                            </button>
                            <button type="button" className="btn" autoFocus onClick={() => setConfirmV(null)}>Cancel</button>
                          </>
                        ) : (
                          <button type="button" className="btn" onClick={() => setConfirmV(r.version)}>
                            {newer ? "Restore" : "Roll back"}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {store.list.length === 0 ? (
                <tr>
                  <td colSpan={6} className="muted empty">No releases yet.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <p className="muted notice" style={{ margin: "14px 0 0" }}>
          Rolling back replaces the live texts, theme, features, component designs and published data with that version&apos;s copy.
          Data sets published after it become drafts (nothing is deleted). Only the last {MAX_SNAPSHOTS} versions keep a copy.
        </p>
      </div>
    </>
  );
}