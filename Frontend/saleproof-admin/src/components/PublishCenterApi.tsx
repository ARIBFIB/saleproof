"use client";

// Publish Center on the real backend (NEXT_PUBLIC_AUTH_MODE=api). Same look as PublishCenter (demo mode, saved in the browser),
// but the waiting list, Publish, Discard and Release history come from /publish. A rollback puts an older copy live again;
// a draft that is waiting is kept.

import Link from "next/link";
import { useState } from "react";
import ConfirmDialog from "@/components/ConfirmDialog";
import Icon from "@/components/Icon";
import MiniStat from "@/components/MiniStat";
import { useToast } from "@/components/Toast";
import { useEscape } from "@/lib/a11y";
import { HISTORY_LIMIT, historyPath, liveIds, scopeIcon, scopeLabel, type HistoryItem } from "@/lib/contentApi";
import { keys, useApiMutation, useApiQuery } from "@/lib/queries";
import { errorText } from "@/lib/usersApi";

type Waiting = { id: string; title: string; meta: string };
type PendingRes = { items: Waiting[]; count: number };
type HistoryRes = { items: HistoryItem[] };

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export default function PublishCenterApi() {
  const toast = useToast();
  const [ask, setAsk] = useState(false);
  const [askPublish, setAskPublish] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  useEscape(confirmId !== null, () => setConfirmId(null));

  const pending = useApiQuery<PendingRes>(keys.publish.pending, "/publish/pending", { staleTime: 5_000 });
  const history = useApiQuery<HistoryRes>(keys.publish.history, historyPath(), { staleTime: 5_000 });

  const refresh = [keys.publish.all, keys.content];
  const publish = useApiMutation<{ published: string[] }, void>("POST", "/publish", { invalidate: refresh, toBody: () => undefined });
  const discard = useApiMutation<{ discarded: string[] }, void>("POST", "/publish/discard", { invalidate: refresh, toBody: () => undefined });
  const rollback = useApiMutation<{ key: string; restored: string }, { id: string }>("POST", (b) => "/publish/history/" + b.id + "/rollback", {
    invalidate: refresh,
    toBody: () => undefined,
  });
  const busy = publish.isPending || discard.isPending || rollback.isPending;

  const items = pending.data?.items ?? [];
  const rows = history.data?.items ?? [];
  const liveSet = liveIds(rows);

  async function doPublish() {
    try {
      const res = await publish.mutateAsync();
      toast.success(res.published.length + (res.published.length === 1 ? " change group is" : " change groups are") + " now live.");
    } catch (err) {
      toast.error(errorText(err, "Could not publish."));
    }
  }

  async function doDiscard() {
    try {
      const res = await discard.mutateAsync();
      toast.success(res.discarded.length > 0 ? "Drafts discarded." : "Nothing was discarded.");
    } catch (err) {
      toast.error(errorText(err, "Could not discard the drafts."));
    }
  }

  async function doRollback(it: HistoryItem) {
    setConfirmId(null);
    try {
      await rollback.mutateAsync({ id: it.id });
      toast.success(scopeLabel(it.key) + ": the older version is live again. Your saved drafts were kept.");
    } catch (err) {
      toast.error(errorText(err, "Could not roll back."));
    }
  }

  return (
    <>
      <div className="berry-top">
        <div className="stat-card stat-purple">
          <span className="stat-icon"><Icon name="globe" size={22} /></span>
          <div className="stat-value">{rows[0] ? when(rows[0].at) : "-"}</div>
          <div className="stat-label">Last published</div>
          {rows[0] ? (
            <div className="stat-delta">
              <Icon name="check" size={14} /> {scopeLabel(rows[0].key)}
            </div>
          ) : null}
        </div>
        <MiniStat label="Pending changes" value={pending.data ? String(pending.data.count) : "-"} icon="clock" variant="plain" tone="light" />
        <MiniStat label={"Recent releases (last " + HISTORY_LIMIT + ")"} value={history.data ? String(rows.length) : "-"} icon="upload" variant="plain" tone="dark" />
      </div>

      <div className="dash-row">
        <div className="card">
          <div className="card-head">
            <h3>Pending changes</h3>
            <span className="muted">{pending.data ? pending.data.count : 0} waiting</span>
          </div>

          {pending.isPending ? (
            <p className="muted notice">Loading...</p>
          ) : pending.isError ? (
            <p role="alert" className="form-error">
              {errorText(pending.error, "Could not load the waiting list.")}{" "}
              <button type="button" className="btn" onClick={() => pending.refetch()}>Try again</button>
            </p>
          ) : items.length === 0 ? (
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
                {items.map((p) => (
                  <li key={p.id}>
                    <span className="act-icon"><Icon name={scopeIcon(p.id)} size={18} /></span>
                    <div className="act-body">
                      <strong>{p.title}</strong>
                      <span className="muted">{p.meta}</span>
                    </div>
                    <span className="badge badge-draft">Draft</span>
                  </li>
                ))}
              </ul>

              <div className="pub-actions">
                <button type="button" className="btn btn-primary" disabled={busy} onClick={() => setAskPublish(true)}>
                  <Icon name="upload" size={18} /> Publish changes
                </button>
                <button type="button" className="btn" disabled={busy} onClick={() => setAsk(true)}>Discard all</button>
                <ConfirmDialog
                  open={ask}
                  danger
                  title="Discard all drafts?"
                  message="All saved drafts will be removed. This cannot be undone."
                  confirmLabel="Discard all"
                  onCancel={() => setAsk(false)}
                  onConfirm={() => {
                    setAsk(false);
                    void doDiscard();
                  }}
                />
                <ConfirmDialog
                  open={askPublish}
                  title="Publish these changes?"
                  message={items.length + (items.length === 1 ? " change group goes" : " change groups go") + " live on the client site. You can roll back afterwards from Release history."}
                  confirmLabel="Publish now"
                  onCancel={() => setAskPublish(false)}
                  onConfirm={() => {
                    setAskPublish(false);
                    void doPublish();
                  }}
                />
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
              <span>Sends the drafts live and keeps a copy of each new live version.</span>
            </li>
            <li>
              <strong>Roll back</strong>
              <span>Puts an older copy live again. Your drafts stay as they are.</span>
            </li>
          </ol>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-head">
          <h3>Release history</h3>
          <span className="muted">{rows.length} versions</span>
        </div>
        <div className="table-wrap">
          <table className="table" aria-busy={history.isFetching}>
            <thead>
              <tr>
                <th>Content</th>
                <th>Published by</th>
                <th>Date</th>
                <th>Status</th>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const isLive = liveSet.has(r.id);
                return (
                  <tr key={r.id} className={isLive ? "row-live" : ""}>
                    <td><strong>{scopeLabel(r.key)}</strong></td>
                    <td>{r.by}</td>
                    <td>{when(r.at)}</td>
                    <td><span className={"badge " + (isLive ? "badge-live" : "badge-muted")}>{isLive ? "Live" : "Previous"}</span></td>
                    <td>
                      <div className="row-actions">
                        {isLive ? null : confirmId === r.id ? (
                          <>
                            <button type="button" className="btn btn-danger" disabled={busy} onClick={() => void doRollback(r)}>Confirm</button>
                            <button type="button" className="btn" autoFocus onClick={() => setConfirmId(null)}>Cancel</button>
                          </>
                        ) : (
                          <button type="button" className="btn" disabled={busy} onClick={() => setConfirmId(r.id)}>Roll back</button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {history.isPending ? (
                <tr><td colSpan={5} className="muted empty">Loading...</td></tr>
              ) : history.isError ? (
                <tr>
                  <td colSpan={5} className="empty">
                    <span role="alert" className="form-error">{errorText(history.error, "Could not load the release history.")}</span>{" "}
                    <button type="button" className="btn" onClick={() => history.refetch()}>Try again</button>
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={5} className="muted empty">No releases yet.</td></tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <p className="muted notice" style={{ margin: "14px 0 0" }}>
          Rolling back puts the older copy of that content live again. A draft that is waiting is kept.
        </p>
      </div>
    </>
  );
}