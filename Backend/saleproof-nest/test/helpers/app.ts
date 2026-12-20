import "reflect-metadata";
import { Test } from "@nestjs/testing";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { AppModule } from "../../src/app.module";
import { AUTH_STORE } from "../../src/auth/tokens";
import { setupDocs } from "../../src/docs";
import { setupApp } from "../../src/setup";
import { memoryStore } from "./memoryStore";
import type { UserRecord } from "../../src/auth/store";
import type { Mailer } from "../../src/mail/mail";

// Starts the real Nest app with in-memory stores (no database needed).
export async function startApp(seed: UserRecord[] = []) {
  const mem = memoryStore(seed);
  // Instead of sending email, tests read what would have been sent.
  const sent: { to: string; token: string }[] = [];
  const mailer: Mailer = { sendPasswordReset: async (to, token) => void sent.push({ to, token }) };
  const mod = await Test.createTestingModule({ imports: [AppModule.register({ ping: async () => true, logLevel: "silent", mailer })] })
    .overrideProvider(AUTH_STORE)
    .useValue(mem.store)
    .compile();
  const app = mod.createNestApplication<NestFastifyApplication>(new FastifyAdapter({ bodyLimit: 2 * 1024 * 1024 }), { logger: false });
  await setupApp(app, ["http://localhost:3001"]);
  setupDocs(app);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  const call = (method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, headers?: Record<string, string>, payload?: unknown) =>
    app.inject({ method, url, headers, payload: payload as never });
  return { app, call, sent, ...mem };
}
