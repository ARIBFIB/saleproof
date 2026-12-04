import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import Fastify, { type FastifyError } from "fastify";
import { authRoutes } from "./auth/routes.ts";
import type { AuthStore } from "./auth/store.ts";
import type { Config } from "./config.ts";

type Deps = { ping: () => Promise<boolean>; store?: AuthStore };

export async function buildApp(config: Pick<Config, "corsOrigins" | "logLevel">, deps: Deps) {
  const app = Fastify({
    logger: { level: config.logLevel, redact: ["req.headers.authorization", "req.headers.cookie"] },
    bodyLimit: 2 * 1024 * 1024,
  });

  await app.register(helmet);
  await app.register(cors, { origin: config.corsOrigins, methods: ["GET", "POST", "PUT", "PATCH", "DELETE"] });
  await app.register(rateLimit, { max: 200, timeWindow: "1 minute" });

  // One place for all errors. Details of server errors go to the log, not to the visitor.
  app.setErrorHandler((err: FastifyError, req, reply) => {
    const status = err.statusCode && err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 500;
    if (status >= 500) req.log.error({ err }, "request failed");
    reply.status(status).send({ error: status >= 500 ? "Something went wrong." : err.message });
  });
  app.setNotFoundHandler((_req, reply) => {
    reply.status(404).send({ error: "Not found." });
  });

  if (deps.store) await authRoutes(app, deps.store);

  app.get("/health", async (_req, reply) => {
    const db = await deps.ping();
    return reply.status(db ? 200 : 503).send({ ok: db, db: db ? "connected" : "down" });
  });

  return app;
}
