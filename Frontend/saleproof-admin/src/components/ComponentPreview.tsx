"use client";

import { useEffect, useRef, useState } from "react";
import { buildPreview } from "@/lib/previewHtml";
import type { PFile } from "@/lib/componentParser";
import { btn, row } from "@/lib/componentUi";

type Log = { level: string; text: string; t: string };
type Size = "full" | "tablet" | "mobile";

const COLORS: Record<string, string> = {
  error: "#ff6b6b",
  warn: "#f5c542",
  info: "#8ab4ff",
  hint: "#7ee0a1",
  log: "#d0d6e0",
};

const WIDTHS: Record<Size, string> = { full: "100%", tablet: "768px", mobile: "390px" };

function hint(t: string): string | null {
  if (/Failed to fetch dynamically imported module|Failed to fetch|NetworkError/i.test(t))
    return "Hint: check your internet / the CDN (esm.sh), or the package name may be wrong.";
  if (/does not provide an export named/i.test(t))
    return "Hint: the imported name is not exported by that file. Is the full code of that file included in the paste?";
  if (/Not available in preview/i.test(t))
    return "Hint: this local file was not in the prompt. Include its file in the same paste.";
  if (/Compile error|Unexpected token/i.test(t))
    return "Hint: the code looks broken. Was the whole paste copied? You can fix it by hand in the code below.";
  if (/Cannot read properties of undefined|is not a function|is not defined/i.test(t))
    return "Hint: a package or helper was not found, or an export name is wrong.";
  if (/SecurityError|localStorage|sessionStorage/i.test(t))
    return "Hint: browser storage is blocked inside the preview sandbox.";
  return null;
}

export default function ComponentPreview({
  source,
  demo,
  fileName,
  files,
  runKey,
  height = 520,
}: {
  source: string;
  demo: string;
  fileName: string;
  files?: PFile[];
  runKey: number;
  height?: number;
}) {
  const [html, setHtml] = useState("");
  const [logs, setLogs] = useState<Log[]>([]);
  const [dark, setDark] = useState(true);
  const [size, setSize] = useState<Size>("full");
  const [busy, setBusy] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const rendered = useRef(false);
  const htmlRef = useRef("");
  const [frameKey, setFrameKey] = useState(0);
  const timer = useRef<number | null>(null);

  const push = (level: string, text: string) =>
    setLogs((l) => [...l.slice(-199), { level, text, t: new Date().toLocaleTimeString() }]);

  const pushErr = (text: string) => {
    push("error", text);
    const h = hint(text);
    if (h) push("hint", h);
  };

  useEffect(() => {
    if (!source.trim()) {
      setHtml("");
      return;
    }
    let dead = false;
    rendered.current = false;
    setBusy(true);
    setLogs([]);
    buildPreview({ source, demo, fileName, files, dark })
      .then((r) => {
        if (dead) return;
        r.warnings.forEach((w) => push("warn", w));
        push("info", "Compiled OK. Loading packages from the CDN...");
        htmlRef.current = r.html;
        setHtml(r.html);
        setFrameKey((k) => k + 1);
        timer.current = window.setTimeout(() => {
          if (!rendered.current) {
            push("warn", "More than 45 seconds passed and the preview has not rendered. Your internet may be slow, or a package is not loading.");
          }
        }, 45000);
      })
      .catch((e) => {
        if (dead) return;
        setHtml("");
        pushErr(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (!dead) setBusy(false);
      });
    return () => {
      dead = true;
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runKey, dark]);

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      const d = e.data as { sp?: string; level?: string; text?: string } | null;
      if (!d || d.sp !== "preview") return;
      const text = d.text || "";
      if (/Preview rendered/i.test(text)) rendered.current = true;
      if (d.level === "error") pushErr(text);
      else push(d.level || "log", text);
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, []);

  // The preview page (public/preview-frame.html) has its own CSP. It waits for this message and then shows the HTML.
  const sendHtml = () => {
    frame.current?.contentWindow?.postMessage({ sp: "render", html: htmlRef.current }, "*");
  };

  const sizeBtn = (s: Size, text: string) => (
    <button type="button" style={{ ...btn, opacity: size === s ? 1 : 0.6 }} onClick={() => setSize(s)}>
      {text}
    </button>
  );

  return (
    <div>
      <div style={{ ...row, marginBottom: 8 }}>
        <strong style={{ marginRight: 8 }}>Preview</strong>
        <button type="button" style={{ ...btn, opacity: dark ? 1 : 0.6 }} onClick={() => setDark(true)}>
          Dark
        </button>
        <button type="button" style={{ ...btn, opacity: dark ? 0.6 : 1 }} onClick={() => setDark(false)}>
          Light
        </button>
        <span style={{ width: 8 }} />
        {sizeBtn("full", "Desktop")}
        {sizeBtn("tablet", "Tablet")}
        {sizeBtn("mobile", "Mobile")}
        {busy && <span style={{ fontSize: 12, opacity: 0.7 }}>compiling...</span>}
      </div>

      <div
        style={{
          border: "1px solid rgba(128,128,128,.4)",
          borderRadius: 10,
          overflow: "auto",
          resize: "vertical",
          height,
          minHeight: 200,
          background: "rgba(128,128,128,.12)",
        }}
      >
        {html ? (
          <iframe
            key={frameKey}
            ref={frame}
            title="Component preview"
            sandbox="allow-scripts" referrerPolicy="no-referrer"
            src="/preview-frame.html"
            onLoad={sendHtml}
            style={{
              width: WIDTHS[size],
              maxWidth: "100%",
              height: "100%",
              border: 0,
              display: "block",
              margin: "0 auto",
              background: "#fff",
            }}
          />
        ) : (
          <div style={{ padding: 24, color: "#666", fontSize: 14 }}>
            The preview will appear here. Paste a component, or check the terminal below for compile errors.
          </div>
        )}
      </div>

      <div style={{ marginTop: 10 }}>
        <div style={{ ...row, marginBottom: 4 }}>
          <strong style={{ fontSize: 13 }}>Terminal</strong>
          <button type="button" style={{ ...btn, padding: "2px 10px", fontSize: 12 }} onClick={() => setLogs([])}>
            Clear
          </button>
        </div>
        <div
          style={{
            background: "#0b0f17",
            borderRadius: 8,
            padding: 10,
            maxHeight: 220,
            overflow: "auto",
            fontFamily: "ui-monospace, Menlo, Consolas, monospace",
            fontSize: 12,
            lineHeight: 1.5,
          }}
        >
          {logs.length === 0 && <div style={{ color: "#6b7385" }}>(no messages)</div>}
          {logs.map((l, i) => (
            <div key={i} style={{ color: COLORS[l.level] || COLORS.log, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
              <span style={{ color: "#6b7385" }}>{l.t} </span>[{l.level}] {l.text}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}