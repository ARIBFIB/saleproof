"use client";

import { useEffect, useRef, useState } from "react";
import { WELCOME, runCommand, type Line } from "@/lib/terminal";

const EXAMPLES = ["help", "stats", "list shops", "pending", 'shop add "New Shop" city Lahore', "feature off downloads", "publish"];

export default function Terminal() {
  const [lines, setLines] = useState<Line[]>(WELCOME);
  const [value, setValue] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [pos, setPos] = useState(-1);
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [lines]);

  async function submit() {
    const cmd = value.trim();
    if (!cmd || busy) return;
    setValue("");
    setPos(-1);
    setHistory((h) => [cmd, ...h].slice(0, 50));
    const low = cmd.toLowerCase();
    if (low === "clear" || low === "cls") {
      setLines([]);
      return;
    }
    setLines((l) => [...l, { kind: "cmd", text: cmd }]);
    setBusy(true);
    let res: Line[];
    try {
      res = await runCommand(cmd);
    } catch {
      res = [{ kind: "err", text: "Something went wrong while running that command." }];
    }
    setLines((l) => [...l, ...res]);
    setBusy(false);
    inputRef.current?.focus();
  }

  function onKey(ev: React.KeyboardEvent<HTMLInputElement>) {
    if (ev.key === "Enter") {
      ev.preventDefault();
      void submit();
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      const n = Math.min(pos + 1, history.length - 1);
      if (n >= 0) {
        setPos(n);
        setValue(history[n]);
      }
    } else if (ev.key === "ArrowDown") {
      ev.preventDefault();
      const n = pos - 1;
      setPos(n);
      setValue(n >= 0 ? history[n] : "");
    }
  }

  return (
    <div className="card">
      <div className="term-box" onClick={() => inputRef.current?.focus()}>
        {lines.map((l, i) => (
          <div key={i} className={"term-line term-" + l.kind}>
            {l.kind === "cmd" ? "> " : ""}{l.text}
          </div>
        ))}
        <div className="term-row">
          <span className="term-prompt">saleproof&gt;</span>
          <input
            ref={inputRef}
            className="term-input"
            value={value}
            disabled={busy}
            onChange={(ev) => setValue(ev.target.value)}
            onKeyDown={onKey}
            aria-label="Terminal command"
            spellCheck={false}
            autoComplete="off"
            autoFocus
          />
        </div>
        <div ref={endRef} />
      </div>
      <div className="term-examples">
        <span className="muted">Examples (click to fill):</span>
        {EXAMPLES.map((e) => (
          <button key={e} type="button" className="btn" onClick={() => { setValue(e); inputRef.current?.focus(); }}>
            {e}
          </button>
        ))}
      </div>
    </div>
  );
}