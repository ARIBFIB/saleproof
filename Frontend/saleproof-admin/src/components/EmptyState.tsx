import type { ReactNode } from "react";

type Props = { title: string; description?: string; action?: ReactNode };

export default function EmptyState({ title, description, action }: Props) {
  return (
    <div style={{ textAlign: "center", padding: "40px 16px", opacity: 0.85 }}>
      <div style={{ fontSize: 16, fontWeight: 600 }}>{title}</div>
      {description && <div style={{ fontSize: 14, marginTop: 6, opacity: 0.75 }}>{description}</div>}
      {action && <div style={{ marginTop: 14 }}>{action}</div>}
    </div>
  );
}