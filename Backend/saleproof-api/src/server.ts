import { buildApp } from "./app.ts";
import { ensureIndexes, mongoStore } from "./auth/mongoStore.ts";
import { loadConfig } from "./config.ts";
import { ensureDatasetIndexes, mongoDatasetStore } from "./data/mongoStore.ts";
import { ensureSiteIndexes, mongoSiteStore } from "./site/mongoStore.ts";
import { ensureShopIndexes, mongoShopStore } from "./shops/mongoStore.ts";
import { closeDb, connectDb, pingDb } from "./db.ts";
import { ensureDownloadIndexes, mongoDownloadStore } from "./downloads/mongoStore.ts";
import { ensureOrderIndexes, mongoOrderStore } from "./orders/mongoStore.ts";
import { diskStorage } from "./files/diskStorage.ts";
import { ensureMediaIndexes, mongoMediaStore } from "./media/mongoStore.ts";
import { ensureIntegrationIndexes, mongoIntegrationStore } from "./integrations/mongoStore.ts";
import { ensureHistoryIndexes, mongoHistoryStore } from "./history/mongoStore.ts";
import { parseSecretsKey } from "./integrations/secrets.ts";
import { intFrom } from "./envNumber.ts";

async function main(): Promise<void> {
  const config = loadConfig();
  const app = await buildApp(config, {
    ping: pingDb,
    store: mongoStore,
    admin: mongoStore,
    shops: mongoShopStore,
    site: mongoSiteStore,
    datasets: mongoDatasetStore,
    media: mongoMediaStore,
    downloads: mongoDownloadStore,
    orders: mongoOrderStore,
    files: diskStorage(config.uploadDir),
    integrations: mongoIntegrationStore,
    secretsKey: parseSecretsKey(process.env.SECRETS_KEY),
    history: mongoHistoryStore,
    publicCacheSeconds: intFrom(process.env.PUBLIC_CACHE_SECONDS, 15, 0, 600),
  });

  try {
    await connectDb(config);
  } catch (err) {
    // Only the message: the connection string (with password) is never printed.
    // eslint-disable-next-line preserve-caught-error -- the cause is left out on purpose (it can hold connection details)
    throw new Error("Could not connect to MongoDB Atlas: " + (err instanceof Error ? err.message : "unknown error"));
  }
  await ensureIndexes();
  await ensureShopIndexes();
  await ensureSiteIndexes();
  await ensureDatasetIndexes();
  await ensureMediaIndexes();
  await ensureDownloadIndexes();
  await ensureOrderIndexes();
  await ensureIntegrationIndexes();
  await ensureHistoryIndexes();
  app.log.info("MongoDB connected");

  const stop = async () => {
    await app.close();
    await closeDb();
    process.exit(0);
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);

  await app.listen({ port: config.port, host: config.host });
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
