"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useEscape } from "@/lib/a11y";
import { ASSISTANT_API, askAssistant, suggestionsFor, type AssistantCtx, type ChatMsg } from "@/lib/assistant";
import { useModules } from "@/lib/modules";
import { canOpen, useRole } from "@/lib/permissions";
import { SESSION_KEY, getSession } from "@/lib/session";

// Floating Admin Assistant. Rendered inside the dashboard shell only, and only while a valid admin session exists.

type Who = { email: string; name: string };

const HISTORY_KEY = "sp-admin-assistant-chat";
const MAX_LEN = 600;
const MAX_KEEP = 40;

function loadHistory(email: string): ChatMsg[] {
  try {
    const raw = sessionStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const v = JSON.parse(raw) as { owner?: string; msgs?: ChatMsg[] };
    if (v.owner !== email || !Array.isArray(v.msgs)) return [];
    return v.msgs.filter((m) => m && typeof m.text === "string" && (m.from === "user" || m.from === "bot")).slice(-MAX_KEEP);
  } catch {
    return [];
  }
}

function saveHistory(email: string, msgs: ChatMsg[]): void {
  try {
    sessionStorage.setItem(HISTORY_KEY, JSON.stringify({ owner: email, msgs: msgs.slice(-MAX_KEEP) }));
  } catch {
    /* storage blocked: history lasts until the panel closes */
  }
}

function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function Body({ text }: { text: string }) {
  const lines = text.split("\n");
  const out: ReactNode[] = [];
  let i = 0;
  let k = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (/^\d+\.\s/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s/.test(lines[i])) {
        items.push(lines[i].replace(/^\d+\.\s/, ""));
        i++;
      }
      out.push(<ol key={k++}>{items.map((x, j) => <li key={j}>{x}</li>)}</ol>);
    } else if (/^-\s/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^-\s/.test(lines[i])) {
        items.push(lines[i].replace(/^-\s/, ""));
        i++;
      }
      out.push(<ul key={k++}>{items.map((x, j) => <li key={j}>{x}</li>)}</ul>);
    } else if (line.trim() === "") {
      i++;
    } else {
      out.push(<p key={k++}>{line}</p>);
      i++;
    }
  }
  return <>{out}</>;
}

export default function AdminAssistant() {
  const pathname = usePathname();
  const role = useRole();
  const modules = useModules();
  const [who, setWho] = useState<Who | null>(null);
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [loadedFor, setLoadedFor] = useState("");
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fabRef = useRef<HTMLButtonElement>(null);
  const chatRef = useRef(0); // changes when the chat is cleared or the account changes

  // Admin-only: the assistant exists only while a valid session exists.
  const readWho = useCallback(() => {
    const s = getSession();
    setWho((prev) => {
      if (!s) return null;
      if (prev && prev.email === s.email && prev.name === s.name) return prev;
      return { email: s.email, name: s.name };
    });
  }, []);

  useEffect(() => {
    readWho();
    const timer = window.setInterval(readWho, 30000);
    function onStorage(e: StorageEvent) {
      if (e.key === SESSION_KEY) readWho();
    }
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", readWho);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", readWho);
    };
  }, [readWho]);

  const email = who?.email ?? "";

  useEffect(() => {
    chatRef.current++;
    setBusy(false);
    if (!email) {
      setOpen(false);
      setMsgs([]);
      setLoadedFor("");
      return;
    }
    setMsgs(loadHistory(email));
    setLoadedFor(email);
  }, [email]);

  useEffect(() => {
    if (email && loadedFor === email) saveHistory(email, msgs);
  }, [msgs, email, loadedFor]);

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs, busy, open]);

  useEffect(() => {
    if (open) window.setTimeout(() => inputRef.current?.focus(), 60);
  }, [open]);

  const close = useCallback(() => {
    setOpen(false);
    window.setTimeout(() => fabRef.current?.focus(), 0);
  }, []);
  useEscape(open, close);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === "/") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const send = useCallback(
    async (raw: string) => {
      const text = raw.trim().slice(0, MAX_LEN);
      if (!text || busy || !who) return;
      const userMsg: ChatMsg = { id: uid(), from: "user", text, at: Date.now() };
      const next = [...msgs, userMsg];
      setMsgs(next);
      setInput("");
      if (inputRef.current) inputRef.current.style.height = "auto";
      setBusy(true);
      const chat = chatRef.current;
      const ctx: AssistantCtx = { role, name: who.name, pathname, ready: modules.ready, isOn: modules.isOn };
      try {
        const r = await askAssistant(next, text, ctx);
        if (chat !== chatRef.current) return;
        const bot: ChatMsg = { id: uid(), from: "bot", text: r.note ? r.text + "\n\n" + r.note : r.text, links: r.links, topic: r.topic, at: Date.now() };
        setMsgs((m) => [...m, bot]);
      } catch {
        if (chat !== chatRef.current) return;
        setMsgs((m) => [...m, { id: uid(), from: "bot", text: "Sorry, I could not answer right now. Please try again in a moment.", at: Date.now() }]);
      } finally {
        if (chat === chatRef.current) setBusy(false);
      }
    },
    [busy, who, msgs, role, pathname, modules.ready, modules.isOn],
  );

  if (!who) return null;

  const ctxForChips: AssistantCtx = { role, name: who.name, pathname, ready: modules.ready, isOn: modules.isOn };
  const chips = suggestionsFor(ctxForChips);
  const first = who.name.split(" ")[0] || "there";

  return (
    <div className="sp-ai" data-viewer-ok>
      {open ? (
        <section className="sp-ai-panel" role="dialog" aria-label="Admin assistant" data-viewer-ok>
          <header className="sp-ai-head">
            <span className="sp-ai-avatar" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12z" />
              </svg>
            </span>
            <div className="sp-ai-title">
              <strong>Admin Assistant</strong>
              <span className="muted">{ASSISTANT_API ? "Connected to the server" : "Built-in guide"} - {role}</span>
            </div>
            <button type="button" className="sp-ai-iconbtn" onClick={() => { chatRef.current++; setBusy(false); setMsgs([]); }} aria-label="Clear chat" title="Clear chat" disabled={msgs.length === 0}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />
              </svg>
            </button>
            <button type="button" className="sp-ai-iconbtn" onClick={close} aria-label="Close assistant" title="Close">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </header>

          <div className="sp-ai-log" ref={logRef} role="log" aria-live="polite" aria-label="Chat history">
            {msgs.length === 0 ? (
              <div className="sp-ai-welcome">
                <p><strong>Hi {first}!</strong> Ask me how anything in this admin works, or what to do next.</p>
                <div className="sp-ai-chips">
                  {chips.map((c) => (
                    <button key={c} type="button" className="sp-ai-chip" onClick={() => void send(c)}>{c}</button>
                  ))}
                </div>
              </div>
            ) : null}
            {msgs.map((m) => (
              <div key={m.id} className={"sp-ai-row " + (m.from === "user" ? "is-user" : "is-bot")}>
                <div className="sp-ai-bubble">
                  <Body text={m.text} />
                  {m.from === "bot" ? (
                    <button type="button" className="sp-ai-copy" data-viewer-ok onClick={(e) => {
                      const b = e.currentTarget;
                      navigator.clipboard?.writeText(m.text).then(() => { b.textContent = "Copied"; window.setTimeout(() => { b.textContent = "Copy"; }, 1500); }).catch(() => {});
                    }}>Copy</button>
                  ) : null}
                  {m.links && m.links.length > 0 ? (
                    <div className="sp-ai-links">
                      {m.links.filter((l) => canOpen(role, l.href)).map((l) => (
                        <Link
                          key={l.href + l.label}
                          href={l.href}
                          className="sp-ai-link"
                          onClick={() => {
                            if (window.matchMedia("(max-width: 900px)").matches) setOpen(false);
                          }}
                        >
                          {l.label}
                        </Link>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            ))}
            {!busy && msgs.length > 0 && msgs[msgs.length - 1].from === "bot" ? (
              <div className="sp-ai-chips">
                {chips.filter((c) => !msgs.some((m) => m.from === "user" && m.text === c)).slice(0, 3).map((c) => (
                  <button key={c} type="button" className="sp-ai-chip" onClick={() => void send(c)}>{c}</button>
                ))}
              </div>
            ) : null}
            {busy ? (
              <div className="sp-ai-row is-bot" aria-label="Assistant is typing">
                <div className="sp-ai-bubble sp-ai-typing"><span /><span /><span /></div>
              </div>
            ) : null}
          </div>

          <div className="sp-ai-foot">
            <div className="sp-ai-inputrow">
              <textarea
                ref={inputRef}
                className="sp-ai-input"
                rows={1}
                maxLength={MAX_LEN}
                value={input}
                placeholder="Ask about this admin..."
                aria-label="Message"
                onChange={(e) => {
                  setInput(e.target.value);
                  e.target.style.height = "auto";
                  e.target.style.height = Math.min(e.target.scrollHeight, 110) + "px";
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void send(input);
                  }
                }}
              />
              <button type="button" className="sp-ai-send" onClick={() => void send(input)} disabled={busy || input.trim() === ""} aria-label="Send message">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 2L11 13M22 2l-7 20-4-9-9-4z" />
                </svg>
              </button>
            </div>
            <p className="sp-ai-note muted">Answers follow your role. Never type passwords or keys here.</p>
          </div>
        </section>
      ) : (
        <button ref={fabRef} type="button" className="sp-ai-fab" onClick={() => setOpen(true)} aria-label="Open admin assistant" title="Admin Assistant (Ctrl + /)" data-viewer-ok>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12z" />
          </svg>
        </button>
      )}
    </div>
  );
}