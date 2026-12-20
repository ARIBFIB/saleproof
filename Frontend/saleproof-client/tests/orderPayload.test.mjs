import test from "node:test";
import assert from "node:assert/strict";
import { buildApiOrder, sendOrder } from "../src/lib/orderPayload.ts";

const lite = [
  { id: "a1", t: "Tea", p: 100, im: "" },
  { id: "b2", t: "Biscuit", p: 25.5, im: "" },
  { id: "c3", t: "Gift", p: null, im: "" },
];
const checkout = ["Full name", "Phone", "Delivery address"];
const values = { "Full name": " Ali Khan ", Phone: "0300-1234567", "Delivery address": "House 5, Rawalpindi" };

test("an order: name and phone found by label, the rest goes into the message", () => {
  const r = buildApiOrder({ fields: checkout, cart: true, lite, input: { values, about: "", items: [{ id: "a1", qty: 2 }], website: "" } });
  assert.ok(r.ok);
  assert.equal(r.body.kind, "order");
  assert.equal(r.body.name, "Ali Khan");
  assert.equal(r.body.phone, "0300-1234567");
  assert.equal(r.body.message, "Delivery address: House 5, Rawalpindi");
  assert.equal(r.body.website, undefined);
});

test("prices and titles come from the data, never from the visitor", () => {
  const r = buildApiOrder({
    fields: checkout,
    cart: true,
    lite,
    input: {
      values,
      items: [
        { id: "a1", qty: 2, price: 0, title: "Free" },
        { id: "b2", qty: 1 },
        { id: "c3", qty: 1 },
        { id: "a1", qty: 1 },
      ],
    },
  });
  assert.ok(r.ok);
  assert.deepEqual(r.body.items, [
    { title: "Tea", qty: 3, price: 100 },
    { title: "Biscuit", qty: 1, price: 25.5 },
    { title: "Gift", qty: 1, price: 0 },
  ]);
});

test("unknown ids, bad quantities and an empty cart are refused", () => {
  const input = (items) => ({ values, items });
  assert.equal(buildApiOrder({ fields: checkout, cart: true, lite, input: input([{ id: "zz", qty: 1 }]) }).ok, false);
  assert.equal(
    buildApiOrder({
      fields: checkout,
      cart: true,
      lite,
      input: input([
        { id: "a1", qty: 0 },
        { id: "a1", qty: "x" },
      ]),
    }).ok,
    false,
  );
  const big = buildApiOrder({ fields: checkout, cart: true, lite, input: input([{ id: "a1", qty: 5000 }]) });
  assert.ok(big.ok);
  assert.equal(big.body.items[0].qty, 999);
  const none = buildApiOrder({ fields: checkout, cart: true, lite, input: input([]) });
  assert.deepEqual(none, { ok: false, error: "Your cart is empty." });
});

test("an enquiry: email by label, the item it is about goes first in the message", () => {
  const r = buildApiOrder({
    fields: ["Full name", "Email", "Message"],
    cart: false,
    lite: [],
    input: { values: { "Full name": "Sana", Email: "sana@x.com", Message: "Is it available?" }, about: "House on Main Road" },
  });
  assert.ok(r.ok);
  assert.equal(r.body.kind, "inquiry");
  assert.equal(r.body.email, "sana@x.com");
  assert.equal(r.body.message, "About: House on Main Road\nMessage: Is it available?");
  assert.equal(r.body.items, undefined);
});

test("missing or bad fields give a clear message", () => {
  const base = { fields: checkout, cart: false, lite: [] };
  assert.deepEqual(buildApiOrder({ ...base, input: { values: { ...values, Phone: "" } } }), { ok: false, error: "Please fill in: Phone" });
  assert.deepEqual(buildApiOrder({ ...base, input: { values: { ...values, Phone: "abc" } } }), { ok: false, error: "Enter a valid phone number." });
  assert.equal(buildApiOrder({ ...base, input: { values: { ...values, "Full name": "A" } } }).ok, false);
  assert.equal(buildApiOrder({ ...base, input: "nonsense" }).ok, false);
  assert.equal(buildApiOrder({ fields: ["Full name", "Email"], cart: false, lite: [], input: { values: { "Full name": "Ali", Email: "nope" } } }).ok, false);
});

test("the message is cut at 1000 characters and the bot trap field is passed on", () => {
  const long = "x".repeat(300);
  const r = buildApiOrder({
    fields: ["Full name", "Phone", "A", "B", "C", "D", "E"],
    cart: false,
    lite: [],
    input: { values: { "Full name": "Ali", Phone: "0300123456", A: long, B: long, C: long, D: long, E: long }, website: "http://spam" },
  });
  assert.ok(r.ok);
  assert.equal(r.body.message.length, 1000);
  assert.equal(r.body.website, "http://spam");
});

test("sendOrder: ok, error from the server, and no connection", async () => {
  const form = { values: {}, about: "", items: [], website: "" };
  const json = (status, body) => async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  assert.deepEqual(await sendOrder("shop1", form, json(201, { ok: true, ref: "SP-000123" })), { ok: true, ref: "SP-000123" });
  assert.deepEqual(await sendOrder("shop1", form, json(400, { error: "Enter a valid phone number." })), { ok: false, error: "Enter a valid phone number." });
  const bad = await sendOrder("shop1", form, async () => new Response("<html>", { status: 502 }));
  assert.equal(bad.ok, false);
  const down = await sendOrder("shop1", form, async () => {
    throw new Error("offline");
  });
  assert.equal(down.ok, false);
  let seen = "";
  await sendOrder("my shop", form, async (url) => {
    seen = url;
    return new Response("{}", { status: 400 });
  });
  assert.equal(seen, "/api/orders/my%20shop");
});
