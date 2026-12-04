"use client";

import { memo } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Icon from "@/components/Icon";
import { NAV_GROUPS, isActive } from "@/lib/nav";
import { canOpen, useRole } from "@/lib/permissions";
import { useModules } from "@/lib/modules";
import { draftsLabel, usePendingCount } from "@/lib/pending";

type Props = { collapsed: boolean; mobileOpen: boolean; onClose: () => void };

function Sidebar({ collapsed, mobileOpen, onClose }: Props) {
  const pathname = usePathname();
  const pending = usePendingCount();
  const role = useRole();
  const modules = useModules();
  return (
    <>
      <div className={"overlay" + (mobileOpen ? " show" : "")} onClick={onClose} aria-hidden="true" />
      <aside className={"sidebar" + (collapsed ? " collapsed" : "") + (mobileOpen ? " open" : "")}>
        <div className="brand">
          <span className="brand-mark">S</span>
          <span className="brand-text">Sale<span>Proof</span></span>
        </div>
        <nav className="nav" aria-label="Main">
          {NAV_GROUPS.filter((group) => group.items.some((i) => i.sidebar !== false && canOpen(role, i.href) && modules.pathState(i.href) === "on")).map((group) => (
            <div key={group.caption} className="nav-group">
              <div className="nav-caption">{group.caption}</div>
              {group.items.filter((item) => item.sidebar !== false && canOpen(role, item.href) && modules.pathState(item.href) === "on").map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  title={item.label}
                  onClick={onClose}
                  aria-current={isActive(item.href, pathname) ? "page" : undefined}
                  className={"nav-link" + (isActive(item.href, pathname) ? " active" : "")}
                >
                  <Icon name={item.icon} />
                  <span className="nav-label">{item.label}</span>
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="side-card">
          <strong>{draftsLabel(pending)}</strong>
          <p>Review your changes and publish them to the client site.</p>
          <Link href="/publish-center" onClick={onClose} className="btn btn-primary">
            Open Publish Center
          </Link>
        </div>
      </aside>
    </>
  );
}

export default memo(Sidebar);