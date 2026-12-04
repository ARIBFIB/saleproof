"use client";

import { useEffect, useState } from "react";
import { NAV } from "@/lib/nav";
import { OWNER_ONLY, loadPerms, savePerms, type Perms } from "@/lib/permissions";
import { useAutoDismiss } from "@/lib/useAutoDismiss";

export default function PageAccess() {
  const [perms, setPerms] = useState<Perms>({});
  const [msg, setMsg] = useState("");
  useAutoDismiss(msg, setMsg);

  useEffect(() => {
    setPerms(loadPerms());
  }, []);

  function toggle(r: "Editor" | "Viewer", href: string) {
    const cur = perms[r] ?? [];
    const next: Perms = { ...perms, [r]: cur.includes(href) ? cur.filter((x) => x !== href) : [...cur, href] };
    setPerms(next);
    setMsg(savePerms(next) ? "Page access saved." : "Saved for this session only (storage blocked or full).");
  }

  return (
    <div className="card" style={{ marginTop: 16 }}>
      <div className="card-head"><h3>Page access</h3></div>
      <p className="muted notice">
        Choose which pages Editors and Viewers can open. Owners can open everything. Admin Users, Backup and Integrations are always Owner only.
      </p>
      {msg ? <p role="status" className="muted notice">{msg}</p> : null}
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Page</th>
              <th>Editor</th>
              <th>Viewer</th>
            </tr>
          </thead>
          <tbody>
            {NAV.filter((n) => n.href !== "/" && !OWNER_ONLY.includes(n.href)).map((n) => (
              <tr key={n.href}>
                <td><strong>{n.label}</strong></td>
                {(["Editor", "Viewer"] as const).map((r) => (
                  <td key={r}>
                    <input
                      type="checkbox"
                      aria-label={n.label + " for " + r}
                      checked={!(perms[r] ?? []).includes(n.href)}
                      onChange={() => toggle(r, n.href)}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}