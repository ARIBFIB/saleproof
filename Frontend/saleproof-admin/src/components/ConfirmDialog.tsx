"use client";

import { useEffect, useId, useRef } from "react";

type Props = {
  open: boolean;
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

// Native <dialog> + showModal(): background becomes inert, Tab stays inside,
// Escape works, and focus returns to the trigger when it closes.
export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  danger = false,
  onConfirm,
  onCancel,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      cancelRef.current?.focus(); // safe default for destructive actions
    } else if (!open && d.open) {
      d.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="sp-dialog"
      aria-labelledby={titleId}
      aria-describedby={message ? descId : undefined}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel(); // click on backdrop
      }}
      style={{
        border: "1px solid transparent",
        padding: 0,
        borderRadius: 12,
        background: "var(--surface, #fff)",
        color: "var(--text, #111)",
        width: "min(420px, 92vw)",
        boxShadow: "0 10px 30px rgba(0,0,0,0.3)",
      }}
    >
      <div style={{ padding: 20 }}>
        <h3 id={titleId} style={{ margin: 0, fontSize: 18 }}>{title}</h3>
        {message && (
          <p id={descId} style={{ margin: "10px 0 0", fontSize: 14, opacity: 0.85 }}>{message}</p>
        )}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
          <button
            ref={cancelRef}
            type="button"
            className="sp-press"
            onClick={onCancel}
            style={{ minHeight: 36, padding: "8px 14px", borderRadius: 8, border: "1px solid #9996", background: "transparent", color: "inherit", cursor: "pointer" }}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className="sp-press"
            onClick={onConfirm}
            style={{ minHeight: 36, padding: "8px 14px", borderRadius: 8, border: 0, background: danger ? "#b91c1c" : "#1d4ed8", color: "#fff", cursor: "pointer" }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}