"use client";

import { useEffect, useState } from "react";
import { togglePage } from "@/lib/access";
import { AUTH_MODE } from "@/lib/auth";
import { NAV } from "@/lib/nav";
import { OWNER_ONLY, loadPerms, savePerms, setRemotePerms, type Perms } from "@/lib/permissions";
import { keys, useApiMutation, useApiQuery } from "@/lib/queries";
import { useAutoDismiss } from "@/lib/useAutoDismiss";
import { errorText } from "@/lib/usersApi";

type Saved = { permissions: Perms };

// Demo mode keeps the rules in this browser. In api mode they are read from and saved to /admin/permissions.
export default function PageAccess() {
  const live = AUTH_MODE === "api";
  const [local, setLocal] = useState<Perms>({});
  const [msg, setMsg] = useState("");
  useAutoDismiss(msg, setMsg);

  const server = useApiQuery<Saved>(keys.permissions, "/admin/permissions", { enabled: live, staleTime: 30_000 });
  const save = useApiMutation<Saved, Perms>("PUT", "/admin/permissions", { invalidate: [keys.permissions] });

  useEffect(() => {
    if (!live) setLocal(loadPerms());
  }, [live]);

  const perms: Perms = live ? (server.data?.permissions ?? {}) : local;
  const waiting = live && server.isPending;

  async function toggle(r: "Editor" | "Viewer", href: string) {
    const next = togglePage(perms, r, href);
    if (!live) {
      setLocal(next);
      setMsg(savePerms(next) ? "Page access saved." : "Saved for this session only (storage blocked or full).");
      return;
    }
    try {
      const res = await save.mutateAsync(next);
      setRemotePerms(res.permissions);
      setMsg("Page access saved.");
    } catch (err) {
      setMsg(errorText(err));
    }
  }

  return (
    <div className="card" style={{ marginTop: 16 }}>
      <div className="card-head"><h3>Page access</h3></div>
      <p className="muted notice">
        Choose which pages Editors and Viewers can open. Owners can open everything. Admin Users, Backup and Integrations are always Owner only.
      </p>
      {msg ? <p role="status" className="muted notice">{msg}</p> : null}
      {server.isError ? (
        <p role="alert" className="form-error">
          {errorText(server.error, "Could not load page access.")}{" "}
          <button type="button" className="btn" onClick={() => server.refetch()}>Try again</button>
        </p>
      ) : null}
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
                      disabled={waiting || save.isPending || server.isError}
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