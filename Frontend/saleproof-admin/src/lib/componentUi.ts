import type { CSSProperties } from "react";

// Shared styles for Add Component and the Library.
// They use the admin theme variables (globals.css), so light and dark mode both match the rest of the admin.
// Only longhand border properties are used (borderWidth / borderStyle / borderColor),
// so React never sees a mix of shorthand and longhand.

export const box: CSSProperties = {
  borderWidth: 1,
  borderStyle: "solid",
  borderColor: "var(--border)",
  borderRadius: "var(--radius)",
  padding: 16,
  background: "var(--surface)",
};
export const input: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  padding: "9px 12px",
  borderRadius: 10,
  borderWidth: 1,
  borderStyle: "solid",
  borderColor: "var(--border)",
  background: "var(--bg)",
  color: "var(--text)",
  font: "inherit",
};
export const mono: CSSProperties = {
  ...input,
  fontFamily: "ui-monospace, Menlo, Consolas, monospace",
  fontSize: 12,
  lineHeight: 1.5,
};
export const btn: CSSProperties = {
  padding: "9px 16px",
  borderRadius: 8,
  borderWidth: 1,
  borderStyle: "solid",
  borderColor: "var(--border)",
  background: "var(--surface)",
  color: "var(--text-2)",
  cursor: "pointer",
  font: "inherit",
};
export const btnPrimary: CSSProperties = {
  ...btn,
  background: "var(--secondary)",
  borderColor: "var(--secondary)",
  color: "var(--on-secondary)",
};
export const btnDanger: CSSProperties = { ...btn, borderColor: "rgba(229, 57, 53, .45)", color: "#e53935" };
export const label: CSSProperties = { display: "block", fontSize: 13, color: "var(--muted)", marginBottom: 4 };
export const row: CSSProperties = { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" };