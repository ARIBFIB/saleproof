"use client";

import { useEffect, useState, type KeyboardEvent } from "react";
import AdminUsers from "@/components/AdminUsers";
import BackupRestore from "@/components/BackupRestore";
import BackupRestoreApi from "@/components/BackupRestoreApi";
import ChangePassword from "@/components/ChangePassword";
import ExportSiteData from "@/components/ExportSiteData";
import FeatureToggles from "@/components/FeatureToggles";
import FeatureTogglesApi from "@/components/FeatureTogglesApi";
import Integrations from "@/components/Integrations";
import IntegrationsApi from "@/components/IntegrationsApi";
import PageAccess from "@/components/PageAccess";
import SettingsModules from "@/components/SettingsModules";
import { canOpen, useRole, type AppRole } from "@/lib/permissions";

type TabId = "tools" | "features" | "team" | "integrations" | "backup" | "account";

// "path" is the page this tab used to live on. It decides who may see the tab.
const TABS: { id: TabId; label: string; desc: string; path: string }[] = [
  {
    id: "tools",
    label: "Tools",
    desc: "Turn extra admin tools on or off. Tools that are off disappear from the sidebar and your data is kept.",
    path: "/settings",
  },
  {
    id: "features",
    label: "Client features",
    desc: "Turn features on or off on the client site. Changes are saved as a draft until you publish.",
    path: "/feature-toggles",
  },
  { id: "team", label: "Team & access", desc: "Manage admin accounts, roles and which pages each role can open.", path: "/admin-users" },
  { id: "integrations", label: "Integrations", desc: "Payment, login, ads, messaging, storage and backend credentials.", path: "/integrations" },
  { id: "account", label: "My account", desc: "Change your own password. Your other devices are signed out when you do.", path: "/settings" },
  {
    id: "backup",
    label: "Backup & Export",
    desc: "Send published data to the client site, or save everything from this admin to a file and bring it back from one.",
    path: "/backup",
  },
];

function panel(id: TabId, role: AppRole) {
  if (id === "tools") return <SettingsModules />;
  if (id === "features") return process.env.NEXT_PUBLIC_AUTH_MODE === "api" ? <FeatureTogglesApi /> : <FeatureToggles />;
  if (id === "team")
    return (
      <>
        <AdminUsers />
        <PageAccess />
      </>
    );
  if (id === "integrations") return process.env.NEXT_PUBLIC_AUTH_MODE === "api" ? <IntegrationsApi /> : <Integrations />;
  if (id === "account") return <ChangePassword />;
  return (
    <>
      <ExportSiteData />
      {role === "Owner" ? <div style={{ marginTop: 16 }}>{process.env.NEXT_PUBLIC_AUTH_MODE === "api" ? <BackupRestoreApi /> : <BackupRestore />}</div> : null}
    </>
  );
}

export default function SettingsHub() {
  const role = useRole();
  const [current, setCurrent] = useState<TabId>("tools");
  const [seen, setSeen] = useState<Record<string, boolean>>({ tools: true });

  // Open the tab named in the address (?tab=team) so a link can point straight to it.
  useEffect(() => {
    const want = new URLSearchParams(window.location.search).get("tab");
    const hit = TABS.find((t) => t.id === want);
    if (hit) {
      setCurrent(hit.id);
      setSeen((s) => ({ ...s, [hit.id]: true }));
    }
  }, []);

  const allowed = TABS.filter((t) => canOpen(role, t.path) || (t.id === "backup" && canOpen(role, "/subdomain-manager")));
  const active: TabId = allowed.some((t) => t.id === current) ? current : "tools";

  function pick(id: TabId) {
    setCurrent(id);
    setSeen((s) => ({ ...s, [id]: true }));
    try {
      window.history.replaceState(null, "", id === "tools" ? "/settings" : "/settings?tab=" + id);
    } catch {
      /* the address is only a convenience */
    }
  }

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const i = allowed.findIndex((t) => t.id === active);
    const next = allowed[(i + (e.key === "ArrowRight" ? 1 : allowed.length - 1)) % allowed.length];
    pick(next.id);
    document.getElementById("settings-tab-" + next.id)?.focus();
  }

  return (
    <>
      <div className="tabs settings-tabs" role="tablist" aria-label="Settings sections" onKeyDown={onKey}>
        {allowed.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={"settings-tab-" + t.id}
            aria-selected={active === t.id}
            aria-controls={"settings-panel-" + t.id}
            tabIndex={active === t.id ? 0 : -1}
            className={"tab" + (active === t.id ? " active" : "")}
            onClick={() => pick(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {allowed.map((t) =>
        seen[t.id] || active === t.id ? (
          <div key={t.id} role="tabpanel" id={"settings-panel-" + t.id} aria-labelledby={"settings-tab-" + t.id} hidden={active !== t.id}>
            <p className="muted settings-intro">{t.desc}</p>
            {panel(t.id, role)}
          </div>
        ) : null,
      )}
    </>
  );
}
