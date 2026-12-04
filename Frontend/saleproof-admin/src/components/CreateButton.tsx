"use client";

import { useEffect, useRef, useState } from "react";
import type { ButtonHTMLAttributes, CSSProperties, MouseEvent, ReactNode } from "react";

// Create Menu button (change34). Press it: it opens into a small menu. Esc, the X, or a click outside closes it.
// All the looks are in src/lib/buttonCss.ts. The client site needs this file too (same as GlowCore.tsx).
// Pressing a choice closes the menu and calls onPick(label) if you pass it.

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & { children: ReactNode; onPick?: (label: string) => void };

const ITEMS = [
  { label: "Project", d: "M4 20q-.825 0-1.412-.587T2 18V6q0-.825.588-1.412T4 4h5.175q.4 0 .763.15t.637.425L12 6h8q.825 0 1.413.588T22 8v10q0 .825-.587 1.413T20 20zm0-2h16V8h-8.825l-2-2H4zm0 0V6z" },
  { label: "Notebook", d: "M5 19h9v-4q0-.425.288-.712T15 14h4V5H5zm0 2q-.825 0-1.412-.587T3 19V5q0-.825.588-1.412T5 3h14q.825 0 1.413.588T21 5v9.175q0 .4-.15.763t-.425.637l-4.85 4.85q-.275.275-.637.425t-.763.15zm6-7H8q-.425 0-.712-.288T7 13t.288-.712T8 12h3q.425 0 .713.288T12 13t-.288.713T11 14m5-4H8q-.425 0-.712-.288T7 9t.288-.712T8 8h8q.425 0 .713.288T17 9t-.288.713T16 10M5 19V5z" },
  { label: "Notes", d: "M9 9v11h7v-3q0-.425.288-.712T17 16h3V9zM7 20V8.975q0-.825.6-1.4T9.025 7H20q.825 0 1.413.587T22 9v7.175q0 .4-.15.763t-.425.637l-3.85 3.85q-.275.275-.638.425t-.762.15H9q-.825 0-1.412-.587T7 20M2.025 6.25q-.15-.825.325-1.487t1.3-.813L14.5 2.025q.8-.15 1.45.338t.85 1.287l.175.775q.125.5-.15.8t-.65.35t-.712-.137T15 4.75L14.825 4L4 5.925l1.5 8.6q.075.425-.15.762t-.65.413t-.75-.162t-.4-.663z" },
  { label: "Goal", d: "M11 19v-3.1q-1.225-.275-2.187-1.037T7.4 12.95q-1.875-.225-3.137-1.637T3 8V7q0-.825.588-1.412T5 5h2q0-.825.588-1.412T9 3h6q.825 0 1.413.588T17 5h2q.825 0 1.413.588T21 7v1q0 1.9-1.263 3.313T16.6 12.95q-.45 1.15-1.412 1.913T13 15.9V19h3q.425 0 .713.288T17 20t-.288.713T16 21H8q-.425 0-.712-.288T7 20t.288-.712T8 19zm-4-8.2V7H5v1q0 .95.55 1.713T7 10.8m5 3.2q1.25 0 2.125-.875T15 11V5H9v6q0 1.25.875 2.125T12 14m5-3.2q.9-.325 1.45-1.088T19 8V7h-2zm-5-1.3" },
  { label: "Milestone", d: "M7 13v8q0 .425-.288.713T6 22t-.712-.288T5 21V4q0-.425.288-.712T6 3h13.525q.275 0 .488.125t.337.325t.162.438t-.062.487L19 8l1.45 3.625q.1.25.063.488t-.163.437t-.337.325t-.488.125zm0-2h11.05l-.9-2.25Q17 8.4 17 8t.15-.75l.9-2.25H7zm0 0V5z" },
  { label: "Event", d: "M5 22q-.825 0-1.412-.587T3 20V6q0-.825.588-1.412T5 4h1V3q0-.425.288-.712T7 2t.713.288T8 3v1h8V3q0-.425.288-.712T17 2t.713.288T18 3v1h1q.825 0 1.413.588T21 6v14q0 .825-.587 1.413T19 22zm0-2h14V10H5zM5 8h14V6H5zm0 0V6z" },
];

function Corners() {
  return (
    <>
      <span className="spb-cr-c spb-cr-c1" aria-hidden="true" />
      <span className="spb-cr-c spb-cr-c2" aria-hidden="true" />
      <span className="spb-cr-c spb-cr-c3" aria-hidden="true" />
      <span className="spb-cr-c spb-cr-c4" aria-hidden="true" />
    </>
  );
}

function XIcon() {
  return (
    <svg width="1em" height="1em" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path d="M10.546 1.354L1.354 10.546" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" />
      <path d="M10.546 10.546L1.354 1.354" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" />
    </svg>
  );
}

export default function CreateButton({ className, children, type = "button", disabled, onClick, onPick, ...rest }: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);
  const trigRef = useRef<HTMLButtonElement>(null);
  const title = typeof children === "string" ? children : "Create new";

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        trigRef.current?.focus({ preventScroll: true });
      }
    };
    const down = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", down);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", down);
    };
  }, [open]);

  const toggle = (e: MouseEvent<HTMLButtonElement>) => {
    setOpen(true);
    onClick?.(e);
  };

  const pick = (label: string) => {
    setOpen(false);
    onPick?.(label);
    trigRef.current?.focus({ preventScroll: true });
  };

  return (
    <span ref={rootRef} className={className} data-open={open ? "true" : "false"}>
      <button ref={trigRef} type={type} className="spb-cr-trig" disabled={disabled} aria-haspopup="true" aria-expanded={open} onClick={toggle} {...rest}>
        <Corners />
        <span>{title}</span>
        <span className="spb-cr-x">
          <XIcon />
        </span>
      </button>

      <span className="spb-cr-panel" role="menu" aria-label={title}>
        <Corners />
        <span className="spb-cr-head">
          <span className="spb-cr-title">{title}</span>
          <button type="button" className="spb-cr-close" aria-label="Close" tabIndex={open ? 0 : -1} onClick={() => setOpen(false)}>
            <XIcon />
          </button>
        </span>
        <span className="spb-cr-grid">
          {ITEMS.map((it, i) => (
            <button key={it.label} type="button" role="menuitem" className="spb-cr-cell" tabIndex={open ? 0 : -1} style={{ "--i": i } as CSSProperties} onClick={() => pick(it.label)}>
              <svg className="spb-cr-ic" viewBox="0 0 24 24" aria-hidden="true">
                <path d={it.d} />
              </svg>
              <span className="spb-cr-lbl">{it.label}</span>
            </button>
          ))}
        </span>
      </span>
    </span>
  );
}