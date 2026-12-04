"use client";

import { useState } from "react";
import type { ButtonHTMLAttributes, CSSProperties, KeyboardEvent, MouseEvent, PointerEvent, ReactNode } from "react";
import GlowButton from "@/components/GlowCore";
import GulpButton from "@/components/GulpButton";
import CreateButton from "@/components/CreateButton";
import type { ButtonDesignId, ButtonVariant } from "@/lib/buttons";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  design: ButtonDesignId;
  variant?: ButtonVariant;
  /** Theme color (hex). Only the Glow design needs it, to tint its accent style. */
  accent?: string;
  /** Join 3D only: the text that rolls in on hover. Default is the normal text. */
  hoverLabel?: string;
  /** Coupon Reveal only: the code that is shown after peeling, and the text on the underside. */
  couponCode?: string;
  backLabel?: string;
  children: ReactNode;
};

type Glow = { trigger: "always" | "hover"; duration: number; colors: [string, string] };

function glowFor(variant: ButtonVariant, accent: string): Glow {
  switch (variant) {
    case "secondary":
      return { trigger: "always", duration: 4, colors: ["#0a6cff", "#2fe0c4"] };
    case "accent":
      return { trigger: "always", duration: 5.4, colors: [accent, "#f050ff"] };
    case "danger":
      return { trigger: "always", duration: 7, colors: ["#ff4d2e", "#ffc23d"] };
    case "minimal":
      return { trigger: "hover", duration: 5.4, colors: ["#3b2cff", "#f050ff"] };
    default:
      return { trigger: "always", duration: 5.4, colors: ["#3b2cff", "#f050ff"] };
  }
}

function Arrow({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

// Flame: tells the CSS where the mouse is. No re-render, only CSS variables change.
function FlameButton({ className, children, type = "button", onMouseMove, onMouseLeave, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  const move = (e: MouseEvent<HTMLButtonElement>) => {
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    const x = e.clientX - r.left;
    const n = r.width > 0 ? x / r.width : 0.5;
    const edge = Math.pow(Math.min(1, Math.abs(n - 0.5) * 2), 1.6);
    el.style.setProperty("--fx", x + "px");
    el.style.setProperty("--fe", String(edge));
    el.style.setProperty("--fp", n >= 0.5 ? "88%" : "12%");
    onMouseMove?.(e);
  };
  const leave = (e: MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.style.setProperty("--fe", "0");
    onMouseLeave?.(e);
  };
  return (
    <button type={type} className={className} onMouseMove={move} onMouseLeave={leave} {...rest}>
      <span className="spb-fl-glow" aria-hidden="true" />
      <span className="spb-fl-clip" aria-hidden="true">
        <span className="spb-fl-b1" />
        <span className="spb-fl-b2" />
      </span>
      <span className="spb-fl-t">
        {children}
        <Arrow className="spb-fl-ar" />
      </span>
    </button>
  );
}

// Letters roll one by one. Urdu / Arabic text is NOT split (splitting would break the joined letters).
const RTL = /[\u0590-\u08FF]/;
function Chars({ text }: { text: string }) {
  const units = RTL.test(text) ? [text] : Array.from(text);
  return (
    <>
      {units.map((c, i) => (
        <span key={i} style={{ "--i": i + 1 } as CSSProperties}>
          {c === " " ? "\u00a0" : c}
        </span>
      ))}
    </>
  );
}

function JoinContent({ children, hoverLabel }: { children: ReactNode; hoverLabel?: string }) {
  const label = typeof children === "string" ? children : null;
  return (
    <>
      <svg className="spb-j-splash" viewBox="0 0 342 208" fill="none" aria-hidden="true">
        <path pathLength={100} d="M54.1054 99.7837C54.1054 99.7837 40.0984 90.7874 26.6893 97.6362C13.2802 104.485 1.5 97.6362 1.5 97.6362" />
        <path pathLength={100} d="M285.273 99.7841C285.273 99.7841 299.28 90.7879 312.689 97.6367C326.098 104.486 340.105 95.4893 340.105 95.4893" />
        <path pathLength={100} d="M281.133 64.9917C281.133 64.9917 287.96 49.8089 302.934 48.2295C317.908 46.6501 319.712 36.5272 319.712 36.5272" />
        <path pathLength={100} d="M281.133 138.984C281.133 138.984 287.96 154.167 302.934 155.746C317.908 157.326 319.712 167.449 319.712 167.449" />
        <path pathLength={100} d="M230.578 57.4476C230.578 57.4476 225.785 41.5051 236.061 30.4998C246.337 19.4945 244.686 12.9998 244.686 12.9998" />
        <path pathLength={100} d="M230.578 150.528C230.578 150.528 225.785 166.471 236.061 177.476C246.337 188.481 244.686 194.976 244.686 194.976" />
        <path pathLength={100} d="M170.392 57.0278C170.392 57.0278 173.89 42.1322 169.571 29.54C165.252 16.9478 168.751 2.05227 168.751 2.05227" />
        <path pathLength={100} d="M170.392 150.948C170.392 150.948 173.89 165.844 169.571 178.436C165.252 191.028 168.751 205.924 168.751 205.924" />
        <path pathLength={100} d="M112.609 57.4476C112.609 57.4476 117.401 41.5051 107.125 30.4998C96.8492 19.4945 98.5 12.9998 98.5 12.9998" />
        <path pathLength={100} d="M112.609 150.528C112.609 150.528 117.401 166.471 107.125 177.476C96.8492 188.481 98.5 194.976 98.5 194.976" />
        <path pathLength={100} d="M62.2941 64.9917C62.2941 64.9917 55.4671 49.8089 40.4932 48.2295C25.5194 46.6501 23.7159 36.5272 23.7159 36.5272" />
        <path pathLength={100} d="M62.2941 145.984C62.2941 145.984 55.4671 161.167 40.4932 162.746C25.5194 164.326 23.7159 174.449 23.7159 174.449" />
      </svg>
      <svg className="spb-j-path" viewBox="0 0 221 42" preserveAspectRatio="none" fill="none" aria-hidden="true">
        <path
          pathLength={100}
          vectorEffect="non-scaling-stroke"
          d="M182.674 2H203C211.837 2 219 9.16344 219 18V24C219 32.8366 211.837 40 203 40H18C9.16345 40 2 32.8366 2 24V18C2 9.16344 9.16344 2 18 2H47.8855"
        />
      </svg>
      <span className="spb-j-content">
        <span className="spb-j-txt" aria-hidden="true">
          <span className="spb-j-c spb-j-s1">{label !== null ? <Chars text={label} /> : children}</span>
          <span className="spb-j-c spb-j-s2">{label !== null ? <Chars text={hoverLabel ?? label} /> : children}</span>
        </span>
        <Arrow className="spb-j-ar" />
      </span>
    </>
  );
}

// Water Ripple: adds 3 rings where you press. Plain DOM spans, removed after the animation.
function WaterButton({ className, children, type = "button", onPointerDown, onKeyDown, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  const ripple = (el: HTMLButtonElement, x: number, y: number) => {
    const surf = el.querySelector(".spb-wt-surf");
    if (!surf) return;
    const reach = Math.hypot(Math.max(x, el.offsetWidth - x), Math.max(y, el.offsetHeight - y)) * 2;
    for (let i = 0; i < 3; i++) {
      const ring = document.createElement("span");
      ring.className = "spb-wt-ring";
      ring.style.left = x - reach / 2 + "px";
      ring.style.top = y - reach / 2 + "px";
      ring.style.width = reach + "px";
      ring.style.height = reach + "px";
      ring.style.animationDelay = i * 110 + "ms";
      ring.style.setProperty("--p", String(0.7 * Math.pow(0.6, i)));
      surf.appendChild(ring);
      window.setTimeout(() => ring.remove(), 1500);
    }
  };
  const down = (e: PointerEvent<HTMLButtonElement>) => {
    const el = e.currentTarget;
    if (e.button === 0 && !el.disabled) {
      const r = el.getBoundingClientRect();
      ripple(el, e.clientX - r.left, e.clientY - r.top);
    }
    onPointerDown?.(e);
  };
  const key = (e: KeyboardEvent<HTMLButtonElement>) => {
    const el = e.currentTarget;
    if (!e.repeat && !el.disabled && (e.key === "Enter" || e.key === " ")) ripple(el, el.offsetWidth / 2, el.offsetHeight / 2);
    onKeyDown?.(e);
  };
  return (
    <button type={type} className={className} onPointerDown={down} onKeyDown={key} {...rest}>
      <span className="spb-wt-body" aria-hidden="true">
        <span className="spb-wt-surf" />
      </span>
      <span className="spb-wt-t">{children}</span>
    </button>
  );
}

// Coupon Reveal: first press peels the sticker, next press copies the code.
function CouponButton({
  className,
  children,
  type = "button",
  couponCode = "SAVE20",
  backLabel = "Here's your coupon code!",
  onClick,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { couponCode?: string; backLabel?: string }) {
  const [peeled, setPeeled] = useState(false);
  const [copied, setCopied] = useState(false);
  const click = (e: MouseEvent<HTMLButtonElement>) => {
    if (!peeled) {
      setPeeled(true);
    } else {
      try {
        navigator.clipboard?.writeText(couponCode).catch(() => {});
      } catch {
        /* clipboard blocked: the code is still shown on the button */
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
    onClick?.(e);
  };
  const label = typeof children === "string" ? children : undefined;
  const cls = [className, peeled ? "is-peeled" : "", copied ? "is-copied" : ""].filter(Boolean).join(" ");
  return (
    <button type={type} className={cls} onClick={click} aria-label={peeled ? "Copy coupon code " + couponCode : label} {...rest}>
      <span className="spb-cp-size" aria-hidden="true">{children}</span>
      <span className="spb-cp-under" aria-hidden="true">
        <span className="spb-cp-back">{backLabel}</span>
        <span className="spb-cp-code">
          <span className="spb-cp-ok">
            <svg className="spb-cp-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
            Copied!
          </span>
          <span className="spb-cp-chip">{couponCode}</span>
          <svg className="spb-cp-ic spb-cp-copy" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <rect x="9" y="9" width="13" height="13" rx="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </svg>
        </span>
      </span>
      <span className="spb-cp-cover" aria-hidden="true"><span>{children}</span></span>
      <svg className="spb-cp-flap" viewBox="0 0 48 56" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="spb-peel" x1="36" y1="4" x2="18" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.4" />
            <stop offset="25%" stopColor="currentColor" stopOpacity="0.7" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="1" />
          </linearGradient>
        </defs>
        <path d="M 36 4 L 12 52 L 28 56 Z" fill="url(#spb-peel)" />
      </svg>
    </button>
  );
}

// Shimmer: tells the CSS where the mouse is (in steps of 5%) so the sparks follow it. Only a CSS variable changes.
function ShimmerButton({ className, children, type = "button", onMouseMove, onMouseLeave, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  const move = (e: MouseEvent<HTMLButtonElement>) => {
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    if (r.width > 0) {
      const pct = ((e.clientX - r.left) / r.width) * 100 - 50;
      el.style.setProperty("--sx", Math.round(pct / 5) * 5 + "%");
    }
    onMouseMove?.(e);
  };
  const leave = (e: MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.style.setProperty("--sx", "0%");
    onMouseLeave?.(e);
  };
  return (
    <button type={type} className={className} onMouseMove={move} onMouseLeave={leave} {...rest}>
      <span className="spb-sh-sweep" aria-hidden="true" />
      <span className="spb-sh-t">{children}</span>
      <span className="spb-sh-fx" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <span key={i} className="spb-sh-p" style={{ "--i": i } as CSSProperties}>
            <i className="spb-sh-dot" />
            <i className="spb-sh-ring" />
          </span>
        ))}
      </span>
    </button>
  );
}

// Wet Paint: where the 4 drips hang (left position, length in px, start delay in seconds).
const DRIPS = [
  { l: "10%", h: 24, d: 0.5 },
  { l: "30%", h: 20, d: 3 },
  { l: "57%", h: 10, d: 4.25 },
  { l: "85%", h: 16, d: 1.5 },
];

// One button that can wear any design. Styles come from src/lib/buttonCss.ts.
export default function DesignButton({ design, variant = "primary", accent = "#673ab7", hoverLabel, couponCode, backLabel, className, children, type = "button", ...rest }: Props) {
  const cls = ["spb", "spb-" + design, "spb-v-" + variant, className].filter(Boolean).join(" ");

  if (design === "glow") {
    const g = glowFor(variant, accent);
    return (
      <GlowButton trigger={g.trigger} duration={g.duration} colors={g.colors} type={type} className={cls} {...rest}>
        {children}
      </GlowButton>
    );
  }

  if (design === "arrow") {
    return (
      <button type={type} className={cls} {...rest}>
        <span className="spb-lbl">{children}</span>
        <span className="spb-fillbg" aria-hidden="true" />
        <span className="spb-ov" aria-hidden="true">{children}</span>
        <span className="spb-circ" aria-hidden="true">
          <Arrow className="a1" />
          <Arrow className="a2" />
        </span>
      </button>
    );
  }

  if (design === "flame") {
    return (
      <FlameButton type={type} className={cls} {...rest}>
        {children}
      </FlameButton>
    );
  }

  if (design === "liquid") {
    return (
      <button type={type} className={cls} {...rest}>
        <span className="spb-lq" aria-hidden="true" />
        <span className="spb-lq-t">{children}</span>
        <svg className="spb-lq-svg" width="0" height="0" aria-hidden="true" focusable="false">
          <defs>
            <filter id="spb-glass" x="0%" y="0%" width="100%" height="100%" colorInterpolationFilters="sRGB">
              <feTurbulence type="fractalNoise" baseFrequency="0.05 0.05" numOctaves={1} seed={1} result="turbulence" />
              <feGaussianBlur in="turbulence" stdDeviation="2" result="blurredNoise" />
              <feDisplacementMap in="SourceGraphic" in2="blurredNoise" scale="50" xChannelSelector="R" yChannelSelector="B" result="displaced" />
              <feGaussianBlur in="displaced" stdDeviation="4" result="finalBlur" />
              <feComposite in="finalBlur" in2="finalBlur" operator="over" />
            </filter>
          </defs>
        </svg>
      </button>
    );
  }

  if (design === "join") {
    const label = typeof children === "string" ? children : undefined;
    return (
      <button type={type} className={cls} aria-label={rest["aria-label"] ?? label} {...rest}>
        <JoinContent hoverLabel={hoverLabel}>{children}</JoinContent>
      </button>
    );
  }

  if (design === "water") {
    return (
      <WaterButton type={type} className={cls} {...rest}>
        {children}
      </WaterButton>
    );
  }

  if (design === "paint") {
    return (
      <button type={type} className={cls} {...rest}>
        <span className="spb-pt-t">{children}</span>
        {DRIPS.map((d) => (
          <span key={d.l} className="spb-pt-d" aria-hidden="true" style={{ "--l": d.l, "--h": d.h + "px", "--dl": d.d + "s" } as CSSProperties}>
            <i className="spb-pt-b" />
            <i className="spb-pt-r" />
            <i className="spb-pt-l" />
            <i className="spb-pt-drop" />
          </span>
        ))}
      </button>
    );
  }

  if (design === "cyber") {
    return (
      <button type={type} className={cls} {...rest}>
        <span className="spb-cy-halo" aria-hidden="true" />
        <span className="spb-cy-e spb-cy-el" aria-hidden="true" />
        <span className="spb-cy-e spb-cy-er" aria-hidden="true" />
        <span className="spb-cy-e spb-cy-et" aria-hidden="true" />
        <span className="spb-cy-e spb-cy-eb" aria-hidden="true" />
        <span className="spb-cy-tx" aria-hidden="true" />
        <span className="spb-cy-t">{children}</span>
      </button>
    );
  }

  if (design === "iso") {
    return (
      <button type={type} className={cls} {...rest}>
        <span className="spb-iso-side" aria-hidden="true" />
        <span className="spb-iso-face">{children}</span>
      </button>
    );
  }

  if (design === "gradient") {
    return (
      <button type={type} className={cls} {...rest}>
        {children}
      </button>
    );
  }

  if (design === "coupon") {
    return (
      <CouponButton type={type} className={cls} couponCode={couponCode} backLabel={backLabel} {...rest}>
        {children}
      </CouponButton>
    );
  }

  if (design === "shimmer") {
    return (
      <ShimmerButton type={type} className={cls} {...rest}>
        {children}
      </ShimmerButton>
    );
  }

  if (design === "rainbow") {
    return (
      <button type={type} className={cls} {...rest}>
        <span className="spb-rb-in">{children}</span>
      </button>
    );
  }

  if (design === "trace") {
    return (
      <button type={type} className={cls} {...rest}>
        <span className="spb-tr-t">{children}</span>
      </button>
    );
  }

  if (design === "chrome") {
    return (
      <button type={type} className={cls} {...rest}>
        <span className="spb-ch-t">{children}</span>
      </button>
    );
  }

  if (design === "gulp") {
    return (
      <GulpButton type={type} className={cls} {...rest}>
        {children}
      </GulpButton>
    );
  }

  if (design === "glare") {
    return (
      <button type={type} className={cls} {...rest}>
        <span className="spb-gl-t">{children}</span>
      </button>
    );
  }

  if (design === "create") {
    return (
      <CreateButton type={type} className={cls} {...rest}>
        {children}
      </CreateButton>
    );
  }

  const inner = design === "texture" ? <span className="spb-in">{children}</span> : design === "shiny" ? <span>{children}</span> : children;
  return (
    <button type={type} className={cls} {...rest}>
      {inner}
    </button>
  );
}