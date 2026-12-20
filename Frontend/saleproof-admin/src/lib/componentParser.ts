// Extracts the main component, demo, extra files and packages from 21st.dev (and similar) prompts.

export interface PFile {
  name: string;
  code: string;
}
export type CategoryGuess = "Background" | "Border" | "Button" | "Other";

export interface ParsedComponent {
  fileName: string;
  source: string;
  demo: string;
  files: PFile[];
  packages: string[];
  suggestedName: string;
  suggestedCategory: CategoryGuess;
  warnings: string[];
}

const FILE_RE = /^\s*([A-Za-z0-9_\-./[\]()@]+\.(?:tsx|jsx|ts|js|mjs|cjs|css|json))\s*$/;
const SHELL = new Set(["bash", "sh", "shell", "zsh", "powershell", "ps1", "console", "cmd", "terminal", "text", "txt"]);
const NPM_RE = /^(@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*$/i;

export function rootPackage(spec: string): string {
  const p = spec.split("/");
  return spec.startsWith("@") ? p.slice(0, 2).join("/") : (p[0] ?? spec);
}

export function baseName(n: string): string {
  return (n.split("/").pop() ?? n).replace(/\.(tsx|jsx|ts|js|mjs|cjs|css|json)$/i, "");
}

export function findImports(code: string): string[] {
  const out = new Set<string>();
  const re = /(?:\bfrom\s*|\bimport\s*\(?\s*)["']([^"']+)["']/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(code)) !== null) {
    if (m[1]) out.add(m[1]);
  }
  return Array.from(out);
}

export function isLocalSpec(spec: string): boolean {
  return spec.startsWith("@/") || spec.startsWith(".") || spec.startsWith("/");
}

export function isReactSpec(spec: string): boolean {
  return spec === "react" || spec === "react-dom" || spec.startsWith("react/") || spec.startsWith("react-dom/");
}

export function detectPackages(code: string): string[] {
  const set = new Set<string>();
  for (const spec of findImports(code)) {
    if (isLocalSpec(spec) || isReactSpec(spec) || spec.startsWith("next/") || spec === "next-themes") continue;
    set.add(rootPackage(spec));
  }
  return Array.from(set).sort();
}

function hintPackages(shell: string[]): string[] {
  const skip = new Set(["npm", "npx", "yarn", "pnpm", "bun", "install", "i", "add", "dlx", "create"]);
  const out = new Set<string>();
  for (const blk of shell) {
    for (const line of blk.split("\n")) {
      for (let tok of line.split(/[\s,]+/)) {
        tok = tok.trim();
        if (!tok || tok.startsWith("-") || skip.has(tok.toLowerCase())) continue;
        const at = tok.lastIndexOf("@");
        if (at > 0) tok = tok.slice(0, at);
        if (NPM_RE.test(tok)) out.add(tok);
      }
    }
  }
  return Array.from(out);
}

type Exp = { kind: "default" | "named"; name: string } | null;

function detectExport(src: string): Exp {
  const d = /export\s+default\s+(?:async\s+)?(?:function|class)\s+([A-Za-z_$][\w$]*)/.exec(src);
  if (d && d[1]) return { kind: "default", name: d[1] };
  if (/export\s+default\s+/.test(src)) return { kind: "default", name: "Component" };
  const n = /export\s*\{([^}]*)\}/.exec(src);
  if (n && n[1]) {
    const first = n[1]
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)[0];
    if (first) {
      const nm = (first.split(/\s+as\s+/).pop() ?? first).trim();
      if (nm === "default") return { kind: "default", name: "Component" };
      return { kind: "named", name: nm };
    }
  }
  const c = /export\s+(?:const|function|class)\s+([A-Za-z_$][\w$]*)/.exec(src);
  if (c && c[1]) return { kind: "named", name: c[1] };
  return null;
}

function clean(lines: string[]): string {
  return (
    lines
      .join("\n")
      .replace(/^\s*\n+/, "")
      .replace(/\s+$/, "") + "\n"
  );
}

function titleCase(base: string): string {
  return base
    .split(/[-_ ]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function guessCategory(base: string): CategoryGuess {
  const s = base.toLowerCase();
  if (/(background|shader|gradient|aurora|particle|noise|mesh|wave|spotlight|grid|starfield|nebula|halftone)/.test(s)) return "Background";
  if (/(border|outline|trail)/.test(s)) return "Border";
  if (/(button|btn|cta)/.test(s)) return "Button";
  return "Other";
}

export function parseComponentText(raw: string): ParsedComponent {
  const warnings: string[] = [];
  const text = raw.replace(/\r\n?/g, "\n");

  // 1. code fences. From bash/shell blocks only package hints are used.
  const codeBlocks: string[] = [];
  const shellBlocks: string[] = [];
  const fre = /```([A-Za-z0-9_+-]*)[ \t]*\n([\s\S]*?)```/g;
  let m: RegExpExecArray | null;
  while ((m = fre.exec(text)) !== null) {
    const lang = (m[1] ?? "").toLowerCase();
    const blk = m[2] ?? "";
    if (SHELL.has(lang)) shellBlocks.push(blk);
    else codeBlocks.push(blk);
  }
  const body = codeBlocks.length ? codeBlocks.join("\n") : shellBlocks.length ? "" : text;

  // 2. file headers (ek line jo sirf "something.tsx" ho)
  type F = { name: string; lines: string[] };
  const found: F[] = [];
  let cur: F | null = null;
  for (const line of body.split("\n")) {
    const h = FILE_RE.exec(line);
    if (h && h[1]) {
      cur = { name: h[1], lines: [] };
      found.push(cur);
    } else if (cur) {
      cur.lines.push(line);
    }
  }

  let fileName = "component.tsx";
  let source = "";
  let demo = "";
  let files: PFile[] = [];

  if (found.length === 0) {
    source = body.trim() ? clean(body.split("\n")) : "";
    if (source) warnings.push("File name not found, 'component.tsx' was used. You can fix it by hand below.");
    else warnings.push("No code found.");
  } else {
    const list: PFile[] = found.map((f) => ({ name: f.name, code: clean(f.lines) }));
    const nb = (n: string) => n.split("/").pop() ?? n;
    const isDemo = (n: string) => /^demo\.(tsx|jsx|ts|js)$/i.test(nb(n));
    const isTw = (n: string) => /^tailwind\.config\./i.test(nb(n));
    const isCss = (n: string) => /\.css$/i.test(nb(n));
    const isCode = (n: string) => /\.(tsx|jsx|ts|js|mjs|cjs)$/i.test(nb(n)) && !isTw(n) && !isDemo(n);

    const demoFile = list.find((f) => isDemo(f.name));
    const codeFiles = list.filter((f) => isCode(f.name));

    let main: PFile | undefined;
    if (demoFile) {
      const specs = findImports(demoFile.code).filter(isLocalSpec).map(baseName);
      main = codeFiles.find((f) => specs.includes(baseName(f.name)));
    }
    if (!main) main = codeFiles.find((f) => /\.(tsx|jsx)$/i.test(f.name)) ?? codeFiles[0];

    if (main) {
      fileName = main.name;
      source = main.code;
    } else {
      warnings.push("Component file not found.");
    }
    if (demoFile) demo = demoFile.code;

    files = list.filter((f) => f !== main && f !== demoFile && (isCode(f.name) || isTw(f.name) || isCss(f.name)));
    if (files.length) warnings.push("Extra files included in the preview: " + files.map((f) => f.name).join(", "));
  }

  const base = baseName(fileName);

  // 3. If there is no demo, create one
  if (source && !demo.trim()) {
    const ex = detectExport(source);
    const spec = "@/components/ui/" + base;
    if (ex && ex.kind === "default") {
      demo = 'import Component from "' + spec + '";\n\nexport default function Demo() {\n  return <Component />;\n}\n';
    } else if (ex) {
      demo = "import { " + ex.name + ' } from "' + spec + '";\n\nexport default function Demo() {\n  return <' + ex.name + " />;\n}\n";
    } else {
      warnings.push("No export found in the component, so a demo could not be created automatically.");
    }
    if (demo) warnings.push("demo.tsx was not found, so one was created automatically.");
  }

  const all = [source, demo, ...files.filter((f) => /\.(tsx|jsx|ts|js|mjs|cjs)$/i.test(f.name)).map((f) => f.code)].join("\n");
  const pk = new Set<string>([...detectPackages(all), ...hintPackages(shellBlocks)]);

  return {
    fileName,
    source,
    demo,
    files,
    packages: Array.from(pk).sort(),
    suggestedName: titleCase(base),
    suggestedCategory: guessCategory(base),
    warnings,
  };
}
