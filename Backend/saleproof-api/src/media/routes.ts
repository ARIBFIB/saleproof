import type { FastifyInstance } from "fastify";
import type { Readable } from "node:stream";
import type { FileStorage } from "../files/storage.ts";
import { cleanFileName, extOf, newId } from "../files/id.ts";
import { checkContent } from "../files/sniff.ts";
import { forgetThumb, makeThumb } from "../files/thumb.ts";
import type { Guards } from "../http/guard.ts";
import { pageMeta, pageQuerySchema } from "../http/page.ts";
import type { MediaKind, MediaRecord, MediaStore } from "./store.ts";

export const MEDIA_MAX_BYTES = 25 * 1024 * 1024;
const SORTS = ["name", "-name", "createdAt", "-createdAt", "size", "-size"];
const idParams = { type: "object", required: ["id"], properties: { id: { type: "string", pattern: "^[a-f0-9]{24}$" } } } as const;

// A page or a program must never be stored here: the Media Library is for pictures and documents.
const BLOCKED = ["html", "htm", "xhtml", "js", "mjs", "php", "exe", "msi", "bat", "cmd", "com", "scr", "sh", "ps1", "jar", "apk", "dll"];
const IMAGE_EXT = ["png", "jpg", "jpeg", "gif", "webp", "svg"];
const DOC_EXT = ["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "csv"];

export function kindOf(name: string, type: string): MediaKind {
  if (type.startsWith("image/") || IMAGE_EXT.includes(extOf(name))) return "image";
  if (type === "application/pdf" || DOC_EXT.includes(extOf(name))) return "doc";
  return "other";
}

const day = (d: Date | null) => (d ? d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) : "-");

// Same shape the Media Library screen uses (id, name, size, kind, date) plus a link to the file.
function view(m: MediaRecord) {
  return {
    id: m.id,
    name: m.name,
    type: m.type,
    kind: m.kind,
    size: m.size,
    date: day(m.createdAt),
    createdAt: m.createdAt ? m.createdAt.toISOString() : null,
    url: "/media/" + m.id + "/file",
  };
}

export async function mediaRoutes(app: FastifyInstance, media: MediaStore, files: FileStorage, guards: Guards): Promise<void> {
  app.get<{ Querystring: { page: number; limit: number; sort: string; search?: string; kind?: MediaKind } }>(
    "/media",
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
            kind: { type: "string", enum: ["image", "doc", "other"] },
          },
        },
      },
    },
    async (req) => {
      const q = { ...req.query, search: req.query.search?.trim() || undefined };
      const [{ items, total }, stats] = await Promise.all([media.listMedia(q), media.stats()]);
      return { items: items.map(view), ...pageMeta(q.page, q.limit, total), stats, maxBytes: MEDIA_MAX_BYTES };
    },
  );

  // The file itself (for previews). Pictures and PDFs open in the browser, everything else downloads.
  app.get<{ Params: { id: string } }>("/media/:id/file", { preValidation: guards.signedIn, schema: { params: idParams } }, async (req, reply) => {
    const m = await media.findMedia(req.params.id);
    const f = m ? await files.open(m.id) : null;
    if (!m || !f) return reply.status(404).send({ error: "File not found." });
    const inline = m.kind === "image" || m.type === "application/pdf";
    return (
      reply
        .header("content-type", m.type)
        .header("content-length", f.size)
        .header("content-disposition", (inline ? "inline" : "attachment") + "; filename*=UTF-8''" + encodeURIComponent(m.name))
        // A picture such as an SVG may hold scripts. This stops them from running if the file is opened directly.
        .header("content-security-policy", "sandbox; default-src 'none'; style-src 'unsafe-inline'")
        .send(f.stream)
    );
  });

  // A small picture (320 px, WebP) for the grid. SVG, other kinds and broken pictures answer 415: the screen then shows
  // its own placeholder, or the file itself for SVG.
  app.get<{ Params: { id: string } }>("/media/:id/thumb", { preValidation: guards.signedIn, schema: { params: idParams } }, async (req, reply) => {
    const m = await media.findMedia(req.params.id);
    if (!m) return reply.status(404).send({ error: "File not found." });
    if (m.kind !== "image") return reply.status(415).send({ error: "No preview for this kind of file." });
    const out = await makeThumb(files, m.id);
    if (out === "missing") return reply.status(404).send({ error: "File not found." });
    if (!out) return reply.status(415).send({ error: "No preview for this picture." });
    return reply
      .header("content-type", "image/webp")
      .header("content-length", out.length)
      .header("cache-control", "private, max-age=86400")
      .header("content-security-policy", "sandbox; default-src 'none'")
      .send(out);
  });

  app.patch<{ Params: { id: string }; Body: { name: string } }>(
    "/media/:id",
    {
      preValidation: guards.editor,
      schema: {
        params: idParams,
        body: { type: "object", required: ["name"], additionalProperties: false, properties: { name: { type: "string", minLength: 1, maxLength: 120 } } },
      },
    },
    async (req, reply) => {
      const name = cleanFileName(encodeURIComponent(req.body.name));
      if (!name) return reply.status(400).send({ error: "Enter a file name." });
      const old = await media.findMedia(req.params.id);
      if (!old) return reply.status(404).send({ error: "File not found." });
      if (BLOCKED.includes(extOf(name))) return reply.status(400).send({ error: "This kind of file is not allowed here." });
      const m = await media.renameMedia(req.params.id, name);
      if (!m) return reply.status(404).send({ error: "File not found." });
      return { media: view(m) };
    },
  );

  app.delete<{ Params: { id: string } }>("/media/:id", { preValidation: guards.editor, schema: { params: idParams } }, async (req, reply) => {
    if (!(await media.deleteMedia(req.params.id))) return reply.status(404).send({ error: "File not found." });
    await files.remove(req.params.id);
    forgetThumb(req.params.id);
    return reply.status(204).send();
  });

  // Upload: the request body IS the file. Name in header x-file-name (URL-encoded), type in x-file-type.
  // It lives in its own plugin so the "any body" reader below does not touch other routes.
  await app.register(async (up) => {
    up.addContentTypeParser("*", (_req, payload, done) => done(null, payload));
    up.post(
      "/media",
      // onRequest: the sign-in is checked before one byte of the file is read.
      { onRequest: guards.editor, bodyLimit: MEDIA_MAX_BYTES },
      async (req, reply) => {
        const name = cleanFileName(req.headers["x-file-name"]);
        if (!name) return reply.status(400).send({ error: "Send the file name in the x-file-name header." });
        if (BLOCKED.includes(extOf(name))) return reply.status(400).send({ error: "This kind of file is not allowed here." });
        const declared = Number(req.headers["content-length"] ?? 0);
        if (declared > MEDIA_MAX_BYTES) return reply.status(413).send({ error: "The file is too big (largest is 25 MB)." });
        const rawType = String(req.headers["x-file-type"] ?? "").toLowerCase();
        const type = /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(rawType) && rawType.length <= 100 ? rawType : "application/octet-stream";
        const id = newId();
        const size = await files.save(id, req.body as Readable, MEDIA_MAX_BYTES);
        if (size === null) return reply.status(413).send({ error: "The file is too big (largest is 25 MB)." });
        if (size === 0) return reply.status(400).send({ error: "The file is empty." });
        try {
          const looked = await checkContent(files, id, name);
          if (!looked.ok) {
            await files.remove(id);
            return reply.status(400).send({ error: looked.error });
          }
          const realType = looked.type ?? type;
          const m = await media.createMedia({ id, name, type: realType, kind: kindOf(name, realType), size, by: req.user?.email ?? "unknown" });
          return reply.status(201).send({ media: view(m) });
        } catch (err) {
          await files.remove(id);
          throw err;
        }
      },
    );
  });
}
