"use client";

import { useEffect, useState } from "react";
import ComponentPreview from "@/components/ComponentPreview";
import { parseComponentText } from "@/lib/componentParser";
import type { PFile } from "@/lib/componentParser";
import { buildPreview } from "@/lib/previewHtml";
import {
  listComponents,
  newId,
  saveComponent,
  type ComponentCategory,
  type ComponentRecord,
  type ComponentStatus,
} from "@/lib/componentStore";
import { box, btn, btnPrimary, input, label, mono, row } from "@/lib/componentUi";

const CATS: ComponentCategory[] = ["Background", "Border", "Button", "Other"];

export default function AddComponent({
  editing,
  onSaved,
  onCancelEdit,
  onChanged,
}: {
  editing: ComponentRecord | null;
  onSaved: () => void;
  onCancelEdit: () => void;
  onChanged: () => void;
}) {
  const [raw, setRaw] = useState("");
  const [fileName, setFileName] = useState("component.tsx");
  const [source, setSource] = useState("");
  const [demo, setDemo] = useState("");
  const [files, setFiles] = useState<PFile[]>([]);
  const [packages, setPackages] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState<ComponentCategory>("Other");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<ComponentStatus>("draft");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [runKey, setRunKey] = useState(0);
  const [autoSave, setAutoSave] = useState(true);
  useEffect(() => {
    try {
      if (localStorage.getItem("sp-auto-add") === "0") setAutoSave(false);
    } catch {}
  }, []);
  const [recId, setRecId] = useState<string | null>(null);
  const [createdAt, setCreatedAt] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    if (editing) {
      setRaw("");
      setFileName(editing.fileName);
      setSource(editing.source);
      setDemo(editing.demo);
      setFiles(editing.files ?? []);
      setPackages(editing.packages.join(", "));
      setName(editing.name);
      setCategory(editing.category);
      setDescription(editing.description);
      setStatus(editing.status);
      setRecId(editing.id);
      setCreatedAt(editing.createdAt);
      setWarnings([]);
      setMsg(null);
      setRunKey((k) => k + 1);
    }
  }, [editing]);

  function reset() {
    setRaw("");
    setFileName("component.tsx");
    setSource("");
    setDemo("");
    setFiles([]);
    setPackages("");
    setName("");
    setCategory("Other");
    setDescription("");
    setStatus("draft");
    setWarnings([]);
    setRecId(null);
    setCreatedAt(null);
    setRunKey((k) => k + 1);
  }

  async function handleText(text: string) {
    if (!text.trim()) {
      setMsg({ type: "err", text: "Paste the component text first." });
      return;
    }
    const r = parseComponentText(text);
    setFileName(r.fileName);
    setSource(r.source);
    setDemo(r.demo);
    setFiles(r.files);
    setPackages(r.packages.join(", "));
    setName(r.suggestedName);
    setCategory(r.suggestedCategory);
    setDescription("");
    setStatus("draft");
    setWarnings(r.warnings);
    setRecId(null);
    setCreatedAt(null);
    setRunKey((k) => k + 1);

    if (!autoSave) {
      setMsg(null);
      return;
    }
    if (!r.source.trim() || !r.demo.trim()) {
      setMsg({ type: "err", text: "Auto-add skipped: the component or demo code was not found. Fix it by hand below." });
      return;
    }
    try {
      await buildPreview({ source: r.source, demo: r.demo, fileName: r.fileName, files: r.files, dark: true });
    } catch (e) {
      setMsg({ type: "err", text: "Auto-add skipped (compile error): " + (e instanceof Error ? e.message : String(e)) });
      return;
    }
    try {
      const all = await listComponents();
      const ex = all.find((x) => x.fileName === r.fileName && x.source === r.source);
      const same = all.filter((x) => x.fileName === r.fileName).length;
      const freshName = same > 0 ? r.suggestedName + " (" + (same + 1) + ")" : r.suggestedName;
      const now = new Date().toISOString();
      const rec: ComponentRecord = {
        id: ex?.id ?? newId(),
        name: ex?.name ?? freshName,
        category: ex?.category ?? r.suggestedCategory,
        description: ex?.description ?? "",
        fileName: r.fileName,
        source: r.source,
        demo: r.demo,
        files: r.files,
        packages: r.packages,
        status: ex?.status ?? "draft",
        createdAt: ex?.createdAt ?? now,
        updatedAt: now,
      };
      await saveComponent(rec);
      setRecId(rec.id);
      setCreatedAt(rec.createdAt);
      setName(rec.name);
      setCategory(rec.category);
      setDescription(rec.description);
      setStatus(rec.status);
      setMsg({ type: "ok", text: (ex ? "Updated: " : "Added: ") + rec.name + " (draft). You can see it in the Library tab." });
      onChanged();
    } catch (e) {
      setMsg({ type: "err", text: "Auto-add could not save: " + (e instanceof Error ? e.message : String(e)) });
    }
  }

  async function onSave() {
    if (!name.trim()) return setMsg({ type: "err", text: "Enter a component name." });
    if (!source.trim()) return setMsg({ type: "err", text: "The component code is empty." });
    if (!demo.trim()) return setMsg({ type: "err", text: "The demo code is empty." });
    const now = new Date().toISOString();
    const rec: ComponentRecord = {
      id: recId ?? newId(),
      name: name.trim(),
      category,
      description: description.trim(),
      fileName: fileName.trim() || "component.tsx",
      source,
      demo,
      files,
      packages: packages.split(",").map((s) => s.trim()).filter(Boolean),
      status,
      createdAt: createdAt ?? now,
      updatedAt: now,
    };
    try {
      await saveComponent(rec);
      setMsg({ type: "ok", text: "Saved: " + rec.name });
      if (!editing) reset();
      onSaved();
    } catch (e) {
      setMsg({ type: "err", text: "Could not save: " + (e instanceof Error ? e.message : String(e)) });
    }
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      {editing ? (
        <div style={{ ...box, ...row, justifyContent: "space-between" }}>
          <span>
            Edit mode: <strong>{editing.name}</strong>
          </span>
          <button type="button" style={btn} onClick={onCancelEdit}>
            Cancel edit
          </button>
        </div>
      ) : (
        <div style={box}>
          <label style={label} htmlFor="sp-raw">
            Paste the full prompt / code you copied from 21st.dev
          </label>
          <textarea
            id="sp-raw"
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            onPaste={(e) => {
              const text = e.clipboardData.getData("text");
              e.preventDefault();
              setRaw(text);
              handleText(text);
            }}
            placeholder="Paste here: it is parsed and previewed (and auto-added) right away..."
            rows={8}
            style={mono}
          />
          <div style={{ ...row, marginTop: 8 }}>
            <button type="button" style={btnPrimary} onClick={() => handleText(raw)}>
              Parse &amp; Preview
            </button>
            <button type="button" style={btn} onClick={reset}>
              Clear
            </button>
            <label style={{ fontSize: 13, display: "flex", gap: 6, alignItems: "center", cursor: "pointer" }}>
              <input type="checkbox" checked={autoSave} onChange={(e) => {
                setAutoSave(e.target.checked);
                try {
                  localStorage.setItem("sp-auto-add", e.target.checked ? "1" : "0");
                } catch {}
              }} />
              Add automatically on paste (as draft)
            </label>
          </div>
        </div>
      )}

      {msg && (
        <div style={{ ...box, borderColor: msg.type === "ok" ? "#2fb344" : "#e5484d", color: msg.type === "ok" ? "#2fb344" : "#e5484d", fontSize: 14 }}>
          {msg.text}
        </div>
      )}

      {warnings.length > 0 && (
        <div style={{ ...box, borderColor: "#f5c542" }}>
          {warnings.map((w, i) => (
            <div key={i} style={{ fontSize: 13 }}>
              &#9888; {w}
            </div>
          ))}
        </div>
      )}

      <div style={box}>
        <ComponentPreview source={source} demo={demo} fileName={fileName} files={files} runKey={runKey} />
      </div>

      <div style={box}>
        <div style={{ ...row, justifyContent: "space-between", marginBottom: 10 }}>
          <strong>Parsed code (you can edit it by hand)</strong>
          <button type="button" style={btnPrimary} onClick={() => setRunKey((k) => k + 1)}>
            Run preview
          </button>
        </div>
        <div style={{ display: "grid", gap: 12 }}>
          <div>
            <label style={label}>File name</label>
            <input style={input} value={fileName} onChange={(e) => setFileName(e.target.value)} />
          </div>
          <div>
            <label style={label}>Component code ({fileName})</label>
            <textarea style={mono} rows={12} value={source} onChange={(e) => setSource(e.target.value)} spellCheck={false} />
          </div>
          <div>
            <label style={label}>demo.tsx</label>
            <textarea style={mono} rows={8} value={demo} onChange={(e) => setDemo(e.target.value)} spellCheck={false} />
          </div>
          {files.length > 0 && (
            <details>
              <summary style={{ cursor: "pointer", fontSize: 13 }}>Extra files ({files.length})</summary>
              <div style={{ display: "grid", gap: 10, marginTop: 8 }}>
                {files.map((f, i) => (
                  <div key={f.name + i}>
                    <label style={label}>{f.name}</label>
                    <textarea
                      style={mono}
                      rows={6}
                      value={f.code}
                      spellCheck={false}
                      onChange={(e) => setFiles((arr) => arr.map((x, j) => (j === i ? { ...x, code: e.target.value } : x)))}
                    />
                  </div>
                ))}
              </div>
            </details>
          )}
          <div>
            <label style={label}>npm packages (comma separated)</label>
            <input style={input} value={packages} onChange={(e) => setPackages(e.target.value)} />
          </div>
        </div>
      </div>

      <div style={box}>
        <strong>Save / Update</strong>
        <div style={{ display: "grid", gap: 12, marginTop: 10 }}>
          <div>
            <label style={label}>Name</label>
            <input style={input} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div>
              <label style={label}>Category</label>
              <select style={input} value={category} onChange={(e) => setCategory(e.target.value as ComponentCategory)}>
                {CATS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label style={label}>Status</label>
              <select style={input} value={status} onChange={(e) => setStatus(e.target.value as ComponentStatus)}>
                <option value="draft">draft</option>
                <option value="published">published</option>
              </select>
            </div>
          </div>
          <div>
            <label style={label}>Description</label>
            <textarea style={input} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div style={row}>
            <button type="button" style={btnPrimary} onClick={onSave}>
              {recId ? "Update component" : "Save component"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}