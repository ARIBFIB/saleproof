import test from "node:test";
import assert from "node:assert/strict";
import { analyze, autoMap, suggestLayout } from "../src/lib/datasets.ts";

const run = (rows) => {
  const fields = analyze(rows);
  const layout = suggestLayout(fields);
  return { layout, map: autoMap(layout, fields) };
};

test("a short hint matches a whole word only (nearby is not an author)", () => {
  const { map } = run([{ title: "Post", excerpt: "Text", nearby: "x", baby: "y" }]);
  assert.equal(map.author, "");
});

test("snake_case, camelCase and spaced names match the same way", () => {
  const a = run([{ product_name: "A", unit_price: 5, product_image: "https://a.com/x.png", in_stock: 4, Category: "c" }]);
  const b = run([{ productName: "A", unitPrice: 5, imageUrl: "https://a.com/x.png", stockQty: 4 }]);
  assert.equal(a.layout, "store");
  assert.deepEqual([a.map.name, a.map.price, a.map.image, a.map.stock], ["product_name", "unit_price", "product_image", "in_stock"]);
  assert.equal(b.layout, "store");
  assert.deepEqual([b.map.name, b.map.price, b.map.image, b.map.stock], ["productName", "unitPrice", "imageUrl", "stockQty"]);
});

test("Roman Urdu headers still match", () => {
  const { layout, map } = run([{ naam: "A", qeemat: 5, tasveer: "", category: "c", stock: 3, shehar: "Lahore" }]);
  assert.equal(layout, "store");
  assert.deepEqual([map.name, map.price, map.image], ["naam", "qeemat", "tasveer"]);
});

test("phone is found from the values when the column name says nothing", () => {
  const { layout, map } = run([{ "Full Name": "Ali", "Contact No": "0300 1234567", "E-mail": "a@b.com", Town: "Lahore" }]);
  assert.equal(layout, "contacts");
  assert.equal(map.name, "Full Name");
  assert.equal(map.phone, "Contact No");
  assert.equal(map.email, "E-mail");
  assert.equal(map.city, "Town");
});

test("existing simple cases are unchanged", () => {
  const jobs = run([{ "Job Title": "Dev", Employer: "X", Salary: "50k", "Job Type": "Full time", City: "Lahore" }]);
  assert.equal(jobs.layout, "jobs");
  assert.equal(jobs.map.company, "Employer");
  const docs = run([{ Name: "Dr A", Speciality: "ENT", Phone: "0300 1234567", City: "Lahore", Rating: 4.5 }]);
  assert.equal(docs.layout, "services");
  assert.equal(docs.map.category, "Speciality");
});
