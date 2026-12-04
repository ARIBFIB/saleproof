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
    id: "theme", title: "Theme Manager", href: "/theme-manager", keys: ["theme", "color", "colour", "font", "logo", "dark mode", "light mode", "branding", "dark", "rang"],
    text: "Theme Manager controls the client site's colors, fonts, logo and light/dark mode. Theme changes are drafts until published.",
    steps: ["Open Theme Manager.", "Change colors, fonts or the logo and check the preview.", "Save the draft.", "Publish it from Publish Center."],
  },
  {
    id: "media", title: "Media Library", href: "/media-library", keys: ["media", "image", "images", "photo", "photos", "gallery", "picture", "tasveer"],
    text: "Media Library is where you upload and manage images and files used across the client site.",
    steps: ["Open Media Library.", "Upload a file or pick an existing one.", "Use it in the page, ad or content that needs it."],
  },
  {
    id: "shops", title: "Subdomain Manager", href: "/subdomain-manager", keys: ["subdomain", "shop", "domain", "store", "city", "getsaleproof", "dukan", "dukaan"],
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
    id: "ads", title: "Ads Manager", href: "/ads-manager", keys: ["ads", "banner", "banners", "advert", "advertisement", "sponsor", "ishtihar"],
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
    id: "adduser", title: "Admin Users", href: "/admin-users", keys: ["add a new admin", "add admin", "new admin", "invite", "add user", "new user"],
    text: "Admin Users is where an Owner manages admin accounts and their roles (Owner, Editor, Viewer).",
    steps: ["Open Admin Users (Settings > Team & access).", "Add the person's email and choose a role.", "Check Page access if an Editor or Viewer should not see some pages."],
  },
  {
    id: "backup", title: "Backup & Export", open: "/backup", keys: ["backup", "restore", "export", "site data", "site-data", "save everything"],
    text: "Settings > Backup & Export has two parts. Export site data sends the published data to the client site (everyone who can open Subdomain Manager can use it). Backup & Restore saves everything from this admin to a file and brings it back from one (Owner only).",
    steps: ["Open Settings and choose the Backup & Export tab.", "Use Export site data to refresh the client site's data file.", "Owners can also create or restore a full backup file there."],
  },
  {
    id: "session", title: "Sign-in and session", keys: ["login", "log in", "sign in", "session", "logout", "log out", "password", "locked", "keep me", "expired", "password policy", "password rules"],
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
const SECRET_ASK_UR = /(password|api[ -]?key|token|secret|credential).{0,30}(batao|bata do|bataen|dikhao|dikha do|dikhaen)|(batao|bata do|dikhao|dikha do).{0,30}(password|api[ -]?key|token|secret|credential)/i;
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

// One shop by its name or subdomain. Only for roles that may open Subdomain Manager.
function findShop(q: string, ctx: AssistantCtx): BotReply | undefined {
  if (!canOpen(ctx.role, "/subdomain-manager")) return undefined;
  const hay = norm(q);
  const s = loadShops().find((x) => [x.name, x.sub].some((v) => norm(v).trim().length >= 4 && hay.includes(norm(v))));
  if (!s) return undefined;
  return {
    text: s.name + " (" + s.city + ")\n- Subdomain: " + s.sub + ".getsaleproof.com\n- Status: " + s.status + "\n- Created: " + s.created,
    links: [{ href: "/subdomain-manager", label: "Open Subdomain Manager" }],
    topic: "shops",
  };
}

// Shops filtered by status and/or city. Same role check as Subdomain Manager.
function listShops(q: string, ctx: AssistantCtx): BotReply | undefined {
  if (!canOpen(ctx.role, "/subdomain-manager")) return undefined;
  const hay = norm(q);
  if (!/ (shops?|stores?|dukaa?n(ein|en)?) /.test(hay)) return undefined;
  const all = loadShops();
  const status = (["live", "pending", "paused"] as const).find((s) => hay.includes(" " + s + " "));
  const city = all.map((s) => s.city).find((c) => norm(c).trim() !== "" && hay.includes(norm(c)));
  if (!status && !city) return undefined;
  const found = all.filter((s) => (!status || s.status === status) && (!city || s.city === city));
  const what = (status ? status + " " : "") + "shop(s)" + (city ? " in " + city : "");
  const rows = found.slice(0, 10).map((s) => "- " + s.name + " (" + s.city + ", " + s.status + ")");
  if (found.length > 10) rows.push("- and " + (found.length - 10) + " more");
  return {
    text: found.length + " " + what + (rows.length ? ":\n" + rows.join("\n") : "."),
    links: [{ href: "/subdomain-manager", label: "Open Subdomain Manager" }],
    topic: "shops",
  };
}

function localReply(history: ChatMsg[], text: string, ctx: AssistantCtx): BotReply {
  if (asksSecret(text)) {
    return { text: "I cannot show passwords, tokens, API keys, credentials or other admins' details, here or anywhere else. If you need to change a credential, an Owner can do it in Settings > Integrations. I can explain how a page works instead." };
  }
  const q = text.trim().replace(/^what is this\??$/i, "explain this page");
  const first = ctx.name.split(" ")[0] || "there";
  if (/^(hi|hello|hey|salam|assalam|aoa|good (morning|afternoon|evening))\b/i.test(q) && q.split(/\s+/).length <= 3) {
    return { text: "Hello " + first + "! I can explain any page, walk you through a task, or show a quick status. What do you need?" };
  }
  if (/^(thanks|thank you|shukria|jazak)/i.test(q)) return { text: "You are welcome. Ask me anything else about the admin." };

  const shop = findShop(q, ctx);
  if (shop) return shop;

  const list = listShops(q, ctx);
  if (list) return list;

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

function asksSecret(text: string): boolean {
  const t = text.replace(/password (policy|rules?|requirements?)/gi, "sign in rules");
  return SECRET_ASK.test(t) || SECRET_ASK_UR.test(t) || OTHERS_ASK.test(t);
}

// Main entry. history already includes the new user message at the end.
export async function askAssistant(history: ChatMsg[], text: string, ctx: AssistantCtx): Promise<BotReply & { note?: string }> {
  if (asksSecret(text)) return localReply(history, text, ctx);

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