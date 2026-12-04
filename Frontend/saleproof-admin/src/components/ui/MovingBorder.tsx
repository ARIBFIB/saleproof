"use client";

// A soft light that travels around the edge of its content. Plain CSS (no gsap / Tailwind).
import * as React from "react";

export type MovingBorderProps = {
  children: React.ReactNode;
  borderWidth?: number;
  gradientWidth?: number;
  radius?: number;
  duration?: number;
  colors?: string[];
  background?: string;
  style?: React.CSSProperties;
};

const CSS =
  "@keyframes spb-orbit{to{offset-distance:100%}}" +
  "@media (prefers-reduced-motion:reduce){.spb-mb-dot{animation:none!important}}";

export function MovingBorder({
  children,
  borderWidth = 2,
  gradientWidth = 80,
  radius = 14,
  duration = 3,
  colors = ["#355bd2"],
  background = "var(--card, #fff)",
  style,
}: MovingBorderProps) {
  const name = "spb-mbc-" + React.useId().replace(/[^a-zA-Z0-9]/g, "");
  const list = colors.length ? colors : ["#355bd2"];
  const frames = [...list, list[0]].map((c, i) => `${(i / list.length) * 100}%{color:${c}}`).join("");
  return (
    <div style={{ position: "relative", overflow: "hidden", padding: borderWidth, borderRadius: radius + borderWidth, ...style }}>
      <style>{CSS + `@keyframes ${name}{${frames}}`}</style>
      <div
        className="spb-mb-dot"
        aria-hidden="true"
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: gradientWidth,
          height: gradientWidth,
          pointerEvents: "none",
          color: list[0],
          background: "radial-gradient(circle, currentColor 0%, transparent 70%)",
          offsetPath: `rect(0 100% 100% 0 round ${radius}px)`,
          offsetRotate: "0deg",
          animation: `spb-orbit ${duration}s linear infinite, ${name} ${duration}s linear infinite`,
        }}
      />
      <div style={{ position: "relative", zIndex: 1, height: "100%", borderRadius: radius, background }}>{children}</div>
    </div>
  );
}

export default MovingBorder;
