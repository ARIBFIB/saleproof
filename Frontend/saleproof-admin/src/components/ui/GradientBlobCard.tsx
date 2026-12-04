"use client";

// A gradient blob moving behind a frosted card. Plain CSS (no Tailwind).
import * as React from "react";

type Props = {
  children?: React.ReactNode;
  color?: string;
  inset?: number;
  size?: number;
  radius?: number;
  duration?: number;
};

const CSS =
  "@keyframes spb-blob{0%,100%{transform:translate(-100%,-100%)}25%{transform:translate(0,-100%)}50%{transform:translate(0,0)}75%{transform:translate(-100%,0)}}" +
  "@media (prefers-reduced-motion:reduce){.spb-blob{animation:none!important}}";

export default function GradientBlobCard({ children, color = "#ec4899", inset = 5, size = 150, radius = 14, duration = 5 }: Props) {
  return (
    <div style={{ position: "relative", overflow: "hidden", borderRadius: radius, padding: inset, isolation: "isolate" }}>
      <style>{CSS}</style>
      <div
        className="spb-blob"
        aria-hidden="true"
        style={{
          position: "absolute",
          top: "50%",
          left: "50%",
          width: size,
          height: size,
          borderRadius: "50%",
          filter: "blur(12px)",
          background: `linear-gradient(to right, ${color}, #ef4444, #eab308)`,
          animation: `spb-blob ${duration}s linear infinite`,
        }}
      />
      <div
        style={{
          position: "relative",
          zIndex: 1,
          borderRadius: Math.max(0, radius - 4),
          background: "color-mix(in srgb, var(--card, #fff) 92%, transparent)",
          backdropFilter: "blur(24px)",
        }}
      >
        {children}
      </div>
    </div>
  );
}
