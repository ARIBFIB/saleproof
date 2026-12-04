"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { AnimationEvent, ButtonHTMLAttributes, CSSProperties, MouseEvent, ReactNode } from "react";

// Gulp button (change33). Press: the lid lifts and the letters drop into the bin one by one,
// the pill folds into a disc, a ring draws while the action runs, then the pill opens again.
// State: idle > eat > furl > pending > done > return > idle. All the looks are in src/lib/buttonCss.ts.
// If onClick returns a promise, the ring waits for it. Otherwise it waits "latency" ms.
// The client site needs this file too (same as GlowCore.tsx).

type GState = "idle" | "eat" | "furl" | "pending" | "done" | "return";
type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & { children: ReactNode; latency?: number };

const MIN_TURN = 520;
const T = { fly0: 380, gap: 100, fly: 480, p: 260, furl: 440, done: 660 };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const BIN = "M14.5 17H33.5L31.6 38.2A3 3 0 0 1 28.6 41H19.4A3 3 0 0 1 16.4 38.2Z";

export default function GulpButton({ className, children, type = "button", disabled, onClick, latency = 560, ...rest }: Props) {
  const rawId = useId();
  const clipId = "spb-gp-clip-" + rawId.replace(/[^a-zA-Z0-9_-]/g, "");

  const [state, setState] = useState<GState>("idle");
  const [level, setLevel] = useState(0);

  const rootRef = useRef<HTMLSpanElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const seatRef = useRef<HTMLSpanElement>(null);
  const charRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const stateRef = useRef<GState>("idle");
  const landedRef = useRef(0);
  const allInRef = useRef<(() => void) | null>(null);
  const aliveRef = useRef(true);

  const label = typeof children === "string" ? children : "Delete";
  const chars = Array.from(label);

  const go = (next: GState) => {
    stateRef.current = next;
    setState(next);
  };

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  // --w is the real width of the pill. The folding geometry is CSS that reads it.
  useEffect(() => {
    const btn = btnRef.current;
    const root = rootRef.current;
    if (!btn || !root || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      if (stateRef.current === "idle") root.style.setProperty("--w", btn.getBoundingClientRect().width + "px");
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(btn);
    return () => ro.disconnect();
  }, [label]);

  // Aim every letter at the mouth of the bin.
  const aim = () => {
    const seat = seatRef.current;
    if (!seat) return;
    const s = seat.getBoundingClientRect();
    const mx = s.left + s.width * 0.63;
    const my = s.top + s.height * 0.36;
    charRefs.current.forEach((ch) => {
      if (!ch) return;
      const r = ch.getBoundingClientRect();
      ch.style.setProperty("--dx", (mx - (r.left + r.width / 2)).toFixed(1));
      ch.style.setProperty("--dy", (my - (r.top + r.height / 2)).toFixed(1));
    });
  };

  // Each landed letter ends its own animation. The level in the bin is the count.
  const onLand = (e: AnimationEvent<HTMLSpanElement>) => {
    if (stateRef.current !== "eat" || e.animationName !== "spb-gp-fly") return;
    landedRef.current += 1;
    setLevel(Math.min(1, landedRef.current / chars.length));
    if (landedRef.current >= chars.length) allInRef.current?.();
  };

  const press = async (e: MouseEvent<HTMLButtonElement>) => {
    if (stateRef.current !== "idle" || disabled) return;
    const rm = reducedMotion();
    landedRef.current = 0;
    setLevel(0);
    aim();

    // The action starts with the press. The eating is what the button does while it waits.
    const out: unknown = onClick?.(e);
    const request = Promise.resolve(out ?? sleep(latency)).then(() => true, () => true);

    go("eat");
    const eatMs = T.fly0 + chars.length * T.gap + T.fly;
    await new Promise<void>((r) => {
      allInRef.current = r;
      window.setTimeout(r, rm ? 40 : eatMs + 240);
    });
    allInRef.current = null;
    if (!aliveRef.current) return;
    setLevel(1);
    await sleep(rm ? 0 : T.p);

    go("furl");
    await sleep(rm ? 0 : T.furl);

    go("pending");
    const t0 = performance.now();
    await request;
    await sleep(Math.max(0, (rm ? 0 : MIN_TURN) - (performance.now() - t0)));
    if (!aliveRef.current) return;

    go("done");
    setLevel(0);
    await sleep(rm ? 0 : T.done);

    go("return");
    await sleep(rm ? 0 : T.furl);
    if (aliveRef.current) go("idle");
  };

  const busy = state !== "idle";

  return (
    <span ref={rootRef} className={className} data-state={state} data-disabled={disabled ? "true" : "false"} style={{ "--gp-p": level } as CSSProperties}>
      <span className="spb-gp-body">
        <span className="spb-gp-shade spb-gp-shade--pill" aria-hidden="true" />
        <span className="spb-gp-shade spb-gp-shade--disc" aria-hidden="true" />
        <span className="spb-gp-face" aria-hidden="true" />

        <button ref={btnRef} type={type} className="spb-gp-btn" disabled={disabled} aria-busy={busy || undefined} onClick={press} {...rest}>
          <span ref={seatRef} className="spb-gp-seat" aria-hidden="true">
            <svg className="spb-gp-icon" viewBox="0 0 48 48" focusable="false">
              <g className="spb-gp-can">
                <clipPath id={clipId}>
                  <path d={BIN} />
                </clipPath>
                <g clipPath={"url(#" + clipId + ")"}>
                  <path className="spb-gp-fill" d="M-14 0Q-2 -4 10 0T34 0T58 0V64H-14Z" />
                </g>
                <path d={BIN} />
                <g className="spb-gp-lid">
                  <path d="M11.5 13H36.5" />
                  <path d="M19.5 13a4.5 4.5 0 0 1 9 0" />
                </g>
              </g>
            </svg>
          </span>
          <span className="spb-gp-label" aria-hidden="true" onAnimationEnd={onLand}>
            {chars.map((c, i) => (
              <span
                key={i + "-" + c}
                ref={(el) => {
                  charRefs.current[i] = el;
                }}
                className="spb-gp-ch"
                style={{ "--i": i } as CSSProperties}
              >
                <span className="spb-gp-g">{c === " " ? "\u00a0" : c}</span>
              </span>
            ))}
          </span>
          <span className="spb-gp-sr">{label}</span>
        </button>

        <svg className="spb-gp-ring" viewBox="0 0 48 48" focusable="false" aria-hidden="true">
          <circle cx="24" cy="24" r="22" pathLength={100} />
        </svg>
      </span>
    </span>
  );
}