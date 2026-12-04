"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

type ToastKind = "success" | "error" | "info";
type ToastItem = { id: number; kind: ToastKind; message: string; leaving?: boolean };
type ToastApi = {
  show: (message: string, kind?: ToastKind) => void;
  success: (message: string) => void;
  error: (message: string) => void;
};

const ToastContext = createContext<ToastApi | null>(null);

const COLORS: Record<ToastKind, string> = {
  success: "#15803d",
  error: "#b91c1c",
  info: "#1d4ed8",
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    // fade + space collapse run together, then remove
    setItems((prev) => prev.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    setTimeout(() => {
      setItems((prev) => prev.filter((t) => t.id !== id));
    }, 160);
  }, []);

  const show = useCallback(
    (message: string, kind: ToastKind = "info") => {
      const id = Date.now() + Math.random();
      setItems((prev) => [...prev, { id, kind, message }]);
      // errors stay until the user dismisses them (WCAG 2.2.2)
      if (kind !== "error") setTimeout(() => dismiss(id), 3800);
    },
    [dismiss]
  );

  const api = useMemo<ToastApi>(
    () => ({
      show,
      success: (m: string) => show(m, "success"),
      error: (m: string) => show(m, "error"),
    }),
    [show]
  );

  const renderToast = (t: ToastItem) => (
    <div key={t.id} className={t.leaving ? "sp-toast-wrap leaving" : "sp-toast-wrap"}>
      <div className="sp-toast-clip">
        <div
          className={t.leaving ? "sp-toast sp-toast-out" : "sp-toast"}
          style={{
            background: COLORS[t.kind],
            color: "#fff",
            padding: "10px 14px",
            borderRadius: 8,
            fontSize: 14,
            border: "1px solid transparent",
            boxShadow: "0 4px 12px rgba(0,0,0,0.25)",
            maxWidth: 320,
            marginBottom: 8,
            display: "flex",
            alignItems: "flex-start",
            gap: 10,
          }}
        >
          <span style={{ flex: 1 }}>{t.message}</span>
          {t.kind === "error" && (
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label="Dismiss notification"
              className="sp-press"
              style={{
                minWidth: 28,
                minHeight: 28,
                background: "transparent",
                border: "1px solid rgba(255,255,255,0.7)",
                borderRadius: 6,
                color: "#fff",
                cursor: "pointer",
                lineHeight: 1,
              }}
            >
              <span aria-hidden="true">&times;</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      {/* Both live regions stay mounted (empty) so screen readers announce new toasts reliably */}
      <div
        style={{
          position: "fixed",
          right: 16,
          bottom: 16,
          display: "flex",
          flexDirection: "column",
          zIndex: 9999,
        }}
      >
        <div role="status" aria-live="polite" aria-atomic="false">
          {items.filter((t) => t.kind !== "error").map(renderToast)}
        </div>
        <div role="alert" aria-atomic="false">
          {items.filter((t) => t.kind === "error").map(renderToast)}
        </div>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx;
}