import type { FastifyInstance } from "fastify";
import type { Readable } from "node:stream";
import type { FileStorage } from "../files/storage.ts";
import { cleanFileName, extOf, newId, safeFileName } from "../files/id.ts";
import type { Guards } from "../http/guard.ts";
import { pageMeta, pageQuerySchema } from "../http/page.ts";
import { DuplicateFileNameError, PLATFORMS, type DownloadRecord, type DownloadStore, type Platform } from "./store.ts";

export const DOWNLOAD_MAX_BYTES = 500 * 1024 * 1024;
const SORTS = ["title", "-title", "createdAt", "-createdAt", "size", "-size"];
const idParams = { type: "object", required: ["id"], properties: { id: { type: "string", pattern: "^[a-f0-9]{24}$" } } } as const;
const URL_PATTERN = "^https?://\\S+$";

const EXTS: Record<Platform, string[]> = {
  windows: ["exe", "msi", "msix", "appx", "bat"],
  android: ["apk", "aab", "xapk"],
  ios: ["ipa"],
  mac: ["dmg", "pkg", "app"],
  linux: ["deb", "rpm", "appimage", "run", "sh", "snap"],
  archive: ["zip", "rar", "7z", "tar", "gz", "tgz"],
  other: [],
};

export function platformOf(name: string): Platform {
  const ext = extOf(name);
  for (const p of PLATFORMS) if (EXTS[p].includes(ext)) return p;
  return "other";
}

const day = (d: Date | null) => (d ? d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) : "-");

// Same shape the Downloads Manager screen uses, plus hasFile.
function view(d: DownloadRecord) {
  return {
    id: d.id,
    title: d.title,
    desc: d.desc,
    version: d.version,
    platform: d.platform,
    source: d.source,
    fileName: d.fileName,
    originalName: d.originalName,
    size: d.size,
    url: d.url,
    hasFile: d.source === "file" && d.fileName !== "",
    published: d.published,
    publishedAt: d.publishedAt ? d.publishedAt.toISOString() : null,
    active: d.active,
    created: day(d.createdAt),
    createdAt: d.createdAt ? d.createdAt.toISOString() : null,
  };
}

export async function downloadRoutes(app: FastifyInstance, downloads: DownloadStore, files: FileStorage, guards: Guards): Promise<void> {
  app.get<{ Querystring: { page: number; limit: number; sort: string; search?: string; platform?: Platform; status?: "draft" | "published" } }>(
    "/downloads",
    {
      preValidation: guards.signedIn,
      schema: {
        querystring: {
          type: "object",
          additionalProperties: false,
          properties: {
            ...pageQuerySchema,
            sort: { type: "string", enum: SORTS, default: "-createdAt" },
            search: { type: "string", maxLength: 100 },
            platform: { type: "string", enum: [...PLATFORMS] },
            status: { type: "string", enum: ["draft", "published"] },
          },
        },
      },
    },
    async (req) => {
      const q = { ...req.query, search: req.query.search?.trim() || undefined };
      const [{ items, total }, stats] = await Promise.all([downloads.listDownloads(q), downloads.stats()]);
      return { items: items.map(view), ...pageMeta(q.page, q.limit, total), stats, maxBytes: DOWNLOAD_MAX_BYTES };
    },
  );

  // Step 1 of a new download: the details. For a file, step 2 is PUT /downloads/:id/file.
  // It starts as a draft and goes live through Publish Center.
  app.post<{ Body: { title: string; desc?: string; version?: string; source: "file" | "link"; url?: string; platform?: Platform } }>(
    "/downloads",
    {
      preValidation: guards.editor,
      schema: {
        body: {
          type: "object",
          required: ["title", "source"],
          additionalProperties: false,
          properties: {
            title: { type: "string", minLength: 1, maxLength: 120 },
            desc: { type: "string", maxLength: 500 },
            version: { type: "string", maxLength: 40 },
            source: { type: "string", enum: ["file", "link"] },
            url: { type: "string", maxLength: 2000, pattern: URL_PATTERN },
            platform: { type: "string", enum: [...PLATFORMS] },
          },
        },
      },
    },
    async (req, reply) => {
      const b = req.body;
      const title = b.title.trim();
      if (title.length < 2) return reply.status(400).send({ error: "Enter a title (at least 2 characters)." });
      if (b.source === "link" && !b.url) return reply.status(400).send({ error: "The link must start with http:// or https://" });
      if (b.source === "file" && b.url) return reply.status(400).send({ error: "A file download has no link." });
      const d = await downloads.createDownload({
        id: newId(),
        title,
        desc: (b.desc ?? "").trim(),
        version: (b.version ?? "").trim(),
        source: b.source,
        platform: b.source === "link" ? (b.platform ?? "other") : "other",
        url: b.source === "link" ? (b.url ?? "") : "",
        by: req.user?.email ?? "unknown",
      });
      return reply.status(201).send({ download: view(d) });
    },
  );

  app.get<{ Params: { id: string } }>("/downloads/:id", { preValidation: guards.signedIn, schema: { params: idParams } }, async (req, reply) => {
    const d = await downloads.findDownload(req.params.id);
    if (!d) return reply.status(404).send({ error: "Download not found." });
    return { download: view(d) };
  });

  // Details can be changed any time. A live download keeps its file (a new file means a new download).
  app.patch<{ Params: { id: string }; Body: { title?: string; desc?: string; version?: string; platform?: Platform; url?: string; active?: boolean } }>(
    "/downloads/:id",
    {
      preValidation: guards.editor,
      schema: {
        params: idParams,
        body: {
          type: "object",
          additionalProperties: false,
          minProperties: 1,
          properties: {
            title: { type: "string", minLength: 1, maxLength: 120 },
            desc: { type: "string", maxLength: 500 },
            version: { type: "string", maxLength: 40 },
            platform: { type: "string", enum: [...PLATFORMS] },
            url: { type: "string", maxLength: 2000, pattern: URL_PATTERN },
            active: { type: "boolean" },
          },
        },
      },
    },
    async (req, reply) => {
      const current = await downloads.findDownload(req.params.id);
      if (!current) return reply.status(404).send({ error: "Download not found." });
      const b = req.body;
      const patch: { title?: string; desc?: string; version?: string; platform?: Platform; url?: string; active?: boolean } = {};
      if (b.title !== undefined) {
        patch.title = b.title.trim();
        if (patch.title.length < 2) return reply.status(400).send({ error: "Enter a title (at least 2 characters)." });
      }
      if (b.desc !== undefined) patch.desc = b.desc.trim();
      if (b.version !== undefined) patch.version = b.version.trim();
      if (b.active !== undefined) patch.active = b.active;
      if (b.url !== undefined) {
        if (current.source !== "link") return reply.status(400).send({ error: "Only a link download has a link." });
        patch.url = b.url;
      }
      // The platform of a file comes from its file name, so it is only set by hand for a link.
      if (b.platform !== undefined) {
        if (current.source !== "link") return reply.status(400).send({ error: "The platform of a file comes from the file." });
        patch.platform = b.platform;
      }
      const d = await downloads.updateDownload(req.params.id, patch);
      if (!d) return reply.status(404).send({ error: "Download not found." });
      return { download: view(d) };
    },
  );

  app.delete<{ Params: { id: string } }>("/downloads/:id", { preValidation: guards.editor, schema: { params: idParams } }, async (req, reply) => {
    const d = await downloads.findDownload(req.params.id);
    if (!d || !(await downloads.deleteDownload(req.params.id))) return reply.status(404).send({ error: "Download not found." });
    if (d.source === "file") await files.remove(d.id);
    return reply.status(204).send();
  });

  // The file (for the admin to check what was uploaded). Always downloaded, never opened in the browser.
  app.get<{ Params: { id: string } }>("/downloads/:id/file", { preValidation: guards.signedIn, schema: { params: idParams } }, async (req, reply) => {
    const d = await downloads.findDownload(req.params.id);
    const f = d && d.source === "file" ? await files.open(d.id) : null;
    if (!d || !f) return reply.status(404).send({ error: "File not found." });
    return reply
      .header("content-type", "application/octet-stream")
      .header("content-length", f.size)
      .header("content-disposition", "attachment; filename*=UTF-8''" + encodeURIComponent(d.originalName || d.fileName))
      .send(f.stream);
  });

  // Step 2: the request body IS the file. Name in header x-file-name (URL-encoded), type in x-file-type.
  await app.register(async (up) => {
    up.addContentTypeParser("*", (_req, payload, done) => done(null, payload));
    up.put<{ Params: { id: string } }>(
      "/downloads/:id/file",
      { onRequest: guards.editor, bodyLimit: DOWNLOAD_MAX_BYTES, schema: { params: idParams } },
      async (req, reply) => {
        const original = cleanFileName(req.headers["x-file-name"]);
        if (!original) return reply.status(400).send({ error: "Send the file name in the x-file-name header." });
        const d = await downloads.findDownload(req.params.id);
        if (!d) return reply.status(404).send({ error: "Download not found." });
        if (d.source !== "file") return reply.status(400).send({ error: "This download is a link, not a file." });
        if (d.published) return reply.status(409).send({ error: "A live download keeps its file. Add a new download for a new version." });
        const declared = Number(req.headers["content-length"] ?? 0);
        if (declared > DOWNLOAD_MAX_BYTES) return reply.status(413).send({ error: "The file is too big (largest is 500 MB)." });
        const rawType = String(req.headers["x-file-type"] ?? "").toLowerCase();
        const type = /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(rawType) && rawType.length <= 100 ? rawType : "application/octet-stream";
        const size = await files.save(d.id, req.body as Readable, DOWNLOAD_MAX_BYTES);
        if (size === null) return reply.status(413).send({ error: "The file is too big (largest is 500 MB)." });
        if (size === 0) return reply.status(400).send({ error: "The file is empty." });
        // Two uploads with the same name at the same moment: the second one tries again with a new name.
        for (let attempt = 0; attempt < 3; attempt++) {
          const used = (await downloads.usedFileNames()).filter((n) => n !== d.fileName);
          try {
            const saved = await downloads.setFile(d.id, { fileName: safeFileName(original, used), originalName: original, type, size, platform: platformOf(original) });
            if (!saved) {
              await files.remove(d.id);
              return reply.status(409).send({ error: "A live download keeps its file. Add a new download for a new version." });
            }
            return { download: view(saved) };
          } catch (err) {
            if (!(err instanceof DuplicateFileNameError)) throw err;
          }
        }
        return reply.status(409).send({ error: "Could not find a free file name. Try again." });
      },
    );
  });
}
