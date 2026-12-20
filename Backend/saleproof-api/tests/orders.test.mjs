import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.ts";
import { sha } from "../src/auth/session.ts";
import { totalOf, safeCell } from "../src/orders/routes.ts";
import { memoryStore, owner } from "./helpers/memoryStore.mjs";
import { memoryShops } from "./helpers/shopMemory.mjs";
import { memoryOrders } from "./helpers/orderMemory.mjs";

const LIVE = "a1".repeat(12);
const PAUSED = "b2".repeat(12);

async function setup() {
  const hash = (await owner()).passwordHash;
  const mem = await memoryStore([
    await owner({ id: "a".repeat(24) }),
    { id: "b".repeat(24), email: "ed@x.com", name: "Ed", role: "Editor", passwordHash: hash },
    { id: "c".repeat(24), email: "vw@x.com", name: "Vw", role: "Viewer", passwordHash: hash },
  ]);
  const shops = memoryShops([
    { id: LIVE, name: "Fresh Mart", sub: "fresh", status: "live" },
    { id: PAUSED, name: "Old Shop", sub: "old", status: "paused" },
  ]);
  const ord = memoryOrders();
  const app = await buildApp(
    { corsOrigins: [], logLevel: "silent" },
    { ping: async () => true, store: mem.store, admin: mem.store, shops: shops.store, orders: ord.store },
  );
  const as = (id) => {
    const token = "t-" + id[0].repeat(30);
    mem.sessions.set(sha(token), { userId: id, expiresAt: new Date(Date.now() + 60000) });
    return { authorization: "Bearer " + token };
  };
  const call = (method, url, headers, payload) => app.inject({ method, url, headers, payload });
  const send = (body, sub = "fresh") => call("POST", "/public/shops/" + sub + "/orders", {}, body);
  return { app, ord, call, send, owner: as("a".repeat(24)), editor: as("b".repeat(24)), viewer: as("c".repeat(24)) };
}

const ORDER = {
  kind: "order",
  name: "Ali Khan",
  phone: "0300 1234567",
  items: [
    { title: "Rice 5kg", qty: 2, price: 1250.5 },
    { title: "Oil", qty: 1, price: 600 },
  ],
};

test("exact money maths and spreadsheet-safe cells", () => {
  assert.equal(
    totalOf([
      { title: "a", qty: 3, price: 0.1 },
      { title: "b", qty: 1, price: 0.2 },
    ]),
    0.5,
  );
  assert.equal(totalOf([]), 0);
  assert.equal(safeCell("=SUM(A1)"), "'=SUM(A1)");
  assert.equal(safeCell("+92300"), "'+92300");
  assert.equal(safeCell("Ali"), "Ali");
});

test("visitor sends an order: total is worked out by the server, shop name is kept", async () => {
  const { app, send, ord } = await setup();
  const r = await send({ ...ORDER, total: 1 });
  assert.equal(r.statusCode, 400, "a total from the visitor is refused (unknown field)");
  const ok = await send(ORDER);
  assert.equal(ok.statusCode, 201);
  assert.match(ok.json().ref, /^SP-[0-9A-F]{6}$/);
  const o = [...ord.orders.values()][0];
  assert.equal(o.total, 3101);
  assert.deepEqual([o.shopId, o.shopName, o.shopSub, o.status, o.kind], [LIVE, "Fresh Mart", "fresh", "new", "order"]);
  await app.close();
});

test("visitor form: checked input, live shops only, bots get a fake success", async () => {
  const { app, send, ord } = await setup();
  assert.equal((await send(ORDER, "old")).statusCode, 404, "paused shop");
  assert.equal((await send(ORDER, "nope")).statusCode, 404, "unknown shop looks the same");
  assert.equal((await send({ kind: "order", name: "A", phone: "0300 1234567", items: ORDER.items })).statusCode, 400, "name too short");
  assert.equal((await send({ kind: "inquiry", name: "Ali Khan" })).statusCode, 400, "no way to reach the customer");
  assert.equal((await send({ kind: "order", name: "Ali Khan", phone: "0300 1234567" })).statusCode, 400, "order without items");
  assert.equal((await send({ kind: "inquiry", name: "Ali Khan", email: "not-an-email" })).statusCode, 400);
  assert.equal((await send({ kind: "inquiry", name: "Ali Khan", phone: "0300 1234567", items: [{ title: "x", qty: 0, price: 1 }] })).statusCode, 400);
  assert.equal(
    (await send({ kind: "inquiry", name: "Ali Khan", email: "ali@x.com", phone: "" })).statusCode,
    201,
    "an empty phone is fine when there is an email",
  );
  const bot = await send({ ...ORDER, website: "http://spam.example" });
  assert.equal(bot.statusCode, 201);
  assert.equal(ord.orders.size, 1, "the bot's order was not kept");
  await app.close();
});

test("visitor form is rate limited", async () => {
  const { app, send } = await setup();
  let last = 0;
  for (let i = 0; i < 11; i++) last = (await send({ kind: "inquiry", name: "Ali Khan", phone: "0300 1234567" })).statusCode;
  assert.equal(last, 429);
  await app.close();
});

test("inbox: sign-in needed, Viewer reads only, filters and stats work", async () => {
  const { app, call, send, viewer, editor } = await setup();
  await send(ORDER);
  await send({ kind: "inquiry", name: "Sara Noor", email: "sara@x.com", message: "Do you deliver?" });
  assert.equal((await call("GET", "/orders")).statusCode, 401);
  const all = await call("GET", "/orders", viewer);
  assert.equal(all.statusCode, 200);
  assert.deepEqual([all.json().total, all.json().stats.total, all.json().stats.new, all.json().stats.orders, all.json().stats.inquiries], [2, 2, 2, 1, 1]);
  assert.equal((await call("GET", "/orders?kind=inquiry", viewer)).json().total, 1);
  assert.equal((await call("GET", "/orders?search=sara", viewer)).json().items[0].name, "Sara Noor");
  assert.equal((await call("GET", "/orders?shop=" + PAUSED, viewer)).json().total, 0);
  assert.equal((await call("GET", "/orders?limit=1&page=2", editor)).json().items.length, 1);
  assert.equal((await call("GET", "/orders?nonsense=1", viewer)).statusCode, 400);
  await app.close();
});

test("inbox: editor marks seen and writes a note; delete; 404s", async () => {
  const { app, call, send, viewer, editor, ord } = await setup();
  await send(ORDER);
  const id = [...ord.orders.keys()][0];
  assert.equal((await call("PATCH", "/orders/" + id, viewer, { status: "seen" })).statusCode, 403);
  assert.equal((await call("PATCH", "/orders/" + id, {}, { status: "seen" })).statusCode, 401);
  assert.equal((await call("PATCH", "/orders/" + id, editor, {})).statusCode, 400);
  assert.equal((await call("PATCH", "/orders/" + id, editor, { status: "sent" })).statusCode, 400);
  const p = await call("PATCH", "/orders/" + id, editor, { status: "seen", note: "  Called him  " });
  assert.deepEqual([p.statusCode, p.json().order.status, p.json().order.note], [200, "seen", "Called him"]);
  assert.equal((await call("GET", "/orders/" + id, viewer)).json().order.ref, ord.orders.get(id).ref);
  assert.equal((await call("GET", "/orders/" + "e".repeat(24), viewer)).statusCode, 404);
  assert.equal((await call("DELETE", "/orders/" + id, viewer)).statusCode, 403);
  assert.equal((await call("DELETE", "/orders/" + id, editor)).statusCode, 204);
  assert.equal((await call("DELETE", "/orders/" + id, editor)).statusCode, 404);
  await app.close();
});

test("CSV export: header, one row per order, formulas are defused", async () => {
  const { app, call, send, viewer } = await setup();
  await send({ kind: "inquiry", name: "=cmd|' /C calc'!A0", phone: "0300 1234567", message: 'Hello, "world"' });
  assert.equal((await call("GET", "/orders/export.csv")).statusCode, 401);
  const r = await call("GET", "/orders/export.csv", viewer);
  assert.equal(r.statusCode, 200);
  assert.match(r.headers["content-type"], /^text\/csv/);
  assert.match(r.headers["content-disposition"], /attachment/);
  const lines = r.body.replace("\uFEFF", "").trim().split(/\r?\n/);
  assert.equal(lines[0], "Ref,Date,Shop,Type,Status,Name,Phone,Email,Message,Items,Total,Note");
  assert.equal(lines.length, 2);
  assert.ok(lines[1].includes("'=cmd"), "the name starts with a quote, not an equals sign");
  assert.ok(lines[1].includes('"Hello, ""world"""'), "commas and quotes are escaped");
  await app.close();
});
