"use client";

// A small trail running along the border of its parent. Plain CSS (no framer-motion / Tailwind).
// The parent needs position: relative and a border radius.
import * as React from "react";

type BorderTrailProps = {
  size?: number;
  duration?: number;
  width?: number;
  color?: string;
  glow?: boolean;
};

const CSS =
  "@keyframes spb-trail{to{offset-distance:100%}}" +
  "@media (prefers-reduced-motion:reduce){.spb-trail{animation:none!important}}";

export function BorderTrail({ size = 60, duration = 5, width = 2, color = "#71717a", glow = false }: BorderTrailProps) {
  return (
    <div
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        borderRadius: "inherit",
        border: `${width}px solid transparent`,
        // Only the border area stays visible.
        WebkitMask: "linear-gradient(#000 0 0) padding-box, linear-gradient(#000 0 0)",
        WebkitMaskComposite: "xor",
        maskComposite: "exclude",
      }}
    >
      <style>{CSS}</style>
      <div
        className="spb-trail"
        style={{
          position: "absolute",
          width: size,
          height: size,
          background: color,
          boxShadow: glow ? `0 0 30px 15px ${color}` : undefined,
          offsetPath: `rect(0 auto auto 0 round ${size}px)`,
          animation: `spb-trail ${duration}s linear infinite`,
        }}
      />
    </div>
  );
}

export default BorderTrail;
