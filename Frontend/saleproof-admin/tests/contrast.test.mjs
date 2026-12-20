import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Reads the "Contrast pass" block of globals.css and checks WCAG contrast of the colors it defines,
// so a later edit that makes text or status colors hard to read fails here.
const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8").replace(/\r/g, "");
const start = css.indexOf("/* ---------- Contrast pass");
assert.ok(start >= 0, "Contrast pass block is missing from globals.css");
const pass = css.slice(start);

function tokens(selector) {
  const i = pass.indexOf(selector + " {");
  assert.ok(i >= 0, "missing " + selector);
  const body = pass.slice(i, pass.indexOf("}", i));
  const out = {};
  for (const m of body.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function lum(h) {
  const [r, g, b] = rgb(h).map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function ratio(a, b) {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
function mix(fgList, bg, alpha) {
  const f = fgList.split(",").map((n) => Number(n.trim()));
  const b = rgb(bg);
  return "#" + f.map((c, i) => Math.round(c * alpha + b[i] * (1 - alpha)).toString(16).padStart(2, "0")).join("");
}

for (const [name, selector] of [["light", ':root[data-theme="light"]'], ["dark", ':root[data-theme="dark"]']]) {
  const t = tokens(selector);

  test(name + ": body text is easy to read on cards and on the page", () => {
    for (const k of ["text", "text-2"]) {
      assert.ok(ratio(t[k], t.surface) >= 7, k + " on surface");
      assert.ok(ratio(t[k], t.bg) >= 7, k + " on page");
    }
  });

  test(name + ": muted text passes AA on cards and on the page", () => {
    assert.ok(ratio(t.muted, t.surface) >= 4.5, "muted on surface");
    assert.ok(ratio(t.muted, t.bg) >= 4.5, "muted on page");
  });

  test(name + ": card borders are visible, but not harsh", () => {
    const r = ratio(t.border, t.surface);
    assert.ok(r >= 1.5 && r <= 3, "border vs surface is " + r.toFixed(2));
  });

  test(name + ": status colors pass AA on their tinted badge", () => {
    for (const s of ["ok", "warn", "info"]) {
      assert.ok(ratio(t[s], mix(t[s + "-rgb"], t.surface, Number(t.tint))) >= 4.5, s + " badge on surface");
    }
    assert.ok(ratio(t.danger, t.surface) >= 4.5, "danger on surface");
  });

  test(name + ": accent colors are readable", () => {
    assert.ok(ratio(t["on-secondary"], t.secondary) >= 4.5, "button text on secondary");
    assert.ok(ratio(t["secondary-dark"], t["secondary-light"]) >= 4.5, "active nav text");
    assert.ok(ratio(t.primary, t["primary-light"]) >= 4.5, "primary on its light tint");
    assert.ok(ratio("#ffffff", t["switch-on"]) >= 4.5, "switch knob on");
    assert.ok(ratio("#ffffff", t["switch-off"]) >= 4.5, "switch knob off");
  });
}