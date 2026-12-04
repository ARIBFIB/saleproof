# change17.ps1 - Admin Assistant (built-in chatbot for signed-in admins)
#
# What this does:
#   1. NEW  src\lib\assistant.ts            the assistant "brain": guide to every admin page, live facts,
#                                           role checks, optional backend call (POST /assistant/chat)
#   2. NEW  src\components\AdminAssistant.tsx   floating chat button + chat panel
#   3. EDIT src\components\AppShell.tsx     renders <AdminAssistant /> (2 small lines)
#   4. EDIT src\app\globals.css             styles for the assistant (uses your existing colors/tokens)
#   5. EDIT .env.example                    documents NEXT_PUBLIC_ASSISTANT_MODE (optional)
#
# Security rules built in:
#   - Only shown when a valid admin session exists (same session the dashboard already requires).
#   - Answers follow your roles: pages your role cannot open are never described with data,
#     and live numbers (shops, ads, downloads...) are only shown for pages your role can open.
#   - It never reads or shows passwords, tokens, API keys, Integrations credentials or other admins' details.
#   - No API key is ever placed in the browser. Real AI goes through your backend (see notes at the end).
#
# Run from the saleproof-admin folder:   .\change17.ps1
# Safe to run twice. If any expected text is not found, NOTHING is changed.
# Originals are copied to _backup\change17-<time>\ so you can copy them back.

$ErrorActionPreference = 'Stop'

$root = $PSScriptRoot
if (-not $root) { $root = (Get-Location).Path }
if (-not (Test-Path -LiteralPath (Join-Path $root 'src'))) {
    Write-Host "Run this from the saleproof-admin folder (src folder not found)." -ForegroundColor Red
    exit 1
}
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Read-File([string]$rel) {
    $p = Join-Path $root $rel
    if (-not (Test-Path -LiteralPath $p)) { throw "Missing file: $rel" }
    $raw = [System.IO.File]::ReadAllText($p)
    $t = ($raw -replace "`r+`n", "`n") -replace "`r", "`n"
    [pscustomobject]@{ Rel = $rel; Path = $p; Text = $t; Crlf = ($raw -match "`r`n") }
}

function Count-Of([string]$text, [string]$needle) {
    return ($text.Split(@($needle), [System.StringSplitOptions]::None)).Count - 1
}

function Replace-Once([string]$text, [string]$old, [string]$new, [string]$label) {
    $n = Count-Of $text $old
    if ($n -ne 1) { throw "Cannot patch ($label): expected 1 match, found $n. Nothing was changed." }
    return $text.Replace($old, $new)
}

$plan = New-Object System.Collections.ArrayList
function Add-Plan([string]$rel, [string]$text, [bool]$crlf) {
    [void]$plan.Add([pscustomobject]@{ Rel = $rel; Text = $text; Crlf = $crlf })
}

# ---------------------------------------------------------------- file contents

$ASSISTANT_TS = @'
"use client";

import { adState, loadAds } from "@/lib/ads";
import { api, ApiError } from "@/lib/api";
import { AUTH_MODE } from "@/lib/auth";
import { loadDownloads } from "@/lib/downloads";
import { loadMedia } from "@/lib/media";
import { MODULES, type ModuleId } from "@/lib/modules";
import { NAV, findNav } from "@/lib/nav";
import { OWNER_ONLY, canOpen, type AppRole } from "@/lib/permissions";
import { loadPending, loadStore } from "@/lib/releases";
import { loadShops } from "@/lib/shops";

// Admin Assistant "brain".
// - local mode (default): answers from a built-in guide + live facts from this admin. Nothing leaves the browser.
// - api mode: NEXT_PUBLIC_ASSISTANT_MODE=api AND NEXT_PUBLIC_AUTH_MODE=api. The question goes to your backend
//   (POST /assistant/chat). The AI key stays on the server. If the backend fails, the local guide answers.

export type ChatLink = { href: string; label: string };
export type ChatMsg = { id: string; from: "user" | "bot"; text: string; links?: ChatLink[]; topic?: string; at: number };
export type AssistantCtx = {
  role: AppRole;
  name: string;
  pathname: string;
  ready: boolean;
  isOn: (id: ModuleId) => boolean;
};
export type BotReply = { text: string; links?: ChatLink[]; topic?: string };

export const ASSISTANT_API: boolean = process.env.NEXT_PUBLIC_ASSISTANT_MODE === "api" && AUTH_MODE === "api";

type PageState = "ok" | "role" | "off";

function moduleOf(href: string) {
  return MODULES.find((m) => m.paths.some((p) => href === p || href.startsWith(p + "/")));
}

function pageState(ctx: AssistantCtx, href: string): PageState {
  if (!canOpen(ctx.role, href)) return "role";
  const m = moduleOf(href);
  if (m && ctx.ready && !ctx.isOn(m.id)) return "off";
  return "ok";
}

function isOwnerOnly(href: string): boolean {
  return OWNER_ONLY.some((p) => href === p || href.startsWith(p + "/"));
}

// Pages this admin can open right now (used for answers and sent to the backend).
export function allowedPages(ctx: AssistantCtx): { href: string; label: string; desc: string }[] {
  return NAV.filter((n) => pageState(ctx, n.href) === "ok").map((n) => ({ href: n.href, label: n.label, desc: n.desc }));
}

// Live numbers. Only areas the role may open. Never credentials, tokens, emails or other admins.
export function liveFacts(ctx: AssistantCtx): string[] {
  const out: string[] = [];
  try {
    if (canOpen(ctx.role, "/subdomain-manager")) {
      const s = loadShops();
      const live = s.filter((x) => x.status === "live").length;
      const pend = s.filter((x) => x.status === "pending").length;
      const paused = s.filter((x) => x.status === "paused").length;
      out.push("Shops: " + s.length + " total (" + live + " live, " + pend + " pending, " + paused + " paused).");
    }
    if (canOpen(ctx.role, "/media-library")) out.push("Media Library: " + loadMedia().length + " file(s).");
    if (canOpen(ctx.role, "/publish-center")) {
      const p = loadPending();
      out.push(p.length === 0 ? "Publish Center: no unpublished drafts." : "Publish Center: " + p.length + " unpublished draft(s): " + p.map((x) => x.title).join(", ") + ".");
      const st = loadStore();
      if (st.live) out.push("Live release on the client site: " + st.live + ".");
    }
    if (ctx.isOn("ads") && canOpen(ctx.role, "/ads-manager")) {
      const a = loadAds();
      out.push("Ads: " + a.length + " total, " + a.filter((x) => adState(x) === "live").length + " running now.");
    }
    if (ctx.isOn("downloads") && canOpen(ctx.role, "/downloads-manager")) {
      const d = loadDownloads();
      out.push("App Downloads: " + d.length + " item(s), " + d.filter((x) => x.published !== false).length + " published.");
    }
  } catch {
    /* data not readable: skip the facts */
  }
  return out;
}

// ---------------------------------------------------------------- built-in guide

type Topic = {
  id: string;
  title: string;
  keys: string[];
  href?: string; // page that is checked against the role and the Tools switches
  open?: string; // extra link, shown only when the role can open it
  text: string;
  steps?: string[];
  dyn?: (ctx: AssistantCtx) => string[];
};

const TOPICS: Topic[] = [
  {
    id: "overview", title: "Overview", href: "/", keys: ["overview", "dashboard", "home page", "start page"],
    text: "Overview is your home screen. It summarises shops, media, ads, downloads, drafts waiting to publish, growth charts and recent activity.",
  },
  {
    id: "status", title: "Status", keys: ["how many", "status", "stats", "summary", "right now", "currently", "pending", "drafts", "count", "total", "numbers", "latest"],
    text: "Here is where things stand (only areas your role can open):",
    dyn: (ctx) => liveFacts(ctx).map((f) => "- " + f),
  },
  {
    id: "content", title: "Content Manager", href: "/content-manager", keys: ["content", "text", "translation", "translate", "urdu", "english", "wording", "language"],
    text: "Content Manager edits the text shown on the client site, in English and Urdu. Changes are saved as a draft first and go live only after you publish.",
    steps: ["Open Content Manager.", "Pick the text you want to change and edit the English and Urdu versions.", "Save. The change becomes a draft.", "Open Publish Center and publish it."],
  },
  {
    id: "theme", title: "Theme Manager", href: "/theme-manager", keys: ["theme", "color", "colour", "font", "logo", "dark mode", "light mode", "branding"],
    text: "Theme Manager controls the client site's colors, fonts, logo and light/dark mode. Theme changes are drafts until published.",
    steps: ["Open Theme Manager.", "Change colors, fonts or the logo and check the preview.", "Save the draft.", "Publish it from Publish Center."],
  },
  {
    id: "media", title: "Media Library", href: "/media-library", keys: ["media", "image", "images", "photo", "photos", "gallery", "picture"],
    text: "Media Library is where you upload and manage images and files used across the client site.",
    steps: ["Open Media Library.", "Upload a file or pick an existing one.", "Use it in the page, ad or content that needs it."],
  },
  {
    id: "shops", title: "Subdomain Manager", href: "/subdomain-manager", keys: ["subdomain", "shop", "domain", "store", "city", "getsaleproof"],
    text: "Subdomain Manager creates shops and maps each one to a subdomain on getsaleproof.com. A subdomain needs 3-30 characters: lowercase letters, numbers and hyphens (no hyphen at the start or end), and names like www, admin, api or app are reserved. Shop status is Live, Pending or Paused.",
    steps: ["Open Subdomain Manager.", "Add a shop with its name and city.", "Check the suggested subdomain (it must be free and valid).", "Save. Set the status to Live when the shop is ready."],
  },
  {
    id: "publish", title: "Publish Center", href: "/publish-center", keys: ["publish", "release", "rollback", "roll back", "draft", "version", "go live", "live site", "undo"],
    text: "Publish Center is where saved drafts (content, theme, designs, downloads, data) are reviewed and sent live to the client site. Every publish creates a release version, and you can roll back to an earlier one.",
    steps: ["Open Publish Center and review the waiting drafts.", "Publish them (they become a new release version).", "If something is wrong, roll back to the previous release."],
    dyn: (ctx) => liveFacts(ctx).filter((f) => f.startsWith("Publish Center") || f.startsWith("Live release")).map((f) => "- " + f),
  },
  {
    id: "designer", title: "Component Designer", href: "/component-designer", keys: ["designer", "button", "buttons", "background", "backgrounds", "border", "borders", "animated", "animation"],
    text: "Component Designer lets you pick ready-made button designs, animated backgrounds and border styles for the client site, with a live preview before publishing.",
    steps: ["Open Component Designer.", "Choose a button, background or border design and watch the preview.", "Save it as a draft.", "Publish it from Publish Center."],
  },
  {
    id: "custom", title: "Add Component", href: "/add-component", keys: ["add component", "custom component", "21st", "21st.dev", "paste prompt"],
    text: "Add Component is an advanced tool: paste a prompt copied from 21st.dev, a preview is built, and the component is added to your library.",
    steps: ["Turn the tool on in Settings > Tools if it is off.", "Open Add Component and paste the prompt.", "Check the preview, then save it to the library."],
  },
  {
    id: "ads", title: "Ads Manager", href: "/ads-manager", keys: ["ads", "banner", "banners", "advert", "advertisement", "sponsor"],
    text: "Ads Manager creates banner ads (image, text, link) and decides where they show: at the top, inside lists, or on item pages. You can target all shops or only some, with start and end dates. An ad is Running, Paused, Scheduled or Ended.",
    steps: ["Open Ads Manager and create a banner.", "Choose the slot (top, inline or detail) and the shops.", "Set the dates, save, then publish."],
  },
  {
    id: "downloads", title: "App Downloads", href: "/downloads-manager", keys: ["download", "downloads", "apk", "exe", "ipa", "installer", "app file"],
    text: "App Downloads lets you upload .exe, .apk, .ipa or any file (up to 500 MB) or add a link, and shows it on the client site's Downloads page with platform label and size.",
    steps: ["Open App Downloads.", "Upload a file or paste an external https link.", "Add title, version and platform, then save.", "Publish it so it appears on the client site."],
  },
  {
    id: "data", title: "Data Manager", href: "/data-manager", keys: ["data manager", "dataset", "datasets", "json", "csv", "import", "table"],
    text: "Data Manager imports JSON or CSV data, lets you edit tables and map fields, and previews a dataset before publishing. It is an advanced tool.",
    steps: ["Open Data Manager and import a JSON or CSV file.", "Edit rows and map the fields.", "Preview how it looks, save, then publish."],
  },
  {
    id: "terminal", title: "Terminal", href: "/terminal", keys: ["terminal", "command", "commands", "command line", "shell"],
    text: "Terminal runs admin actions by typing commands instead of clicking. It is Owner-only and uses the same saved data as the pages.",
  },
  {
    id: "settings", title: "Settings", href: "/settings", keys: ["settings", "tools tab", "enable tool", "turn on", "turn off", "module", "modules", "optional tool", "optional tools"],
    text: "Settings has these tabs: Tools (switch optional tools on or off), Client features, Team & access, Integrations, and Backup & Export. Turning a tool off only hides it: saved data is kept and the live client site does not change.",
    steps: ["Open Settings.", "Go to the Tools tab.", "Switch the tool on. It then appears in the sidebar."],
  },
  {
    id: "features", title: "Feature Toggles", href: "/feature-toggles", keys: ["feature", "features", "toggle", "toggles"],
    text: "Feature Toggles turn client-site features on or off. Changes are drafts until you publish them.",
  },
  {
    id: "integrations", title: "Integrations", href: "/integrations", keys: ["integration", "integrations", "payment", "payments", "messaging", "backend credentials"],
    text: "Integrations holds payment, login, ads, messaging and backend settings. It is Owner-only. For safety I never show or handle credentials in this chat.",
  },
  {
    id: "roles", title: "Roles and access", open: "/admin-users", keys: ["role", "roles", "owner", "editor", "viewer", "permission", "permissions", "access", "admin user", "admin users", "team", "my role", "who can"],
    text: "There are three roles. Owner can open everything. Editor can change content but cannot open the Owner-only pages (Admin Users, Integrations, Backup & Restore, Terminal), and an Owner can block more pages for Editors and Viewers in Admin Users > Page access. Viewer is read-only: buttons that change data are disabled.",
    dyn: (ctx) => {
      const names = allowedPages(ctx).map((p) => p.label);
      return ["Your role is " + ctx.role + ". Pages you can open now: " + (names.length ? names.join(", ") : "none") + "."];
    },
  },
  {
    id: "backup", title: "Backup & Export", open: "/backup", keys: ["backup", "restore", "export", "site data", "site-data", "save everything"],
    text: "Settings > Backup & Export has two parts. Export site data sends the published data to the client site (everyone who can open Subdomain Manager can use it). Backup & Restore saves everything from this admin to a file and brings it back from one (Owner only).",
    steps: ["Open Settings and choose the Backup & Export tab.", "Use Export site data to refresh the client site's data file.", "Owners can also create or restore a full backup file there."],
  },
  {
    id: "session", title: "Sign-in and session", keys: ["login", "log in", "sign in", "session", "logout", "log out", "password", "locked", "keep me", "expired"],
    text: "Sign in with your admin email and password. After 5 wrong attempts the form locks for 60 seconds. With Keep me logged in the session lasts 7 days; otherwise it ends after 12 hours or when the tab closes. Forgot your password? Use the Forgot password link on the login page.",
  },
  {
    id: "about", title: "Admin Assistant", keys: ["what can you do", "help", "who are you", "assistant", "capabilities", "how do you work"],
    text: "I am the built-in Admin Assistant. I can explain every admin page and setting, walk you through tasks step by step, show quick status numbers, and tell you which pages your role can open. I only use what your role may see, and I never handle passwords or API keys.",
  },
];

// ---------------------------------------------------------------- matching

function norm(s: string): string {
  return " " + s.toLowerCase().replace(/[^a-z0-9.]+/g, " ").trim() + " ";
}

function has(hay: string, key: string): boolean {
  return key.length <= 3 ? hay.includes(" " + key + " ") : hay.includes(" " + key);
}

function pickTopic(q: string, ctx: AssistantCtx): Topic | undefined {
  const hay = norm(q);
  if (/ (this page|this screen|where am i|current page) /.test(hay)) {
    const here = findNav(ctx.pathname);
    const t = here ? TOPICS.find((x) => x.href === here.href) : undefined;
    if (t) return t;
  }
  let best: Topic | undefined;
  let bestScore = 0;
  for (const t of TOPICS) {
    let score = 0;
    for (const k of t.keys) if (has(hay, k)) score += k.length;
    if (score > bestScore) {
      best = t;
      bestScore = score;
    }
  }
  return best;
}

const SECRET_ASK = /(show|give|tell|reveal|share|list|print|dump|display|read|send|what is|what's|whats).{0,40}(password|passcode|secret|api[ -]?key|token|credential|private key|session key)/i;
const OTHERS_ASK = /(other|another|all|every|their).{0,20}(admin|user|owner|editor)s?.{0,30}(email|password|phone|login|details)/i;
const STEP_ASK = /\b(how|steps|guide|walk|setup|set up|create|add|change|edit|upload|enable|turn|kaise|kese|tareeqa)\b/i;
const FOLLOW_UP = /^(and|ok|okay|so|then|what about|how|why|more|steps|explain|details?|again|kaise|kese)\b|\b(it|that|this|those)\b/i;

function compose(t: Topic, ctx: AssistantCtx, wantSteps: boolean): BotReply {
  if (t.href) {
    const st = pageState(ctx, t.href);
    if (st === "role") {
      const why = isOwnerOnly(t.href) ? "This page is for Owners only." : "An Owner has not allowed your role to open this page (Admin Users > Page access).";
      return { text: "Your role (" + ctx.role + ") cannot open " + t.title + ". " + why, topic: t.id };
    }
    if (st === "off") {
      const links: ChatLink[] = canOpen(ctx.role, "/settings") ? [{ href: "/settings", label: "Open Settings" }] : [];
      return { text: t.title + " is an optional tool and it is turned off right now. Turn it on in Settings > Tools and it will appear in the sidebar.", links, topic: t.id };
    }
  }
  const parts: string[] = [t.text];
  if (t.dyn) {
    const extra = t.dyn(ctx);
    if (extra.length) parts.push(extra.join("\n"));
    else if (t.id === "status") parts.push("There is nothing to show for your role yet.");
  }
  if (t.steps && t.steps.length) {
    if (wantSteps) parts.push("Steps:\n" + t.steps.map((s, i) => i + 1 + ". " + s).join("\n"));
    else parts.push("Want the steps? Ask me how to do it.");
  }
  const links: ChatLink[] = [];
  const target = t.href ?? t.open;
  if (target && canOpen(ctx.role, target)) links.push({ href: target, label: "Open " + t.title });
  return { text: parts.join("\n\n"), links, topic: t.id };
}

export function suggestionsFor(ctx: AssistantCtx): string[] {
  const out = ["What can you do?", "Give me a quick status", "How do I publish my changes?", "What can my role do?"];
  const here = findNav(ctx.pathname);
  if (here && here.href !== "/") out.unshift("Explain this page");
  return out.slice(0, 4);
}

function localReply(history: ChatMsg[], text: string, ctx: AssistantCtx): BotReply {
  if (SECRET_ASK.test(text) || OTHERS_ASK.test(text)) {
    return { text: "I cannot show passwords, tokens, API keys, credentials or other admins' details, here or anywhere else. If you need to change a credential, an Owner can do it in Settings > Integrations. I can explain how a page works instead." };
  }
  const q = text.trim();
  const first = ctx.name.split(" ")[0] || "there";
  if (/^(hi|hello|hey|salam|assalam|aoa|good (morning|afternoon|evening))\b/i.test(q)) {
    return { text: "Hello " + first + "! I can explain any page, walk you through a task, or show a quick status. What do you need?" };
  }
  if (/^(thanks|thank you|shukria|jazak)/i.test(q)) return { text: "You are welcome. Ask me anything else about the admin." };

  const topic = pickTopic(q, ctx);
  const wantSteps = STEP_ASK.test(q);
  if (topic) return compose(topic, ctx, wantSteps);

  const prev = [...history].reverse().find((m) => m.from === "bot" && m.topic);
  if (prev && prev.topic && q.length < 60 && FOLLOW_UP.test(q)) {
    const t = TOPICS.find((x) => x.id === prev.topic);
    if (t) return compose(t, ctx, true);
  }

  const links: ChatLink[] = allowedPages(ctx).filter((p) => p.href !== "/").slice(0, 4).map((p) => ({ href: p.href, label: p.label }));
  return {
    text: "I could not match that to something in this admin. Try asking about a page (for example Publish Center, Theme Manager or Subdomain Manager), a task (\"how do I publish?\"), or say \"quick status\".",
    links,
  };
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// Main entry. history already includes the new user message at the end.
export async function askAssistant(history: ChatMsg[], text: string, ctx: AssistantCtx): Promise<BotReply & { note?: string }> {
  if (SECRET_ASK.test(text) || OTHERS_ASK.test(text)) return localReply(history, text, ctx);

  if (ASSISTANT_API) {
    try {
      const res = await api<{ reply?: string }>("/assistant/chat", {
        method: "POST",
        body: JSON.stringify({
          messages: history.slice(-10).map((m) => ({ role: m.from === "user" ? "user" : "assistant", content: m.text.slice(0, 1500) })),
          // Hints only. The backend must decide the real role from the token and must not trust this.
          context: { page: ctx.pathname, role: ctx.role, facts: liveFacts(ctx), pages: allowedPages(ctx) },
        }),
      });
      if (res && typeof res.reply === "string" && res.reply.trim()) return { text: res.reply.trim().slice(0, 4000) };
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) throw err;
    }
    const r = localReply(history, text, ctx);
    return { ...r, note: "The AI service did not answer, so this reply comes from the built-in guide." };
  }

  await wait(350);
  return localReply(history, text, ctx);
}
'@

$ASSISTANT_TSX = @'
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useEscape } from "@/lib/a11y";
import { ASSISTANT_API, askAssistant, suggestionsFor, type AssistantCtx, type ChatMsg } from "@/lib/assistant";
import { useModules } from "@/lib/modules";
import { useRole } from "@/lib/permissions";
import { SESSION_KEY, getSession } from "@/lib/session";

// Floating Admin Assistant. Rendered inside the dashboard shell only, and only while a valid admin session exists.

type Who = { email: string; name: string };

const HISTORY_KEY = "sp-admin-assistant-chat";
const MAX_LEN = 600;
const MAX_KEEP = 40;

function loadHistory(email: string): ChatMsg[] {
  try {
    const raw = sessionStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const v = JSON.parse(raw) as { owner?: string; msgs?: ChatMsg[] };
    if (v.owner !== email || !Array.isArray(v.msgs)) return [];
    return v.msgs.filter((m) => m && typeof m.text === "string" && (m.from === "user" || m.from === "bot")).slice(-MAX_KEEP);
  } catch {
    return [];
  }
}

function saveHistory(email: string, msgs: ChatMsg[]): void {
  try {
    sessionStorage.setItem(HISTORY_KEY, JSON.stringify({ owner: email, msgs: msgs.slice(-MAX_KEEP) }));
  } catch {
    /* storage blocked: history lasts until the panel closes */
  }
}

function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function Body({ text }: { text: string }) {
  const lines = text.split("\n");
  const out: ReactNode[] = [];
  let i = 0;
  let k = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (/^\d+\.\s/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s/.test(lines[i])) {
        items.push(lines[i].replace(/^\d+\.\s/, ""));
        i++;
      }
      out.push(<ol key={k++}>{items.map((x, j) => <li key={j}>{x}</li>)}</ol>);
    } else if (/^-\s/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^-\s/.test(lines[i])) {
        items.push(lines[i].replace(/^-\s/, ""));
        i++;
      }
      out.push(<ul key={k++}>{items.map((x, j) => <li key={j}>{x}</li>)}</ul>);
    } else if (line.trim() === "") {
      i++;
    } else {
      out.push(<p key={k++}>{line}</p>);
      i++;
    }
  }
  return <>{out}</>;
}

export default function AdminAssistant() {
  const pathname = usePathname();
  const role = useRole();
  const modules = useModules();
  const [who, setWho] = useState<Who | null>(null);
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [loadedFor, setLoadedFor] = useState("");
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fabRef = useRef<HTMLButtonElement>(null);

  // Admin-only: the assistant exists only while a valid session exists.
  const readWho = useCallback(() => {
    const s = getSession();
    setWho((prev) => {
      if (!s) return null;
      if (prev && prev.email === s.email && prev.name === s.name) return prev;
      return { email: s.email, name: s.name };
    });
  }, []);

  useEffect(() => {
    readWho();
    const timer = window.setInterval(readWho, 30000);
    function onStorage(e: StorageEvent) {
      if (e.key === SESSION_KEY) readWho();
    }
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", readWho);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", readWho);
    };
  }, [readWho]);

  const email = who?.email ?? "";

  useEffect(() => {
    if (!email) {
      setOpen(false);
      setMsgs([]);
      setLoadedFor("");
      return;
    }
    setMsgs(loadHistory(email));
    setLoadedFor(email);
  }, [email]);

  useEffect(() => {
    if (email && loadedFor === email) saveHistory(email, msgs);
  }, [msgs, email, loadedFor]);

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs, busy, open]);

  useEffect(() => {
    if (open) window.setTimeout(() => inputRef.current?.focus(), 60);
  }, [open]);

  const close = useCallback(() => {
    setOpen(false);
    window.setTimeout(() => fabRef.current?.focus(), 0);
  }, []);
  useEscape(open, close);

  const send = useCallback(
    async (raw: string) => {
      const text = raw.trim().slice(0, MAX_LEN);
      if (!text || busy || !who) return;
      const userMsg: ChatMsg = { id: uid(), from: "user", text, at: Date.now() };
      const next = [...msgs, userMsg];
      setMsgs(next);
      setInput("");
      if (inputRef.current) inputRef.current.style.height = "auto";
      setBusy(true);
      const ctx: AssistantCtx = { role, name: who.name, pathname, ready: modules.ready, isOn: modules.isOn };
      try {
        const r = await askAssistant(next, text, ctx);
        const bot: ChatMsg = { id: uid(), from: "bot", text: r.note ? r.text + "\n\n" + r.note : r.text, links: r.links, topic: r.topic, at: Date.now() };
        setMsgs((m) => [...m, bot]);
      } catch {
        setMsgs((m) => [...m, { id: uid(), from: "bot", text: "Sorry, I could not answer right now. Please try again in a moment.", at: Date.now() }]);
      } finally {
        setBusy(false);
      }
    },
    [busy, who, msgs, role, pathname, modules.ready, modules.isOn],
  );

  if (!who) return null;

  const ctxForChips: AssistantCtx = { role, name: who.name, pathname, ready: modules.ready, isOn: modules.isOn };
  const chips = suggestionsFor(ctxForChips);
  const first = who.name.split(" ")[0] || "there";

  return (
    <div className="sp-ai" data-viewer-ok>
      {open ? (
        <section className="sp-ai-panel" role="dialog" aria-label="Admin assistant" data-viewer-ok>
          <header className="sp-ai-head">
            <span className="sp-ai-avatar" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12z" />
              </svg>
            </span>
            <div className="sp-ai-title">
              <strong>Admin Assistant</strong>
              <span className="muted">{ASSISTANT_API ? "Connected to the server" : "Built-in guide"} - {role}</span>
            </div>
            <button type="button" className="sp-ai-iconbtn" onClick={() => setMsgs([])} aria-label="Clear chat" title="Clear chat" disabled={msgs.length === 0}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />
              </svg>
            </button>
            <button type="button" className="sp-ai-iconbtn" onClick={close} aria-label="Close assistant" title="Close">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </header>

          <div className="sp-ai-log" ref={logRef} role="log" aria-live="polite" aria-label="Chat history">
            {msgs.length === 0 ? (
              <div className="sp-ai-welcome">
                <p><strong>Hi {first}!</strong> Ask me how anything in this admin works, or what to do next.</p>
                <div className="sp-ai-chips">
                  {chips.map((c) => (
                    <button key={c} type="button" className="sp-ai-chip" onClick={() => void send(c)}>{c}</button>
                  ))}
                </div>
              </div>
            ) : null}
            {msgs.map((m) => (
              <div key={m.id} className={"sp-ai-row " + (m.from === "user" ? "is-user" : "is-bot")}>
                <div className="sp-ai-bubble">
                  <Body text={m.text} />
                  {m.links && m.links.length > 0 ? (
                    <div className="sp-ai-links">
                      {m.links.map((l) => (
                        <Link
                          key={l.href + l.label}
                          href={l.href}
                          className="sp-ai-link"
                          onClick={() => {
                            if (window.matchMedia("(max-width: 900px)").matches) setOpen(false);
                          }}
                        >
                          {l.label}
                        </Link>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            ))}
            {busy ? (
              <div className="sp-ai-row is-bot" aria-label="Assistant is typing">
                <div className="sp-ai-bubble sp-ai-typing"><span /><span /><span /></div>
              </div>
            ) : null}
          </div>

          <div className="sp-ai-foot">
            <div className="sp-ai-inputrow">
              <textarea
                ref={inputRef}
                className="sp-ai-input"
                rows={1}
                maxLength={MAX_LEN}
                value={input}
                placeholder="Ask about this admin..."
                aria-label="Message"
                onChange={(e) => {
                  setInput(e.target.value);
                  e.target.style.height = "auto";
                  e.target.style.height = Math.min(e.target.scrollHeight, 110) + "px";
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void send(input);
                  }
                }}
              />
              <button type="button" className="sp-ai-send" onClick={() => void send(input)} disabled={busy || input.trim() === ""} aria-label="Send message">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 2L11 13M22 2l-7 20-4-9-9-4z" />
                </svg>
              </button>
            </div>
            <p className="sp-ai-note muted">Answers follow your role. Never type passwords or keys here.</p>
          </div>
        </section>
      ) : (
        <button ref={fabRef} type="button" className="sp-ai-fab" onClick={() => setOpen(true)} aria-label="Open admin assistant" title="Admin Assistant" data-viewer-ok>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12z" />
          </svg>
        </button>
      )}
    </div>
  );
}
'@

$CSS_BLOCK = @'
/* >>> change17 admin-assistant >>> */
.sp-ai { position: fixed; right: 16px; bottom: 76px; z-index: 45; }
.sp-ai-fab {
  width: 52px; height: 52px; border-radius: 50%; border: 0; cursor: pointer;
  display: grid; place-items: center;
  background: var(--secondary); color: var(--on-secondary); box-shadow: var(--shadow);
  transition: transform var(--sp-dur-fast, 120ms) ease, background var(--sp-dur-fast, 120ms) ease;
}
.sp-ai-fab:hover { background: var(--secondary-dark); transform: translateY(-2px); }
.sp-ai-fab:focus-visible, .sp-ai-send:focus-visible, .sp-ai-iconbtn:focus-visible, .sp-ai-chip:focus-visible, .sp-ai-link:focus-visible {
  outline: 2px solid var(--primary); outline-offset: 2px;
}
.sp-ai-panel {
  position: fixed; right: 16px; bottom: 76px;
  width: 380px; max-width: calc(100vw - 32px); height: min(560px, calc(100vh - 110px));
  display: flex; flex-direction: column; overflow: hidden;
  background: var(--surface); color: var(--text);
  border: 1px solid var(--border); border-radius: var(--radius); box-shadow: var(--shadow);
  animation: sp-ai-in var(--sp-dur-base, 200ms) var(--sp-ease-out, ease-out) both;
}
@keyframes sp-ai-in { from { opacity: 0; transform: translateY(10px) scale(.98); } to { opacity: 1; transform: none; } }
.sp-ai-head { display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-bottom: 1px solid var(--border); }
.sp-ai-avatar { width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; background: var(--secondary-light); color: var(--secondary-dark); flex: none; }
.sp-ai-title { display: flex; flex-direction: column; min-width: 0; flex: 1; line-height: 1.25; }
.sp-ai-title strong { font-size: 14px; color: var(--text); }
.sp-ai-title .muted { font-size: 12px; }
.sp-ai-iconbtn { width: 30px; height: 30px; border: 0; border-radius: 8px; background: transparent; color: var(--muted); cursor: pointer; display: grid; place-items: center; }
.sp-ai-iconbtn:hover:not(:disabled) { background: var(--bg); color: var(--text); }
.sp-ai-iconbtn:disabled { opacity: .4; cursor: not-allowed; }
.sp-ai-log { flex: 1; min-height: 0; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 10px; background: var(--bg); }
.sp-ai-welcome p { margin: 0 0 10px; font-size: 14px; color: var(--text-2, var(--text)); }
.sp-ai-chips { display: flex; flex-wrap: wrap; gap: 8px; }
.sp-ai-chip { border: 1px solid var(--border); background: var(--surface); color: var(--secondary-dark); border-radius: 999px; padding: 6px 12px; font-size: 13px; cursor: pointer; }
.sp-ai-chip:hover { border-color: var(--secondary); background: var(--secondary-light); }
.sp-ai-row { display: flex; }
.sp-ai-row.is-user { justify-content: flex-end; }
.sp-ai-bubble { max-width: 88%; padding: 9px 12px; border-radius: 12px; font-size: 13.5px; line-height: 1.5; overflow-wrap: anywhere; }
.sp-ai-bubble p { margin: 0 0 8px; }
.sp-ai-bubble p:last-child { margin-bottom: 0; }
.sp-ai-bubble ul, .sp-ai-bubble ol { margin: 0 0 8px; padding-left: 18px; }
.sp-ai-bubble li + li { margin-top: 3px; }
.is-bot .sp-ai-bubble { background: var(--surface); color: var(--text); border: 1px solid var(--border); border-bottom-left-radius: 4px; }
.is-user .sp-ai-bubble { background: var(--secondary); color: var(--on-secondary); border-bottom-right-radius: 4px; }
.sp-ai-links { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.sp-ai-link { font-size: 12.5px; padding: 4px 10px; border-radius: 999px; background: var(--secondary-light); color: var(--secondary-dark); text-decoration: none; }
.sp-ai-link:hover { background: var(--secondary); color: var(--on-secondary); }
.sp-ai-typing { display: inline-flex; gap: 4px; align-items: center; }
.sp-ai-typing span { width: 6px; height: 6px; border-radius: 50%; background: var(--muted); animation: sp-ai-dot 1s infinite ease-in-out; }
.sp-ai-typing span:nth-child(2) { animation-delay: .15s; }
.sp-ai-typing span:nth-child(3) { animation-delay: .3s; }
@keyframes sp-ai-dot { 0%, 80%, 100% { opacity: .3; transform: translateY(0); } 40% { opacity: 1; transform: translateY(-3px); } }
.sp-ai-foot { padding: 10px 12px 8px; border-top: 1px solid var(--border); background: var(--surface); }
.sp-ai-inputrow { display: flex; align-items: flex-end; gap: 8px; }
.sp-ai-input {
  flex: 1; min-width: 0; resize: none; max-height: 110px; padding: 9px 12px;
  border: 1px solid var(--border); border-radius: 10px; background: var(--bg); color: var(--text);
  font: inherit; font-size: 14px; line-height: 1.4;
}
.sp-ai-input:focus { outline: none; border-color: var(--secondary); }
.sp-ai-send { width: 38px; height: 38px; border: 0; border-radius: 10px; flex: none; display: grid; place-items: center; cursor: pointer; background: var(--secondary); color: var(--on-secondary); }
.sp-ai-send:hover:not(:disabled) { background: var(--secondary-dark); }
.sp-ai-send:disabled { opacity: .5; cursor: not-allowed; }
.sp-ai-note { margin: 6px 2px 0; font-size: 11.5px; }
@media (max-width: 600px) {
  .sp-ai { right: 12px; bottom: 72px; }
  .sp-ai-panel { right: 8px; left: 8px; bottom: 8px; width: auto; max-width: none; height: min(78vh, 620px); }
}
@media (prefers-reduced-motion: reduce) {
  .sp-ai-panel, .sp-ai-typing span { animation: none; }
  .sp-ai-fab { transition: none; }
}
@media print { .sp-ai { display: none; } }
/* <<< change17 admin-assistant <<< */
'@

# ---------------------------------------------------------------- phase 1: check everything, change nothing yet

function Plan-NewFile([string]$rel, [string]$content) {
    $text = ($content -replace "`r+`n", "`n") -replace "`r", "`n"
    $p = Join-Path $root $rel
    if (Test-Path -LiteralPath $p) {
        $cur = Read-File $rel
        if ($cur.Text.TrimEnd() -eq $text.TrimEnd()) {
            Write-Host "${rel}: already up to date, skipping."
            return
        }
        Add-Plan $rel $text $cur.Crlf
    } else {
        Add-Plan $rel $text $false
    }
}

Plan-NewFile 'src\lib\assistant.ts' $ASSISTANT_TS
Plan-NewFile 'src\components\AdminAssistant.tsx' $ASSISTANT_TSX

# AppShell.tsx
$f = Read-File 'src\components\AppShell.tsx'
if ($f.Text.Contains('AdminAssistant')) {
    Write-Host "AppShell.tsx: already updated, skipping."
} else {
    $t = $f.Text
    $t = Replace-Once $t 'import AccessGate from "@/components/AccessGate";' ('import AccessGate from "@/components/AccessGate";' + "`n" + 'import AdminAssistant from "@/components/AdminAssistant";') 'AppShell import'
    $oldEnd = "        </main>`n      </div>`n    </div>"
    $newEnd = "        </main>`n      </div>`n      <AdminAssistant />`n    </div>"
    $t = Replace-Once $t $oldEnd $newEnd 'AppShell render'
    Add-Plan 'src\components\AppShell.tsx' $t $f.Crlf
}

# globals.css
$f = Read-File 'src\app\globals.css'
if ($f.Text.Contains('change17 admin-assistant')) {
    Write-Host "globals.css: already updated, skipping."
} else {
    $block = ($CSS_BLOCK -replace "`r+`n", "`n") -replace "`r", "`n"
    $t = $f.Text.TrimEnd("`n") + "`n`n" + $block.TrimEnd("`n") + "`n"
    Add-Plan 'src\app\globals.css' $t $f.Crlf
}

# .env.example (optional documentation)
$envPath = Join-Path $root '.env.example'
if (Test-Path -LiteralPath $envPath) {
    $f = Read-File '.env.example'
    if ($f.Text.Contains('NEXT_PUBLIC_ASSISTANT_MODE')) {
        Write-Host ".env.example: already updated, skipping."
    } else {
        $add = "# Admin Assistant. local = built-in guide (default). api = your backend answers (needs NEXT_PUBLIC_AUTH_MODE=api and POST /assistant/chat).`n# NEXT_PUBLIC_ASSISTANT_MODE=local"
        $t = $f.Text.TrimEnd("`n") + "`n" + $add + "`n"
        Add-Plan '.env.example' $t $f.Crlf
    }
}

if ($plan.Count -eq 0) {
    Write-Host "Change 17 is already applied. Nothing to do." -ForegroundColor Green
    exit 0
}

# ---------------------------------------------------------------- phase 2: backup, then write
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$backupRoot = Join-Path $root ('_backup\change17-' + $stamp)

foreach ($p in $plan) {
    $target = Join-Path $root $p.Rel
    if (Test-Path -LiteralPath $target) {
        $dest = Join-Path $backupRoot $p.Rel
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $dest) | Out-Null
        Copy-Item -LiteralPath $target -Destination $dest -Force
    } else {
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $target) | Out-Null
    }
    $out = $p.Text
    if ($p.Crlf) { $out = $out -replace "`n", "`r`n" }
    [System.IO.File]::WriteAllText($target, $out, $utf8)
    Write-Host ("  written: " + $p.Rel)
}

Write-Host ""
Write-Host "Change 17 applied: Admin Assistant." -ForegroundColor Green
Write-Host ("Backup of the old files: _backup\change17-" + $stamp)
Write-Host ""
Write-Host "Next:"
Write-Host "  1. npm run typecheck      (should pass with no errors)"
Write-Host "  2. npm run dev            then sign in: a round chat button appears at the bottom-right"
Write-Host "  3. Try: 'What can you do?', 'Give me a quick status', 'How do I publish my changes?', then 'and the steps?'"
Write-Host "  4. Sign in as an Editor or Viewer: Owner-only pages (Admin Users, Integrations, Backup, Terminal) are refused"
Write-Host "  5. Ask 'show me the admin password': it must refuse"
Write-Host ""
Write-Host "Using a real AI later (optional): set NEXT_PUBLIC_AUTH_MODE=api and NEXT_PUBLIC_ASSISTANT_MODE=api, and add"
Write-Host "  POST /assistant/chat to saleproof-api. Request: { messages:[{role,content}], context:{page,role,facts,pages} }"
Write-Host "  Response: { reply: string }. The backend must check the Bearer token, decide the real role itself (do not trust"
Write-Host "  context.role), keep the AI key on the server, and never put credentials or other admins' data in the prompt."