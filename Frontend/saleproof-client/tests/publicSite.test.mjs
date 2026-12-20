import test from "node:test";
import assert from "node:assert/strict";
import { fetchPublicSite, toAds, toSettings } from "../src/lib/publicApi.ts";
import { feature, themeAttrs } from "../src/lib/settings.ts";
import { pickAd } from "../src/lib/ads.ts";

const live = {
  content: { "nav.home": { en: "Home", ur: "ÛÙˆÙ…" }, bad: { en: 1 } },
  theme: { primary: "#112233", radius: 8, font: "serif", mode: "dark", logo: null },
  features: { dark: true, urdu: false, "ad-top": true, junk: "yes" },
  ads: [
    { id: "a1", title: "Sale", text: "50% off", image: "", link: "https://example.com", slot: "top" },
    { id: "a2", title: "Odd", text: "", image: "", link: "https://example.com", slot: "sidebar" },
  ],
  updatedAt: null,
};
const okFetch =
  (body, status = 200, seen = []) =>
  async (url) => {
    seen.push(url);
    return new Response(JSON.stringify(body), { status });
  };

test("site settings are read and checked", async () => {
  const seen = [];
  const r = await fetchPublicSite("http://api", "shop_1", okFetch(live, 200, seen));
  assert.equal(seen[0], "http://api/public/site?shop=shop_1");
  assert.deepEqual(r.settings.theme, { primary: "#112233", radius: 8, font: "serif", mode: "dark", logo: null });
  assert.deepEqual(r.settings.content, { "nav.home": { en: "Home", ur: "ÛÙˆÙ…" } });
  assert.deepEqual(r.settings.features, { dark: true, urdu: false, "ad-top": true });
  assert.equal(r.ads.length, 1);
  assert.equal(r.ads[0].slot, "top");
});

test("the client helpers work on the API values", async () => {
  const r = await fetchPublicSite("http://api", undefined, okFetch(live));
  const site = { generated: "", baseDomain: "x", shops: [], datasets: {}, assign: {}, settings: r.settings, ads: r.ads };
  assert.equal(feature(site, "urdu", true), false);
  assert.equal(site.settings.content["nav.home"].en, "Home");
  assert.equal(themeAttrs(site).vars["--brand"], "#112233");
  assert.equal(themeAttrs(site).dataTheme, "dark");
  assert.equal(pickAd(site, "shop_1", "top").id, "a1");
  assert.equal(pickAd(site, "shop_1", "inline"), null);
});

test("no shop id means no query; a bad id is not sent", async () => {
  const seen = [];
  await fetchPublicSite("http://api", undefined, okFetch(live, 200, seen));
  await fetchPublicSite("http://api", "bad id/..", okFetch(live, 200, seen));
  assert.deepEqual(seen, ["http://api/public/site", "http://api/public/site"]);
});

test("errors and odd answers give null or empty values, never a crash", async () => {
  assert.equal(await fetchPublicSite("http://api", "s1", okFetch({}, 500)), null);
  assert.equal(await fetchPublicSite("http://api", "s1", okFetch([1, 2])), null);
  assert.equal(
    await fetchPublicSite("http://api", "s1", async () => {
      throw new Error("ECONNREFUSED");
    }),
    null,
  );
  assert.deepEqual(toSettings(null), {});
  assert.deepEqual(toAds({ ads: "no" }), []);
  assert.equal(toSettings({ theme: null }).theme, undefined);
});
