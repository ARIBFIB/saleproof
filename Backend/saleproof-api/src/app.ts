import { randomUUID } from "node:crypto";
import type { IncomingMessage } from "node:http";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import { registerPerformance } from "./http/performance.ts";
import { createPublicCache } from "./http/cache.ts";
import { intFrom } from "./envNumber.ts";
import Fastify, { type FastifyError } from "fastify";
import { adminRoutes } from "./admin/routes.ts";
import { dataRoutes } from "./data/routes.ts";
import type { DatasetStore } from "./data/store.ts";
import { authRoutes } from "./auth/routes.ts";
import type { Lockout } from "./auth/lockout.ts";
import type { AdminStore, AuthStore } from "./auth/store.ts";
import type { Config } from "./config.ts";
import { siteRoutes } from "./site/routes.ts";
import type { SiteStore } from "./site/store.ts";
import { shopRoutes } from "./shops/routes.ts";
import type { ShopStore } from "./shops/store.ts";
import { registerGuards } from "./http/guard.ts";
import { downloadsHook } from "./downloads/hook.ts";
import { downloadRoutes } from "./downloads/routes.ts";
import type { DownloadStore } from "./downloads/store.ts";
import { orderRoutes } from "./orders/routes.ts";
import type { OrderStore } from "./orders/store.ts";
import type { FileStorage } from "./files/storage.ts";
import { mediaRoutes } from "./media/routes.ts";
import type { MediaStore } from "./media/store.ts";
import type { PublishHook } from "./site/hooks.ts";
import { integrationRoutes } from "./integrations/routes.ts";
import type { IntegrationStore } from "./integrations/store.ts";
import { publicRoutes } from "./site/publicRoutes.ts";
import { settingsRoutes } from "./site/settingsRoutes.ts";

import { publicApiRoutes } from "./public/routes.ts";
import type { HistoryStore } from "./history/store.ts";
import { withHistory } from "./history/withHistory.ts";
import { historyRoutes } from "./history/routes.ts";
import { backupRoutes } from "./backup/routes.ts";
import { overviewRoutes } from "./overview/routes.ts";

type Deps = {
  ping: () => Promise<boolean>;
  store?: AuthStore;
  admin?: AdminStore;
  shops?: ShopStore;
  site?: SiteStore;
  datasets?: DatasetStore;
  media?: MediaStore;
  downloads?: DownloadStore;
  orders?: OrderStore;
  files?: FileStorage;
  integrations?: IntegrationStore;
  secretsKey?: Buffer | null;
  history?: HistoryStore;
  publicCacheSeconds?: number;
  // Locks sign-in for an email after too many wrong passwords. Tests give their own; the server makes one.
  lockout?: Lockout;
};

// An id sent in by a caller (a proxy, the admin) is kept only when it is plain and short. Anything else is replaced.
const REQUEST_ID = /^[A-Za-z0-9._-]{8,64}$/;

export async function buildApp(config: Pick<Config, "corsOrigins" | "logLevel"> & Partial<Pick<Config, "trustProxy" | "production">>, deps: Deps) {
  const app = Fastify({
    logger: { level: config.logLevel, redact: ["req.headers.authorization", "req.headers.cookie"] },
    bodyLimit: 2 * 1024 * 1024,
    // false = nobody is believed about the visitor's address. Set TRUST_PROXY in .env when your own proxy stands in front.
    trustProxy: config.trustProxy ?? false,
    // Every request gets an id. It is in every log line and goes back to the caller as the x-request-id header.
    requestIdHeader: false,
    genReqId: (req: IncomingMessage) => {
      const given = req.headers["x-request-id"];
      return typeof given === "string" && REQUEST_ID.test(given) ? given : randomUUID();
    },
    // Unknown fields are refused (400) instead of being silently dropped, so typos are noticed.
    ajv: { customOptions: { removeAdditional: false } },
  });

  // The id goes back on every answer (errors and "too many requests" too), so a problem report can name it.
  app.addHook("onRequest", async (req, reply) => {
    reply.header("x-request-id", req.id);
  });

  // Smaller answers (gzip) and a 503 instead of hanging when the server is overloaded.
  await registerPerformance(app);

  // A few seconds of memory for what saleproof-client reads. Any successful change made through the API empties it at once.
  const publicCache = createPublicCache({ seconds: deps.publicCacheSeconds ?? 0 });
  app.addHook("onResponse", async (req, reply) => {
    const changes = req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS";
    if (changes && reply.statusCode < 400 && !req.url.startsWith("/auth/") && !req.url.startsWith("/public/")) publicCache.clear();
  });

  await app.register(helmet);
  // credentials: the admin may send its sign-in cookie. Only the listed origins are allowed (never *).
  await app.register(cors, {
    origin: config.corsOrigins,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    exposedHeaders: ["x-request-id"],
  });
  await app.register(rateLimit, { max: intFrom(process.env.RATE_LIMIT_MAX, 200, 1, 100_000_000), timeWindow: "1 minute" });

  // One place for all errors. Details of server errors go to the log, not to the visitor.
  app.setErrorHandler((err: FastifyError, req, reply) => {
    const status = err.statusCode && err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 500;
    if (status >= 500) req.log.error({ err }, "request failed");
    // A server error carries its request id (never the details), so the log line can be found.
    reply.status(status).send(status >= 500 ? { error: "Something went wrong.", requestId: req.id } : { error: err.message });
  });
  app.setNotFoundHandler((_req, reply) => {
    reply.status(404).send({ error: "Not found." });
  });

  if (deps.store) {
    const guards = registerGuards(app, deps.store);
    await authRoutes(app, deps.store, guards, { secure: config.production === true, lockout: deps.lockout });
    if (deps.admin) await adminRoutes(app, deps.store, deps.admin, guards);
    if (deps.shops) await shopRoutes(app, deps.shops, guards, deps.datasets);
    if (deps.shops && deps.datasets) await dataRoutes(app, deps.datasets, deps.shops, guards);
    // Modules that keep files need `files`. Modules with drafts join Publish Center through a hook.
    const hooks: PublishHook[] = [];
    if (deps.media && deps.files) await mediaRoutes(app, deps.media, deps.files, guards);
    if (deps.downloads && deps.files) {
      await downloadRoutes(app, deps.downloads, deps.files, guards);
      hooks.push(downloadsHook(deps.downloads, deps.files));
    }
    // Orders and inquiries: the team inbox, and the form every live shop posts to.
    if (deps.orders) await orderRoutes(app, deps.orders, deps.shops, guards);
    // With a history store, every publish is remembered and can be rolled back.
    const site = deps.site && deps.history ? withHistory(deps.site, deps.history) : deps.site;
    if (site) await siteRoutes(app, site, guards, deps.shops && deps.datasets ? { datasets: deps.datasets, shops: deps.shops } : undefined, hooks);
    // Feature Toggles and Ads Manager use the same draft / live copies as Content and Theme.
    if (site) {
      await settingsRoutes(app, site, guards);
      await publicRoutes(app, site, publicCache);
      await backupRoutes(app, site, guards);
      if (deps.history) await historyRoutes(app, site, deps.history, guards);
    }
    await overviewRoutes(app, { shops: deps.shops, datasets: deps.datasets, media: deps.media, downloads: deps.downloads, site: deps.site }, guards);
    // Integrations are Owner only. Secrets are encrypted with SECRETS_KEY.
    if (deps.integrations) await integrationRoutes(app, deps.integrations, guards, deps.secretsKey ?? null);
  }

  // Read-only routes for saleproof-client (no sign-in): live shops, published data, live downloads.

  await publicApiRoutes(app, { shops: deps.shops, datasets: deps.datasets, downloads: deps.downloads, files: deps.files, site: deps.site, cache: publicCache });

  app.get("/health", async (_req, reply) => {
    const db = await deps.ping();
    return reply.status(db ? 200 : 503).send({ ok: db, db: db ? "connected" : "down" });
  });

  return app;
}
