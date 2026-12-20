import test from "node:test";
import assert from "node:assert/strict";
import { fetchPublicDownloads, toDownloads } from "../src/lib/publicDownloads.ts";

const body = {
  count: 3,
  items: [
    {
      id: "d1",
      title: "Desktop app",
      desc: "For Windows",
      version: "1.2",
      platform: "windows",
      size: 5242880,
      url: "/public/downloads/d1/file",
      publishedAt: null,
    },
    {
      id: "d2",
      title: "Play Store",
      desc: "",
      version: "",
      platform: "android",
      size: 0,
      url: "https://play.google.com/store/apps/details?id=x",
      publishedAt: null,
    },
    { id: "d3", title: "Bad link", desc: "", version: "", platform: "other", size: 0, url: "javascript:alert(1)", publishedAt: null },
  ],
};
const okFetch =
  (b, status = 200, seen = []) =>
  async (url) => {
    seen.push(url);
    return new Response(JSON.stringify(b), { status });
  };

test("files get the public API address, links stay as they are, bad links are dropped", async () => {
  const seen = [];
  const list = await fetchPublicDownloads("http://api:4000", "https://api.example.com", okFetch(body, 200, seen));
  assert.equal(seen[0], "http://api:4000/public/downloads");
  assert.equal(list.length, 2);
  assert.equal(list[0].href, "https://api.example.com/public/downloads/d1/file");
  assert.equal(list[0].external, false);
  assert.equal(list[0].size, 5242880);
  assert.equal(list[1].href, "https://play.google.com/store/apps/details?id=x");
  assert.equal(list[1].external, true);
});

test("public address defaults to the server address", async () => {
  const list = await fetchPublicDownloads("http://localhost:4000", undefined, okFetch(body));
  assert.equal(list[0].href, "http://localhost:4000/public/downloads/d1/file");
});

test("an empty list is a real answer, an error is null", async () => {
  assert.deepEqual(await fetchPublicDownloads("http://api", "http://api", okFetch({ items: [], count: 0 })), []);
  assert.equal(await fetchPublicDownloads("http://api", "http://api", okFetch({}, 500)), null);
  assert.equal(await fetchPublicDownloads("http://api", "http://api", okFetch([1])), null);
  assert.equal(
    await fetchPublicDownloads("http://api", "http://api", async () => {
      throw new Error("ECONNREFUSED");
    }),
    null,
  );
  assert.deepEqual(toDownloads({ items: "no" }, "http://api"), []);
});
