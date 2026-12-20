import test from "node:test";
import assert from "node:assert/strict";
import { fetchPublicShop, toDataset, toShop } from "../src/lib/publicApi.ts";

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const shopBody = (hasData) => ({ shop: { id: "s1", name: "Ali Store", city: "Rawalpindi", sub: "ali", icon: "", hasData } });
const dataBody = (layout = "store") => ({
  dataset: { name: "Items", layout, map: { title: "Name", bad: 5 }, records: 2, rows: [{ Name: "A" }, { Name: "B" }, "junk"] },
});
const fake = (routes) => async (url) => {
  const hit = Object.entries(routes).find(([p]) => url.endsWith(p));
  if (!hit) throw new Error("unexpected " + url);
  const v = hit[1];
  if (v instanceof Error) throw v;
  return v;
};

test("live shop with published data", async () => {
  const f = fake({ "/public/shops/ali": json(shopBody(true)), "/public/shops/ali/data": json(dataBody()) });
  const r = await fetchPublicShop("http://api", "ALI", f);
  assert.equal(r.state, "found");
  assert.equal(r.found.shop.status, "live");
  assert.equal(r.found.shop.name, "Ali Store");
  assert.equal(r.found.dataset.layout, "store");
  assert.equal(r.found.dataset.rows.length, 2);
  assert.deepEqual(r.found.dataset.map, { title: "Name" });
});

test("live shop without data stays a shop with no data set", async () => {
  const noData = await fetchPublicShop("http://api", "ali", fake({ "/public/shops/ali": json(shopBody(false)) }));
  assert.equal(noData.found.dataset, null);
  const notPublished = await fetchPublicShop(
    "http://api",
    "ali",
    fake({ "/public/shops/ali": json(shopBody(true)), "/public/shops/ali/data": json({ error: "x" }, 404) }),
  );
  assert.equal(notPublished.state, "found");
  assert.equal(notPublished.found.dataset, null);
});

test("404 means missing, errors and network problems mean down", async () => {
  assert.equal((await fetchPublicShop("http://api", "ali", fake({ "/public/shops/ali": json({ error: "no" }, 404) }))).state, "missing");
  assert.equal((await fetchPublicShop("http://api", "ali", fake({ "/public/shops/ali": json({}, 500) }))).state, "down");
  assert.equal((await fetchPublicShop("http://api", "ali", fake({ "/public/shops/ali": new Error("ECONNREFUSED") }))).state, "down");
  assert.equal(
    (await fetchPublicShop("http://api", "ali", fake({ "/public/shops/ali": json(shopBody(true)), "/public/shops/ali/data": json({}, 503) }))).state,
    "down",
  );
  assert.equal((await fetchPublicShop("http://api", "a/../b", fake({}))).state, "missing");
});

test("odd answers never crash the page", () => {
  assert.equal(toShop(null), null);
  assert.equal(toShop({ shop: { name: "x" } }), null);
  assert.equal(toDataset(dataBody("unknown-layout"), "s1"), null);
  assert.equal(toDataset({ dataset: { layout: "store", rows: "no" } }, "s1"), null);
});
