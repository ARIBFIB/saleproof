import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Logger } from "nestjs-pino";
import { AppModule } from "./app.module";
import { loadConfig } from "./config/config";
import { closeDb, connectDb } from "./db/db";
import { ensureIndexes } from "./auth/mongoStore";
import { setupDocs } from "./docs";
import { setupApp } from "./setup";

async function main(): Promise<void> {
  const config = loadConfig();
  try {
    await connectDb(config);
  } catch (err) {
    // Only the message: the connection string (with password) is never printed.
    // eslint-disable-next-line preserve-caught-error -- the cause is left out on purpose (it can hold connection details)
    throw new Error("Could not connect to MongoDB Atlas: " + (err instanceof Error ? err.message : "unknown error"));
  }
  await ensureIndexes();

  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule.register({ logLevel: config.logLevel, mailMode: config.mailMode, adminUrl: config.adminUrl }),
    new FastifyAdapter({ bodyLimit: 2 * 1024 * 1024 }),
    { bufferLogs: true },
  );
  app.useLogger(app.get(Logger));
  await setupApp(app, config.corsOrigins);
  setupDocs(app);
  app.enableShutdownHooks();
  app
    .getHttpAdapter()
    .getInstance()
    .addHook("onClose", async () => closeDb());
  await app.listen(config.port, config.host);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
