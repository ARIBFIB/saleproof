"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import { useEscape } from "@/lib/a11y";
import Header from "@/components/Header";
import Breadcrumbs from "@/components/Breadcrumbs";
import AccessGate from "@/components/AccessGate";
import AdminAssistant from "@/components/AdminAssistant";

const KEY = "sp-admin-nav-collapsed";

export default function AppShell({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(KEY) === "1");
    } catch {
      /* storage unavailable: keep default */
    }
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const closeMobile = useCallback(() => setMobileOpen(false), []);

  useEscape(mobileOpen, closeMobile);

  const toggle = useCallback(() => {
    if (window.matchMedia("(max-width: 900px)").matches) {
      setMobileOpen((o) => !o);
      return;
    }
    setCollapsed((c) => {
      const next = !c;
      try {
        localStorage.setItem(KEY, next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  return (
    <div className={"app" + (collapsed ? " is-collapsed" : "")}>
      <a href="#main-content" className="skip-link">Skip to content</a>
      <Sidebar collapsed={collapsed} mobileOpen={mobileOpen} onClose={closeMobile} />
      <div className="main">
        <Header onToggle={toggle} />
        <main id="main-content" tabIndex={-1} className="content">
          <Breadcrumbs />
          <AccessGate>{children}</AccessGate>
        </main>
      </div>
      <AdminAssistant />
    </div>
  );
}