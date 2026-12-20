// Small pure helpers for Integrations in api mode. No imports, so they can be unit tested with `node --test`.
// The server never sends a secret back: it only says WHICH secret fields are filled in (secretsSet).

export const INTEGRATIONS_PATH = "/integrations";
export const INTEGRATIONS_KEY = ["integrations"] as const;

export type ApiEntry = { id: string; enabled: boolean; values: Record<string, string>; secretsSet: string[]; updatedAt: string; updatedBy: string };
export type ListRes = { items: ApiEntry[]; count: number; canSaveSecrets: boolean };
// What the screen edits. For a secret field, values holds only what the person typed now (empty = keep the saved secret).
export type Draft = { enabled: boolean; values: Record<string, string> };

type F = { key: string; label: string; secret?: boolean; optional?: boolean };
type S = { fields: F[] };

export function integrationPath(id: string): string {
  return INTEGRATIONS_PATH + "/" + encodeURIComponent(id);
}

export function baseDraft(rec?: ApiEntry): Draft {
  return { enabled: rec?.enabled ?? false, values: { ...(rec?.values ?? {}) } };
}

const typed = (d: Draft, key: string): string => (d.values[key] ?? "").trim();

export function isFilled(f: F, d: Draft, rec?: ApiEntry): boolean {
  if (typed(d, f.key) !== "") return true;
  return !!f.secret && !!rec?.secretsSet.includes(f.key);
}

export function missingRequired(svc: S, d: Draft, rec?: ApiEntry): string[] {
  return svc.fields.filter((f) => !f.optional && !isFilled(f, d, rec)).map((f) => f.label);
}

export function filledCount(svc: S, d: Draft, rec?: ApiEntry): number {
  return svc.fields.filter((f) => isFilled(f, d, rec)).length;
}

export function isConfigured(svc: S, d: Draft, rec?: ApiEntry): boolean {
  return missingRequired(svc, d, rec).length === 0;
}

export function statusOf(svc: S, d: Draft, rec?: ApiEntry): "Configured" | "Partly filled" | "Not set" {
  if (isConfigured(svc, d, rec)) return "Configured";
  return filledCount(svc, d, rec) > 0 ? "Partly filled" : "Not set";
}

// True when saving would change something on the server.
export function isChanged(svc: S, d: Draft, rec?: ApiEntry): boolean {
  const base = baseDraft(rec);
  if (d.enabled !== base.enabled) return true;
  for (const f of svc.fields) {
    if (f.secret) {
      if (typed(d, f.key) !== "") return true;
    } else if (typed(d, f.key) !== typed(base, f.key)) return true;
  }
  return false;
}

// True when the draft has a new secret to send.
export function hasNewSecret(svc: S, d: Draft): boolean {
  return svc.fields.some((f) => f.secret && typed(d, f.key) !== "");
}

// PUT /integrations/:id. Normal fields are sent as they are (an empty one is cleared). A secret is sent only when typed,
// and secretKeys lists every secret field of the service, so the server keeps the saved ones that are not mentioned.
export function putBody(svc: S, d: Draft): { enabled: boolean; values: Record<string, string>; secretKeys: string[] } {
  const values: Record<string, string> = {};
  const secretKeys: string[] = [];
  for (const f of svc.fields) {
    const v = typed(d, f.key);
    if (f.secret) secretKeys.push(f.key);
    if (v !== "") values[f.key] = v;
  }
  return { enabled: d.enabled, values, secretKeys };
}
