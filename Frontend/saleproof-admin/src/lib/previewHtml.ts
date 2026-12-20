// Compiles the component + demo + extra files in the browser (sucrase)
// and builds the HTML for the sandboxed iframe. Packages: esm.sh. Tailwind: play CDN.

import { findImports, isLocalSpec, isReactSpec, baseName } from "./componentParser";
import type { PFile } from "./componentParser";
import { SHIMS, UI_NAMES } from "./previewShims";

export interface PreviewInput {
  source: string;
  demo: string;
  fileName: string;
  files?: PFile[];
  dark: boolean;
}
export interface PreviewResult {
  html: string;
  warnings: string[];
}

const REACT = "18.3.1";
const EXT = "?external=react,react-dom";
const CODE_RE = /\.(tsx|jsx|ts|js|mjs|cjs)$/i;

const BASE_CSS =
  ":root{--background:0 0% 100%;--foreground:222 47% 11%;--card:0 0% 100%;--card-foreground:222 47% 11%;--popover:0 0% 100%;--popover-foreground:222 47% 11%;--primary:222 47% 11%;--primary-foreground:210 40% 98%;--secondary:210 40% 96%;--secondary-foreground:222 47% 11%;--muted:210 40% 96%;--muted-foreground:215 16% 47%;--accent:210 40% 96%;--accent-foreground:222 47% 11%;--destructive:0 84% 60%;--destructive-foreground:210 40% 98%;--border:214 32% 91%;--input:214 32% 91%;--ring:222 47% 11%;--radius:.5rem}" +
  ".dark{--background:222 47% 7%;--foreground:210 40% 98%;--card:222 47% 9%;--card-foreground:210 40% 98%;--popover:222 47% 9%;--popover-foreground:210 40% 98%;--primary:210 40% 98%;--primary-foreground:222 47% 11%;--secondary:217 33% 17%;--secondary-foreground:210 40% 98%;--muted:217 33% 17%;--muted-foreground:215 20% 65%;--accent:217 33% 17%;--accent-foreground:210 40% 98%;--border:217 33% 17%;--input:217 33% 17%;--ring:212 27% 84%}" +
  "html,body{margin:0;padding:0}body{background:hsl(var(--background));color:hsl(var(--foreground));font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif}";

// Tailwind config: shadcn colors + the tailwind.config from the prompt (if there was one)
const TW_JS = [
  "(function(){",
  'window.process=window.process||{env:{NODE_ENV:"production"}};',
  "window.__pre=window.__pre||[];",
  'var P=JSON.parse(document.getElementById("payload").textContent);',
  "function merge(a,b){for(var k in b){if(b[k]&&typeof b[k]==='object'&&!Array.isArray(b[k])&&a[k]&&typeof a[k]==='object')merge(a[k],b[k]);else a[k]=b[k]}return a}",
  'if(!window.tailwind){window.__pre.push(["warn","Tailwind CDN did not load (check your internet)."]);return}',
  'var c={};["background","foreground","border","input","ring"].forEach(function(k){c[k]="hsl(var(--"+k+"))"});',
  '["card","popover","primary","secondary","muted","accent","destructive"].forEach(function(k){c[k]={DEFAULT:"hsl(var(--"+k+"))",foreground:"hsl(var(--"+k+"-foreground))"}});',
  'var base={darkMode:"class",theme:{extend:{colors:c,borderRadius:{lg:"var(--radius)",md:"calc(var(--radius) - 2px)",sm:"calc(var(--radius) - 4px)"}}}};',
  'if(P.tw){try{var u=(new Function("require","return ("+P.tw+")"))(function(){return function(){}});if(u){delete u.plugins;delete u.content;delete u.darkMode;merge(base,u)}}catch(e){window.__pre.push(["warn","tailwind.config could not be parsed: "+e.message])}}',
  "tailwind.config=base;",
  "})();",
].join("\n");

// Iframe bootstrap: console/error parent ko, importmap, css, render.
const BOOT_JS = [
  "(function(){",
  'var P=JSON.parse(document.getElementById("payload").textContent);',
  'function fmt(a){if(a instanceof Error)return a.stack||a.message;if(typeof a==="string")return a;try{return JSON.stringify(a)}catch(e){return String(a)}}',
  'function send(level,args){try{parent.postMessage({sp:"preview",level:level,text:Array.prototype.map.call(args,fmt).join(" ")},"*")}catch(e){}}',
  '["log","info","warn","error"].forEach(function(l){var o=console[l];console[l]=function(){send(l,arguments);o.apply(console,arguments)}});',
  "(window.__pre||[]).forEach(function(m){send(m[0],[m[1]])});",
  'window.addEventListener("error",function(e){send("error",[e.message+(e.lineno?" (line "+e.lineno+")":"")])});',
  'window.addEventListener("unhandledrejection",function(e){send("error",[e.reason||"Unhandled promise rejection"])});',
  'function blob(code){return URL.createObjectURL(new Blob([code],{type:"text/javascript"}))}',
  "var imports={};var urls={};",
  "Object.keys(P.cdn).forEach(function(k){imports[k]=P.cdn[k]});",
  'Object.keys(P.mods).forEach(function(id){urls[id]=blob(P.mods[id]);imports["@sp/"+id]=urls[id]});',
  'var s=document.createElement("script");s.type="importmap";s.textContent=JSON.stringify({imports:imports});document.head.appendChild(s);',
  'P.css.forEach(function(c){var st=document.createElement("style");if(/@apply|@layer/.test(c))st.type="text/tailwindcss";st.textContent=c;document.head.appendChild(st)});',
  'Promise.all([import("react"),import("react-dom/client"),import(urls["demo"])]).then(function(r){',
  "var React=r[0].default||r[0];var RD=r[1];var mod=r[2];",
  "var C=mod.default||mod.Demo||mod[Object.keys(mod)[0]];",
  'if(!C)throw new Error("demo.tsx has no default export.");',
  'RD.createRoot(document.getElementById("root")).render(React.createElement(C));',
  'send("info",["Preview rendered."]);',
  '}).catch(function(e){send("error",[e])});',
  "})();",
].join("\n");

async function compile(code: string, name: string): Promise<string> {
  const { transform } = await import("sucrase");
  const isTs = /\.ts$/i.test(name);
  const transforms: ("typescript" | "jsx")[] = isTs ? ["typescript"] : ["typescript", "jsx"];
  try {
    return transform(code, { transforms, jsxRuntime: "automatic", production: true }).code;
  } catch (e) {
    throw new Error("Compile error (" + name + "): " + (e instanceof Error ? e.message : String(e)), { cause: e });
  }
}

function extractConfig(code: string, warnings: string[]): string {
  const m = /(module\.exports\s*=|export\s+default|(?:const|let|var)\s+[A-Za-z_$][\w$]*(?:\s*:\s*[A-Za-z_$][\w$.<>]*)?\s*=)\s*/.exec(code);
  const from = m ? m.index + m[0].length : 0;
  const start = code.indexOf("{", from);
  if (start < 0) {
    warnings.push("No object found in tailwind.config.");
    return "";
  }
  let depth = 0;
  let q = "";
  for (let i = start; i < code.length; i++) {
    const ch = code.charAt(i);
    if (q) {
      if (ch === "\\") {
        i++;
        continue;
      }
      if (ch === q) q = "";
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      q = ch;
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return code.slice(start, i + 1);
    }
  }
  warnings.push("tailwind.config could not be fully parsed.");
  return "";
}

function cleanCss(code: string): string {
  return code.replace(/^\s*@tailwind\s+[a-z]+\s*;?\s*$/gim, "");
}

export async function buildPreview(inp: PreviewInput): Promise<PreviewResult> {
  const warnings: string[] = [];
  const extras = inp.files ?? [];
  const nb = (n: string) => n.split("/").pop() ?? n;

  // raw modules: id -> {name, code}
  const raw: Record<string, { name: string; code: string }> = {};
  const provided: Record<string, string> = {};
  raw["main"] = { name: inp.fileName, code: inp.source };
  provided[baseName(inp.fileName)] = "main";

  const cssList: string[] = [];
  let tw = "";
  extras.forEach((f, i) => {
    const b = nb(f.name);
    if (/^tailwind\.config\./i.test(b)) {
      tw = extractConfig(f.code, warnings);
    } else if (/\.css$/i.test(b)) {
      cssList.push(cleanCss(f.code));
    } else if (CODE_RE.test(b)) {
      const id = "f" + i;
      raw[id] = { name: f.name, code: f.code };
      const bn = baseName(f.name);
      if (!provided[bn]) provided[bn] = id;
    }
  });

  const mods: Record<string, string> = {};
  const addShim = (id: string): string => {
    const code = SHIMS[id];
    if (code && !mods[id]) mods[id] = code;
    return id;
  };
  addShim("utils");

  const shimId = (spec: string): string | null => {
    if (spec === "next/image") return "next-image";
    if (spec === "next/link") return "next-link";
    if (spec === "next/navigation") return "next-navigation";
    if (spec === "next-themes") return "next-themes";
    if (!isLocalSpec(spec)) return null;
    const b = baseName(spec);
    if (b === "utils" || b === "cn") return "utils";
    if (UI_NAMES.includes(b)) return "ui-" + b;
    return null;
  };

  const resolve = (spec: string): string => {
    const b = baseName(spec);
    const hit = provided[b];
    if (hit && isLocalSpec(spec)) return hit;
    const sh = shimId(spec);
    if (sh) return addShim(sh);
    if (/\.css$/i.test(spec)) {
      mods["empty"] = "export default {};";
      return "empty";
    }
    const id = "missing-" + b.replace(/[^A-Za-z0-9_-]/g, "_");
    if (!mods[id]) {
      mods[id] = "throw new Error(" + JSON.stringify("Not available in preview: " + spec) + ");";
      warnings.push("'" + spec + "' is not available in the preview. If the prompt had this file, include it in the paste.");
    }
    return id;
  };

  const rewrite = (code: string): string =>
    code.replace(/((?:\bfrom\s*|\bimport\s*\(?\s*)["'])([^"']+)(["'])/g, (m0: string, a: string, spec: string, c: string) => {
      if (isLocalSpec(spec) || spec.startsWith("next/") || spec === "next-themes") return a + "@sp/" + resolve(spec) + c;
      return m0;
    });

  const cdnSpecs = new Set<string>();
  const reactSpecs = new Set<string>();
  const collect = (rw: string) => {
    for (const s of findImports(rw)) {
      if (s.startsWith("@sp/")) continue;
      if (isReactSpec(s)) reactSpecs.add(s);
      else cdnSpecs.add(s);
    }
  };

  for (const id of Object.keys(raw)) {
    const r = raw[id];
    if (!r) continue;
    const rw = rewrite(r.code);
    collect(rw);
    mods[id] = await compile(rw, r.name);
  }
  const demoRw = rewrite(inp.demo);
  collect(demoRw);
  mods["demo"] = await compile(demoRw, "demo.tsx");

  const cdn: Record<string, string> = {
    react: "https://esm.sh/react@" + REACT,
    "react/jsx-runtime": "https://esm.sh/react@" + REACT + "/jsx-runtime",
    "react-dom": "https://esm.sh/react-dom@" + REACT + "?external=react",
    "react-dom/client": "https://esm.sh/react-dom@" + REACT + "/client?external=react",
    clsx: "https://esm.sh/clsx",
    "tailwind-merge": "https://esm.sh/tailwind-merge",
  };
  reactSpecs.forEach((s) => {
    if (cdn[s]) return;
    if (s.startsWith("react-dom/")) cdn[s] = "https://esm.sh/react-dom@" + REACT + s.slice("react-dom".length) + "?external=react";
    else if (s.startsWith("react/")) cdn[s] = "https://esm.sh/react@" + REACT + s.slice("react".length);
  });
  cdnSpecs.forEach((s) => {
    if (!cdn[s]) cdn[s] = "https://esm.sh/" + s + EXT;
  });

  const payload = JSON.stringify({ cdn, mods, css: cssList, tw }).replace(/</g, "\\u003c");

  const html =
    "<!doctype html><html" +
    (inp.dark ? ' class="dark"' : "") +
    '><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<script id="payload" type="application/json">' +
    payload +
    "</script>" +
    '<script src="https://cdn.tailwindcss.com"></script>' +
    "<style>" +
    BASE_CSS +
    "</style>" +
    "<script>" +
    TW_JS +
    "</script>" +
    '</head><body><div id="root"></div>' +
    "<script>" +
    BOOT_JS +
    "</script></body></html>";

  return { html, warnings };
}
