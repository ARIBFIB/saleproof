"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { canOpen, permsReady, useRole } from "@/lib/permissions";
import ModuleOffCard from "@/components/ModuleOffCard";
import { moduleOfPath, useModules } from "@/lib/modules";

// Buttons and fields a Viewer may still use: tabs, search, close / cancel, preview, paging, export.
// To allow one more control, add data-viewer-ok to it.
const SAFE_WORDS = /^(close|cancel|next|prev|previous|back|preview|view|show|hide|filter|sort|page|export|download|copy|search|clear (search|filters?))/i;

function isSafe(el: Element): boolean {
  if (el.closest("[data-viewer-ok]")) return true;
  if (el.closest(".tabs, .tab")) return true;
  if (el instanceof HTMLInputElement && el.type === "search") return true;
  const text = (el.getAttribute("aria-label") ?? el.getAttribute("placeholder") ?? el.textContent ?? "").trim();
  return SAFE_WORDS.test(text);
}

function lock(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>("button, input, select, textarea").forEach((el) => {
    if (el.hasAttribute("disabled") || isSafe(el)) return;
    el.setAttribute("disabled", "");
    el.setAttribute("data-ro", "1");
    if (!el.hasAttribute("title")) el.setAttribute("title", "View-only: your role cannot change this");
  });
}

export default function AccessGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const role = useRole();
  const ref = useRef<HTMLDivElement>(null);
  const readOnly = role === "Viewer";
  const modules = useModules();
  const gated = moduleOfPath(pathname);
  const gate = modules.pathState(pathname);

  useEffect(() => {
    if (!readOnly) return;
    const root = ref.current;
    if (!root) return;

    let queued = false;
    function schedule() {
      if (queued) return;
      queued = true;
      window.requestAnimationFrame(() => {
        queued = false;
        if (ref.current) lock(ref.current);
      });
    }
    function stopDrop(e: Event) {
      e.preventDefault();
      e.stopPropagation();
    }
    function stopClick(e: Event) {
      const t = e.target;
      if (!(t instanceof Element)) return;
      const b = t.closest('[role="button"]');
      if (b && !isSafe(b)) {
        e.preventDefault();
        e.stopPropagation();
      }
    }

    lock(root);
    const mo = new MutationObserver(schedule);
    mo.observe(root, { childList: true, subtree: true });
    root.addEventListener("drop", stopDrop, true);
    root.addEventListener("dragover", stopDrop, true);
    root.addEventListener("click", stopClick, true);
    return () => {
      mo.disconnect();
      root.removeEventListener("drop", stopDrop, true);
      root.removeEventListener("dragover", stopDrop, true);
      root.removeEventListener("click", stopClick, true);
    };
  }, [readOnly, pathname, gate]);

  // An Editor or Viewer waits for the page rules, so a blocked page never flashes open.
  if (role !== "Owner" && pathname !== "/" && !permsReady()) return null;

  if (!canOpen(role, pathname)) {
    return (
      <div className="card access-denied">
        <h2>Access restricted</h2>
        <p className="muted">Your role ({role}) cannot open this page. Ask an Owner if you need access.</p>
        <Link href="/" className="btn btn-primary">Back to Overview</Link>
      </div>
    );
  }

  if (gated && gate !== "on") {
    if (gate === "loading") return null;
    return <ModuleOffCard item={gated} canEnable={role === "Owner"} />;
  }

  return (
    <>
      {readOnly ? (
        <p className="readonly-banner" role="status">
          View-only access: the Viewer role can look at the content pages but cannot make changes.
        </p>
      ) : null}
      <div ref={ref} className={"access-root" + (readOnly ? " is-readonly" : "")}>
        {children}
      </div>
    </>
  );
}