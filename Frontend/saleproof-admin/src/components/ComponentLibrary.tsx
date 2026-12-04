"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import ComponentPreview from "@/components/ComponentPreview";
import ConfirmDialog from "@/components/ConfirmDialog";
import {
  deleteComponent,
  exportAll,
  importAll,
  listComponents,
  newId,
  saveComponent,
  type ComponentRecord,
} from "@/lib/componentStore";
import { box, btn, btnDanger, input, row } from "@/lib/componentUi";

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "component";
}

export default function ComponentLibrary({
  reloadKey,
  onEdit,
}: {
  reloadKey: number;
  onEdit: (r: ComponentRecord) => void;
}) {
  const [items, setItems] = useState<ComponentRecord[]>([]);
  const [cat, setCat] = useState("All");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("newest");
  const [openId, setOpenId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [delTarget, setDelTarget] = useState<ComponentRecord | null>(null);

  const ok = (text: string) => setMsg({ type: "ok", text });
  const fail = (e: unknown) => setMsg({ type: "err", text: e instanceof Error ? e.message : String(e) });

  const load = useCallback(async () => {
    try {
      setItems(await listComponents());
    } catch (e) {
      fail(e);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, reloadKey]);

  async function onDelete(r: ComponentRecord) {
    try {
      await deleteComponent(r.id);
      if (openId === r.id) setOpenId(null);
      await load();
    } catch (e) {
      fail(e);
    }
  }

  async function toggleStatus(r: ComponentRecord) {
    try {
      await saveComponent({
        ...r,
        status: r.status === "published" ? "draft" : "published",
        updatedAt: new Date().toISOString(),
      });
      await load();
    } catch (e) {
      fail(e);
    }
  }

  async function onDuplicate(r: ComponentRecord) {
    try {
      const now = new Date().toISOString();
      await saveComponent({ ...r, id: newId(), name: r.name + " (copy)", status: "draft", createdAt: now, updatedAt: now });
      ok("Duplicate created: " + r.name + " (copy)");
      await load();
    } catch (e) {
      fail(e);
    }
  }

  async function onCopy(r: ComponentRecord) {
    try {
      await navigator.clipboard.writeText(r.source);
      ok("Component code copied: " + r.name);
    } catch {
      setMsg({ type: "err", text: "Clipboard access was denied. Open Edit and copy the code from there." });
    }
  }

  function onExportOne(r: ComponentRecord) {
    const json = JSON.stringify(
      { app: "saleproof-components", version: 1, exportedAt: new Date().toISOString(), components: [r] },
      null,
      2
    );
    download("component-" + slug(r.name) + ".json", json);
    ok("Downloaded: " + r.name);
  }

  async function onExport() {
    try {
      download("saleproof-components-" + new Date().toISOString().slice(0, 10) + ".json", await exportAll());
      ok("Full backup downloaded.");
    } catch (e) {
      fail(e);
    }
  }

  async function onImport(file: File | undefined) {
    if (!file) return;
    try {
      const n = await importAll(await file.text());
      ok(n + " component(s) imported.");
      await load();
    } catch (e) {
      fail(e);
    }
    if (fileRef.current) fileRef.current.value = "";
  }

  const shown = items
    .filter(
      (r) =>
        (cat === "All" || r.category === cat) &&
        (!q.trim() || (r.name + " " + r.description + " " + r.fileName).toLowerCase().includes(q.toLowerCase()))
    )
    .sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      if (sort === "category") return a.category.localeCompare(b.category) || a.name.localeCompare(b.name);
      return (b.updatedAt || "").localeCompare(a.updatedAt || "");
    });

  const published = items.filter((r) => r.status === "published").length;

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div style={{ ...box, ...row }}>
        <input style={{ ...input, maxWidth: 220 }} placeholder="Search..." value={q} onChange={(e) => setQ(e.target.value)} />
        <select style={{ ...input, maxWidth: 150 }} value={cat} onChange={(e) => setCat(e.target.value)}>
          {["All", "Background", "Border", "Button", "Other"].map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select style={{ ...input, maxWidth: 150 }} value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="newest">Sort: Newest</option>
          <option value="name">Sort: Name</option>
          <option value="category">Sort: Category</option>
        </select>
        <span style={{ fontSize: 12, opacity: 0.7 }}>
          {items.length} total &middot; {published} published
        </span>
        <span style={{ flex: 1 }} />
        <button type="button" style={btn} onClick={onExport}>
          Export backup
        </button>
        <button type="button" style={btn} onClick={() => fileRef.current?.click()}>
          Import backup
        </button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => onImport(e.target.files?.[0])} />
      </div>

      {msg && <div style={{ fontSize: 13, color: msg.type === "ok" ? "#2fb344" : "#e5484d" }}>{msg.text}</div>}

      {shown.length === 0 && <div style={{ ...box, opacity: 0.7 }}>No components found. Open the "Add" tab and paste a prompt from 21st.dev.</div>}

      {shown.map((r) => (
        <div key={r.id} style={box}>
          <div style={{ ...row, justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <strong>{r.name}</strong>{" "}
              <span style={{ fontSize: 12, opacity: 0.7 }}>
                {r.category} &middot; {r.status} &middot; {r.fileName}
              </span>
              {r.description && <div style={{ fontSize: 13, opacity: 0.8, marginTop: 4 }}>{r.description}</div>}
              <div style={{ fontSize: 12, opacity: 0.6, marginTop: 4 }}>
                {r.packages.length ? "Packages: " + r.packages.join(", ") + " \u00b7 " : ""}
                {r.files && r.files.length ? r.files.length + " extra file(s) \u00b7 " : ""}
                Updated {new Date(r.updatedAt).toLocaleString()}
              </div>
            </div>
            <div style={row}>
              <button type="button" style={btn} onClick={() => setOpenId(openId === r.id ? null : r.id)}>
                {openId === r.id ? "Hide preview" : "Preview"}
              </button>
              <button type="button" style={btn} onClick={() => onEdit(r)}>
                Edit
              </button>
              <button type="button" style={btn} onClick={() => onDuplicate(r)}>
                Duplicate
              </button>
              <button type="button" style={btn} onClick={() => onCopy(r)}>
                Copy code
              </button>
              <button type="button" style={btn} onClick={() => onExportOne(r)}>
                Export
              </button>
              <button type="button" style={btn} onClick={() => toggleStatus(r)}>
                {r.status === "published" ? "Make draft" : "Publish"}
              </button>
              <button type="button" style={btnDanger} onClick={() => setDelTarget(r)}>
                Delete
              </button>
            </div>
          </div>
          {openId === r.id && (
            <div style={{ marginTop: 12 }}>
              <ComponentPreview source={r.source} demo={r.demo} fileName={r.fileName} files={r.files} runKey={1} height={420} />
            </div>
          )}
        </div>
      ))}
      <ConfirmDialog
        open={delTarget !== null}
        danger
        title="Delete this component?"
        message={delTarget ? '"' + delTarget.name + '" will be removed from your library. This cannot be undone.' : undefined}
        confirmLabel="Delete"
        onCancel={() => setDelTarget(null)}
        onConfirm={() => {
          const r = delTarget;
          setDelTarget(null);
          if (r) void onDelete(r);
        }}
      />
    </div>
  );
}