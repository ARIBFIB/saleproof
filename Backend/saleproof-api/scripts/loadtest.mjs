// Load test for the API (autocannon). Start the API first (npm run dev), then in another window:  npm run load
//
// For a fair test start the API with a high rate limit, because one PC would hit the normal limit (429) after 200 requests:
//   $env:RATE_LIMIT_MAX = "1000000"; npm run dev
// Compare with and without the public cache:  $env:PUBLIC_CACHE_SECONDS = "0"  (off)  or  "15"  (on, the default)
//
// Settings (all optional, environment variables):
//   LOAD_URL          where the API runs (default http://127.0.0.1:4000, only this PC unless LOAD_ALLOW_REMOTE=1)
//   LOAD_SECONDS      how long each address is tested (default 10)
//   LOAD_CONNECTIONS  visitors at the same time (default 50)
//   LOAD_SHOP         the subdomain of a LIVE shop, to also test its published data
//   LOAD_TOKEN        an admin session token, to also test /overview
import autocannon from "autocannon";

function num(text, fallback, min, max) {
  const n = Number(text);
  return text !== undefined && text !== "" && Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}

const base = (process.env.LOAD_URL ?? "http://127.0.0.1:4000").replace(/\/+$/, "");
const seconds = num(process.env.LOAD_SECONDS, 10, 1, 120);
const connections = num(process.env.LOAD_CONNECTIONS, 50, 1, 500);
const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(base);
if (!isLocal && process.env.LOAD_ALLOW_REMOTE !== "1") {
  console.error("Refused: " + base + " is not this PC. A load test can knock a real server over. Set LOAD_ALLOW_REMOTE=1 only if you own it.");
  process.exit(1);
}

const targets = [{ name: "health", path: "/health" }, { name: "public site", path: "/public/site" }, { name: "public downloads", path: "/public/downloads" }];
const shop = process.env.LOAD_SHOP?.trim().toLowerCase();
if (shop) {
  targets.push({ name: "public shop", path: "/public/shops/" + encodeURIComponent(shop) });
  targets.push({ name: "public shop data", path: "/public/shops/" + encodeURIComponent(shop) + "/data" });
}
const token = process.env.LOAD_TOKEN?.trim();
if (token) targets.push({ name: "overview (admin)", path: "/overview", auth: true });

console.log("Testing " + base + " with " + connections + " visitors, " + seconds + " seconds per address.\n");
const rows = [];
for (const t of targets) {
  const result = await autocannon({
    url: base + t.path,
    connections,
    duration: seconds,
    headers: { "accept-encoding": "gzip", ...(t.auth ? { authorization: "Bearer " + token } : {}) },
  });
  rows.push({
    address: t.path,
    "req/sec": Math.round(result.requests.average),
    "p50 ms": result.latency.p50,
    "p97.5 ms": result.latency.p97_5,
    "p99 ms": result.latency.p99,
    "MB/sec": Number((result.throughput.average / 1048576).toFixed(2)),
    errors: result.errors + result.timeouts,
    "not 2xx": result.non2xx,
  });
}
console.log("");
console.table(rows);
if (rows.some((r) => r["not 2xx"] > 0)) {
  console.log("Some answers were not 200. 429 means the rate limit stopped the test: restart the API with RATE_LIMIT_MAX=1000000. 404 on a shop means it is not live or has no published data.");
}