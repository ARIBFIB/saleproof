// Small pure helpers for the Media Library in api mode. No imports, so they can be unit tested with `node --test`.

export const MEDIA_PAGE_SIZE = 24;
export type MediaTab = "All" | "Images" | "Documents" | "Other";

const KIND_OF_TAB = { Images: "image", Documents: "doc", Other: "other" } as const;

// Query keys for this screen. A change (upload, delete) refreshes everything under mediaKeys.all.
export const mediaKeys = {
  all: ["media"] as const,
  list: (page: number, q = "", tab: MediaTab = "All") => ["media", "list", page, q, tab] as const,
};

// GET /media?page=..&limit=..&sort=-createdAt[&search=..][&kind=..]
export function mediaPath(page: number, search: string, tab: MediaTab, limit = MEDIA_PAGE_SIZE): string {
  const p = new URLSearchParams({ page: String(Math.max(1, Math.floor(page))), limit: String(limit), sort: "-createdAt" });
  const q = search.trim();
  if (q) p.set("search", q);
  if (tab !== "All") p.set("kind", KIND_OF_TAB[tab]);
  return "/media?" + p.toString();
}

// The file itself (needs the sign-in header, so the screen reads it as a Blob and not through <img src>).
export function mediaFilePath(id: string): string {
  return "/media/" + id + "/file";
}

// The upload sends the file as the request body. The name travels URL-encoded in a header, the browser's type in another.
// The content type is always octet-stream, so the server never tries to read the body as JSON or text.
export function mediaUploadHeaders(name: string, type: string): Record<string, string> {
  const h: Record<string, string> = { "Content-Type": "application/octet-stream", "x-file-name": encodeURIComponent(name) };
  if (type) h["x-file-type"] = type;
  return h;
}

// Text for a file the screen will not even send. The server checks again.
export function uploadProblem(file: { name: string; size: number }, maxBytes: number): string {
  if (file.size === 0) return file.name + " (empty file)";
  if (file.size > maxBytes) return file.name + " (over " + Math.round(maxBytes / (1024 * 1024)) + " MB)";
  return "";
}

// The small picture for the grid (see GET /media/:id/thumb). SVG has no thumbnail: it is small, so the file itself is used.
export function mediaThumbPath(m: { id: string; name: string; type?: string }): string {
  const svg = m.type === "image/svg+xml" || m.name.toLowerCase().endsWith(".svg");
  return svg ? mediaFilePath(m.id) : "/media/" + m.id + "/thumb";
}
