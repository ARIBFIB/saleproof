"use client";

// Media Library on the real backend (NEXT_PUBLIC_AUTH_MODE=api). Same look as MediaLibrary (demo mode, saved in the
// browser), but the list, search, paging, upload and delete all go to /media, and the files live on the server.
// Pictures need the sign-in header, so they are read as a Blob and shown from a temporary browser link.

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import Icon from "@/components/Icon";
import MiniStat from "@/components/MiniStat";
import { useEscape } from "@/lib/a11y";
import { apiBlob, apiUpload } from "@/lib/apiFiles";
import { MAX_BYTES, extOf, formatSize, tone, type Media } from "@/lib/media";
import { MEDIA_PAGE_SIZE, mediaFilePath, mediaKeys, mediaPath, mediaThumbPath, mediaUploadHeaders, uploadProblem, type MediaTab } from "@/lib/mediaApi";
import { useApiMutation, useApiQuery } from "@/lib/queries";
import { useAutoDismiss } from "@/lib/useAutoDismiss";
import { useDebounce } from "@/lib/useDebounce";
import { errorText } from "@/lib/usersApi";

const TABS: MediaTab[] = ["All", "Images", "Documents", "Other"];

type ListRes = {
  items: Media[];
  page: number;
  limit: number;
  total: number;
  pages: number;
  stats: { total: number; images: number; docs: number; other: number; bytes: number };
  maxBytes: number;
};

// Reads one stored picture and gives a temporary link for <img>. The link is released when the picture goes away.
function useFileUrl(path: string, on: boolean): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!on) return;
    let alive = true;
    let made: string | null = null;
    apiBlob(path)
      .then((b) => {
        if (!alive) return;
        made = URL.createObjectURL(b);
        setUrl(made);
      })
      .catch(() => {
        /* the placeholder stays */
      });
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [path, on]);
  return url;
}

// key={m.id} where it is used, so a new file always starts clean.
function Thumb({ m, full = false }: { m: Media; full?: boolean }) {
  const url = useFileUrl(full ? mediaFilePath(m.id) : mediaThumbPath(m), m.kind === "image");
  if (m.kind === "image" && url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt={m.name} className="media-img" loading="lazy" decoding="async" />;
  }
  return (
    <div className="media-ph" style={{ background: tone(m.name) }}>
      <Icon name={m.kind === "image" ? "image" : m.kind === "doc" ? "type" : "layout"} size={26} />
      <span>{extOf(m.name)}</span>
    </div>
  );
}

export default function MediaLibraryApi() {
  const qc = useQueryClient();
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<MediaTab>("All");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  useEscape(confirmDel, () => setConfirmDel(false));
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState("");
  useAutoDismiss(msg, setMsg);

  const search = useDebounce(query.trim(), 300);
  useEffect(() => setPage(1), [search, tab]);

  const list = useApiQuery<ListRes>(mediaKeys.list(page, search, tab), mediaPath(page, search, tab), { keepPrevious: true, staleTime: 10_000 });
  const remove = useApiMutation<void, { id: string }>("DELETE", (b) => "/media/" + b.id, { invalidate: [mediaKeys.all] });

  const rows = list.data?.items ?? [];
  const stats = list.data?.stats;
  const maxBytes = list.data?.maxBytes ?? MAX_BYTES;
  const current = rows.find((m) => m.id === selected) ?? null;

  // One file after the other, so the server is never flooded. A file the server refuses does not stop the others.
  async function addFiles(files: FileList | null) {
    if (!files || files.length === 0 || uploading) return;
    setUploading(true);
    setMsg("");
    let added = 0;
    let firstId: string | null = null;
    const skipped: string[] = [];
    try {
      for (const f of Array.from(files)) {
        const problem = uploadProblem(f, maxBytes);
        if (problem) {
          skipped.push(problem);
          continue;
        }
        try {
          const res = await apiUpload<{ media: Media }>("POST", "/media", f, mediaUploadHeaders(f.name, f.type));
          added += 1;
          if (!firstId) firstId = res.media.id;
        } catch (e) {
          skipped.push(f.name + " (" + errorText(e, "could not be uploaded") + ")");
        }
      }
      await qc.invalidateQueries({ queryKey: mediaKeys.all });
    } finally {
      setUploading(false);
    }
    if (firstId) {
      setSelected(firstId);
      setConfirmDel(false);
    }
    const parts: string[] = [];
    if (added > 0) parts.push(added + " file" + (added === 1 ? "" : "s") + " uploaded.");
    if (skipped.length > 0) parts.push("Skipped: " + skipped.join(", ") + ".");
    setMsg(parts.join(" "));
  }

  async function removeFile(m: Media) {
    try {
      await remove.mutateAsync({ id: m.id });
      setSelected(null);
      setConfirmDel(false);
      setMsg(m.name + " deleted.");
    } catch (e) {
      setMsg(errorText(e, "Could not delete this file."));
    }
  }

  async function download(m: Media) {
    try {
      const url = URL.createObjectURL(await apiBlob(mediaFilePath(m.id)));
      const a = document.createElement("a");
      a.href = url;
      a.download = m.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) {
      setMsg(errorText(e, "Could not download this file."));
    }
  }

  return (
    <>
      <div className="berry-top">
        <div className="stat-card stat-purple">
          <span className="stat-icon">
            <Icon name="image" size={22} />
          </span>
          <div className="stat-value">{stats ? stats.total : "-"}</div>
          <div className="stat-label">Total files</div>
        </div>
        <MiniStat label="Images" value={stats ? String(stats.images) : "-"} icon="image" variant="plain" tone="light" />
        <MiniStat label="Storage used" value={stats ? formatSize(stats.bytes) : "-"} icon="database" variant="plain" tone="dark" />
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
              void addFiles(ev.dataTransfer.files);
            }}
          >
            <Icon name="upload" size={26} />
            <strong>{uploading ? "Uploading..." : "Drop files here or click to browse"}</strong>
            <span className="muted">
              Images, PDF, documents or any file, up to {Math.round(maxBytes / (1024 * 1024))} MB each. Installers (.exe, .apk, .ipa) go in App Downloads.
            </span>
            <input
              type="file"
              multiple
              disabled={uploading}
              className="sr-only"
              onChange={(ev) => {
                void addFiles(ev.target.files);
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

          {msg ? (
            <p role="status" className="muted notice">
              {msg}
            </p>
          ) : null}

          {list.isPending ? (
            <p className="muted empty">Loading files...</p>
          ) : list.isError ? (
            <p className="muted empty" role="alert">
              {errorText(list.error, "Could not load the files.")}
            </p>
          ) : rows.length === 0 ? (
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
                  <div className="media-thumb">
                    <Thumb key={m.id} m={m} />
                  </div>
                  <span className="media-name">{m.name}</span>
                  <span className="media-meta">{formatSize(m.size)}</span>
                </button>
              ))}
            </div>
          )}

          {list.data && list.data.pages > 1 ? (
            <div className="pub-actions" style={{ justifyContent: "space-between", alignItems: "center" }}>
              <span className="muted">
                Page {list.data.page} of {list.data.pages} ({list.data.total} files, {MEDIA_PAGE_SIZE} per page)
              </span>
              <span style={{ display: "inline-flex", gap: 8 }}>
                <button type="button" className="btn" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                  Previous
                </button>
                <button type="button" className="btn" disabled={page >= list.data.pages} onClick={() => setPage((p) => p + 1)}>
                  Next
                </button>
              </span>
            </div>
          ) : null}
        </div>

        <div className="card media-side">
          <div className="card-head">
            <h3>File details</h3>
          </div>
          {current ? (
            <>
              <div className="media-preview">
                <Thumb key={current.id} m={current} full />
              </div>
              <strong className="media-fname">{current.name}</strong>
              <dl className="media-info">
                <dt>Type</dt>
                <dd>
                  {extOf(current.name)} {current.kind === "image" ? "image" : current.kind === "doc" ? "document" : "file"}
                </dd>
                <dt>Size</dt>
                <dd>{formatSize(current.size)}</dd>
                <dt>Uploaded</dt>
                <dd>{current.date}</dd>
              </dl>
              <div className="pub-actions">
                {confirmDel ? (
                  <>
                    <button type="button" className="btn btn-danger" disabled={remove.isPending} onClick={() => void removeFile(current)}>
                      Delete file
                    </button>
                    <button type="button" className="btn" autoFocus onClick={() => setConfirmDel(false)}>
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" className="btn" onClick={() => void download(current)}>
                      Download
                    </button>
                    <button type="button" className="btn" onClick={() => setConfirmDel(true)}>
                      Delete
                    </button>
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
