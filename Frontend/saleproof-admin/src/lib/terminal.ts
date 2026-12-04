// Command line for the admin. Everything here works on the same saved data as the pages,
// so a command and a button click do exactly the same thing.

import { SLOT_ORDER, adState, checkAd, dateLabel as adDate, loadAds, saveAds, type Ad, type AdSlot } from "@/lib/ads";
import { buildBackup } from "@/lib/backup";
import { loadDatasets } from "@/lib/datasets";
import {
  PLATFORM_LABEL,
  checkDownload,
  dateLabel as dlDate,
  deleteFile,
  formatSize,
  loadDownloads,
  platformOf,
  saveDownloads,
  type DownloadItem,
  type Platform,
} from "@/lib/downloads";
import { FEATURES, loadDraft, loadLive, saveDraft } from "@/lib/features";
import { loadMedia } from "@/lib/media";
import {
  discardDrafts,
  loadPending,
  loadStore,
  nextVersion,
  publishDrafts,
  saveStore,
  todayLabel,
  type Release,
  type Store,
} from "@/lib/releases";
import { BASE_DOMAIN, STATUS_LABEL, checkSub, dateLabel as shopDate, loadShops, saveShops, slugify, type Shop, type ShopStatus } from "@/lib/shops";
import { captureLive, saveSnapshot } from "@/lib/snapshots";
import { ROLES, activeOwners, checkEmail, loadUsers, nameFromEmail, saveUsers, type Role, type User, type UserStatus } from "@/lib/users";

export type Line = { kind: "cmd" | "out" | "ok" | "err" | "info"; text: string };

export const WELCOME: Line[] = [
  { kind: "info", text: "SaleProof admin terminal. Type a command and press Enter." },
  { kind: "info", text: "Try:  help   |   stats   |   list shops   |   pending" },
];

const out = (text: string): Line => ({ kind: "out", text });
const ok = (text: string): Line => ({ kind: "ok", text });
const err = (text: string): Line => ({ kind: "err", text });
const info = (text: string): Line => ({ kind: "info", text });

// ---- reading the command ----

type Tok = { t: string; q: boolean };

function tokenize(line: string): Tok[] {
  const toks: Tok[] = [];
  let cur = "";
  let quote = "";
  let has = false;
  for (const ch of line) {
    if (quote) {
      if (ch === quote) quote = "";
      else cur += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      has = true;
    } else if (/\s/.test(ch)) {
      if (has || cur) toks.push({ t: cur, q: has });
      cur = "";
      has = false;
    } else {
      cur += ch;
    }
  }
  if (has || cur) toks.push({ t: cur, q: has });
  return toks;
}

const KEYS = ["name", "title", "city", "sub", "link", "text", "slot", "start", "end", "version", "desc", "platform", "role", "image", "email"];

function parseArgs(toks: Tok[]): { pos: string[]; opt: Record<string, string>; yes: boolean } {
  const pos: string[] = [];
  const opt: Record<string, string> = {};
  let yes = false;
  for (let i = 0; i < toks.length; i++) {
    const k = toks[i];
    const low = k.t.toLowerCase();
    if (!k.q && (low === "--yes" || low === "-y")) {
      yes = true;
    } else if (!k.q && KEYS.includes(low) && i + 1 < toks.length) {
      opt[low] = toks[i + 1].t;
      i += 1;
    } else {
      pos.push(k.t);
    }
  }
  return { pos, opt, yes };
}

const NOUNS: Record<string, string> = {
  shop: "shop", shops: "shop", ad: "ad", ads: "ad", download: "download", downloads: "download",
  feature: "feature", features: "feature", user: "user", users: "user",
};
const VERBS = ["add", "new", "create", "remove", "delete", "rm", "pause", "resume", "live", "show", "hide", "edit", "set", "on", "off", "enable", "disable", "role"];

function find<T>(items: T[], ref: string, keys: (x: T) => string[]): { item?: T; error?: string } {
  const r = ref.trim().toLowerCase();
  if (!r) return { error: "Tell me which one (name, id or address)." };
  const exact = items.filter((x) => keys(x).some((k) => k.toLowerCase() === r));
  if (exact.length === 1) return { item: exact[0] };
  const part = exact.length > 1 ? exact : items.filter((x) => keys(x).some((k) => k.toLowerCase().includes(r)));
  if (part.length === 1) return { item: part[0] };
  if (part.length === 0) return { error: 'Nothing matches "' + ref + '". Try: list.' };
  return { error: 'More than one match for "' + ref + '": ' + part.slice(0, 5).map((x) => keys(x)[0]).join(", ") + ". Be more specific." };
}

function pad(s: string, n: number): string {
  return s.length >= n ? s.slice(0, n - 1) + " " : s + " ".repeat(n - s.length);
}

// ---- help ----

const HELP: string[] = [
  "Basics",
  "  stats                         numbers for everything",
  "  pending                       what is waiting in Publish Center",
  "  publish [note]                publish all drafts   |   discard --yes   throw drafts away",
  "  list shops|ads|downloads|users|features|media|datasets|releases [text]",
  "  backup                        download a backup file   |   clear   clean the screen",
  "Shops",
  '  shop add "Ali Traders" city Lahore [sub ali-traders]',
  "  shop live|pause|resume <shop>      shop edit <shop> name \"..\" city \"..\" sub ..",
  "  shop remove <shop> --yes",
  "Ads",
  '  ad add "Eid sale" link https://example.com [text "..."] [slot top|inline|detail] [start 2026-12-10] [end 2026-12-20]',
  "  ad pause|resume <ad>               ad remove <ad> --yes",
  "Downloads (files must be uploaded on the App Downloads page; links work here)",
  '  download add "Windows app" link https://example.com/app.exe [version 1.0.0] [desc "..."] [platform windows]',
  "  download hide|show <download>      download remove <download> --yes",
  "Features (go into Publish Center as drafts)",
  "  feature on|off <name>              feature list",
  "Users",
  "  user add name@mail.com [role Editor] [name \"Sara\"]      user role <email> Owner|Editor|Viewer",
  "  user disable|enable <email>        user remove <email> --yes",
  "You can write the words either way round: 'shop pause ali' or 'pause shop ali'.",
];

// ---- commands ----

function stats(): Line[] {
  const shops = loadShops();
  const ads = loadAds();
  const dls = loadDownloads();
  const users = loadUsers();
  const store = loadStore();
  const cnt = (s: ShopStatus) => shops.filter((x) => x.status === s).length;
  return [
    out("Shops        " + shops.length + "  (live " + cnt("live") + ", pending " + cnt("pending") + ", paused " + cnt("paused") + ")"),
    out("Ads          " + ads.length + "  (running " + ads.filter((a) => adState(a) === "live").length + ")"),
    out("Downloads    " + dls.length + "  (visible " + dls.filter((d) => d.active && d.published !== false).length + ")"),
    out("Admin users  " + users.length + "  (active " + users.filter((u) => u.status === "active").length + ")"),
    out("Media files  " + loadMedia().length + "     Data sets  " + loadDatasets().length),
    out("Drafts       " + loadPending().length + " waiting     Live version  " + store.live),
  ];
}

function listCmd(what: string, filter: string): Line[] {
  const f = filter.trim().toLowerCase();
  const has = (...v: string[]) => !f || v.some((x) => x.toLowerCase().includes(f));
  const lines: Line[] = [];
  switch (what) {
    case "shop": {
      for (const s of loadShops()) if (has(s.name, s.sub, s.city, s.status)) lines.push(out(pad(s.sub, 20) + pad(s.name, 24) + pad(s.city, 14) + STATUS_LABEL[s.status]));
      break;
    }
    case "ad": {
      for (const a of loadAds()) if (has(a.title, a.slot, adState(a))) lines.push(out(pad(a.title, 28) + pad(a.slot, 8) + adState(a)));
      break;
    }
    case "download": {
      for (const d of loadDownloads()) {
        if (has(d.title, d.version, PLATFORM_LABEL[d.platform])) {
          const state = d.published === false ? "draft" : d.active ? "visible" : "hidden";
          lines.push(out(pad(d.title, 28) + pad(PLATFORM_LABEL[d.platform], 14) + pad(d.source === "file" ? formatSize(d.size) : "link", 10) + state));
        }
      }
      break;
    }
    case "user": {
      for (const u of loadUsers()) if (has(u.name, u.email, u.role, u.status)) lines.push(out(pad(u.email, 30) + pad(u.name, 16) + pad(u.role, 8) + u.status));
      break;
    }
    case "feature": {
      const live = loadLive();
      const draft = loadDraft();
      for (const ft of FEATURES) {
        if (!has(ft.key, ft.label, ft.group)) continue;
        const v = ft.key in draft ? draft[ft.key] : live[ft.key];
        lines.push(out(pad(ft.key, 18) + pad(ft.label, 28) + (v ? "ON " : "OFF") + (ft.key in draft && draft[ft.key] !== live[ft.key] ? "  (draft)" : "")));
      }
      break;
    }
    case "media": {
      for (const m of loadMedia()) if (has(m.name, m.kind)) lines.push(out(pad(m.name, 32) + pad(m.kind, 8) + formatSize(m.size)));
      break;
    }
    case "dataset": {
      for (const d of loadDatasets()) if (has(d.name, d.layout)) lines.push(out(pad(d.name, 28) + pad(d.layout, 14) + d.rows.length + " rows" + (d.published ? "" : "  (draft)")));
      break;
    }
    case "release": {
      const st = loadStore();
      for (const r of st.list) if (has(r.version, r.scope)) lines.push(out(pad(r.version, 10) + pad(r.date, 14) + (r.version === st.live ? "LIVE  " : "      ") + r.scope));
      break;
    }
    default:
      return [err("List what? shops, ads, downloads, users, features, media, datasets or releases.")];
  }
  return lines.length > 0 ? lines : [info("Nothing found.")];
}

function shopCmd(verb: string, a: ReturnType<typeof parseArgs>): Line[] {
  const shops = loadShops();
  const ref = a.pos.join(" ");
  if (verb === "add" || verb === "new" || verb === "create") {
    const name = (a.opt.name ?? ref).trim();
    if (name.length < 2) return [err('Give the shop a name, for example: shop add "Ali Traders" city Lahore')];
    const sub = (a.opt.sub ?? slugify(name)).toLowerCase();
    const bad = checkSub(sub, shops);
    if (bad) return [err(bad)];
    const shop: Shop = { id: "s" + Date.now(), name, city: a.opt.city?.trim() || "-", sub, status: "pending", created: shopDate() };
    if (!saveShops([shop, ...shops])) return [err("Could not save (storage full or blocked).")];
    return [ok(sub + "." + BASE_DOMAIN + " added as Pending. Say: shop live " + sub)];
  }
  const f = find(shops, ref, (s) => [s.sub, s.name, s.id]);
  if (!f.item) return [err(f.error ?? "Not found.")];
  const s = f.item;
  const setStatus = (status: ShopStatus): Line[] => {
    if (!saveShops(shops.map((x) => (x.id === s.id ? { ...x, status } : x)))) return [err("Could not save.")];
    return [ok(s.name + " is now " + STATUS_LABEL[status] + ".")];
  };
  switch (verb) {
    case "live":
    case "resume":
      return setStatus("live");
    case "pause":
      return setStatus("paused");
    case "remove":
    case "delete":
    case "rm":
      if (!a.yes) return [err("This removes " + s.name + ". Run again with --yes to confirm.")];
      saveShops(shops.filter((x) => x.id !== s.id));
      return [ok(s.name + " removed.")];
    case "edit":
    case "set": {
      const name = (a.opt.name ?? s.name).trim();
      const sub = (a.opt.sub ?? s.sub).toLowerCase();
      const bad = checkSub(sub, shops.filter((x) => x.id !== s.id));
      if (bad) return [err(bad)];
      saveShops(shops.map((x) => (x.id === s.id ? { ...x, name, city: a.opt.city?.trim() || x.city, sub } : x)));
      return [ok(name + " updated." + (sub !== s.sub ? " Address changed: export site data again." : ""))];
    }
    default:
      return [err("Shop commands: add, live, pause, resume, edit, remove.")];
  }
}

function adCmd(verb: string, a: ReturnType<typeof parseArgs>): Line[] {
  const ads = loadAds();
  const ref = a.pos.join(" ");
  if (verb === "add" || verb === "new" || verb === "create") {
    const title = (a.opt.title ?? ref).trim();
    const slot = (a.opt.slot ?? "top").toLowerCase() as AdSlot;
    if (!SLOT_ORDER.includes(slot)) return [err("Slot must be: " + SLOT_ORDER.join(", ") + ".")];
    const f = { title, link: a.opt.link ?? "", image: a.opt.image ?? "", start: a.opt.start ?? "", end: a.opt.end ?? "" };
    const bad = checkAd(f);
    if (bad) return [err(bad)];
    const ad: Ad = {
      id: "a" + Date.now(), title, text: a.opt.text ?? "", image: f.image, link: f.link.trim(), slot, target: [],
      start: f.start, end: f.end, active: true, created: adDate(),
    };
    if (!saveAds([ad, ...ads])) return [err("Could not save.")];
    return [ok('Ad "' + title + '" created for ' + slot + ", every shop. Use Export site data to send it to the client.")];
  }
  const f = find(ads, ref, (x) => [x.title, x.id]);
  if (!f.item) return [err(f.error ?? "Not found.")];
  const ad = f.item;
  switch (verb) {
    case "pause":
    case "hide":
      saveAds(ads.map((x) => (x.id === ad.id ? { ...x, active: false } : x)));
      return [ok(ad.title + " paused.")];
    case "resume":
    case "show":
      saveAds(ads.map((x) => (x.id === ad.id ? { ...x, active: true } : x)));
      return [ok(ad.title + " is active again.")];
    case "remove":
    case "delete":
    case "rm":
      if (!a.yes) return [err("This removes the ad " + ad.title + ". Run again with --yes to confirm.")];
      saveAds(ads.filter((x) => x.id !== ad.id));
      return [ok(ad.title + " removed.")];
    default:
      return [err("Ad commands: add, pause, resume, remove.")];
  }
}

async function downloadCmd(verb: string, a: ReturnType<typeof parseArgs>): Promise<Line[]> {
  const list = loadDownloads();
  const ref = a.pos.join(" ");
  if (verb === "add" || verb === "new" || verb === "create") {
    const title = (a.opt.title ?? ref).trim();
    const link = (a.opt.link ?? "").trim();
    const bad = checkDownload({ title, source: "link", link, hasFile: false });
    if (bad) return [err(bad + " (Files are uploaded on the App Downloads page.)")];
    const want = (a.opt.platform ?? "").toLowerCase() as Platform;
    if (a.opt.platform && !(want in PLATFORM_LABEL)) return [err("Platform must be: " + Object.keys(PLATFORM_LABEL).join(", ") + ".")];
    const item: DownloadItem = {
      id: "d" + Date.now(), title, desc: a.opt.desc ?? "", version: a.opt.version ?? "",
      platform: a.opt.platform ? want : platformOf(link.split("?")[0]), source: "link", fileName: "", originalName: "",
      size: 0, url: link, active: true, published: false, created: dlDate(),
    };
    if (!saveDownloads([item, ...list])) return [err("Could not save.")];
    return [ok('Download "' + title + '" added as a draft. Say: publish')];
  }
  const f = find(list, ref, (x) => [x.title, x.id]);
  if (!f.item) return [err(f.error ?? "Not found.")];
  const d = f.item;
  switch (verb) {
    case "hide":
    case "pause":
      saveDownloads(list.map((x) => (x.id === d.id ? { ...x, active: false } : x)));
      return [ok(d.title + " hidden.")];
    case "show":
    case "resume":
      saveDownloads(list.map((x) => (x.id === d.id ? { ...x, active: true } : x)));
      return [ok(d.title + " is visible again.")];
    case "remove":
    case "delete":
    case "rm":
      if (!a.yes) return [err("This removes " + d.title + ". Run again with --yes to confirm.")];
      if (d.source === "file") await deleteFile(d.id);
      saveDownloads(list.filter((x) => x.id !== d.id));
      return [ok(d.title + " removed.")];
    default:
      return [err("Download commands: add, hide, show, remove.")];
  }
}

function featureCmd(verb: string, a: ReturnType<typeof parseArgs>): Line[] {
  if (verb === "list") return listCmd("feature", a.pos.join(" "));
  if (verb !== "on" && verb !== "off" && verb !== "enable" && verb !== "disable") return [err("Feature commands: on <name>, off <name>, list.")];
  const value = verb === "on" || verb === "enable";
  const f = find(FEATURES, a.pos.join(" "), (x) => [x.key, x.label]);
  if (!f.item) return [err(f.error ?? "Not found.")];
  if (!saveDraft({ ...loadDraft(), [f.item.key]: value })) return [err("Could not save.")];
  return [ok(f.item.label + " set to " + (value ? "ON" : "OFF") + " as a draft. Say: publish")];
}

function userCmd(verb: string, a: ReturnType<typeof parseArgs>): Line[] {
  const users = loadUsers();
  if (verb === "add" || verb === "new" || verb === "invite") {
    const email = (a.opt.email ?? a.pos[0] ?? "").trim().toLowerCase();
    const bad = checkEmail(email, users);
    if (bad) return [err(bad)];
    const roleWord = (a.opt.role ?? "Editor").toLowerCase();
    const role = ROLES.find((r) => r.toLowerCase() === roleWord);
    if (!role) return [err("Role must be Owner, Editor or Viewer.")];
    const user: User = { id: "u" + Date.now(), name: (a.opt.name ?? "").trim() || nameFromEmail(email), email, role, status: "invited", last: "-" };
    if (!saveUsers([user, ...users])) return [err("Could not save.")];
    return [ok(email + " added as " + role + " (invited).")];
  }
  const f = find(users, a.pos[0] ?? "", (u) => [u.email, u.name]);
  if (!f.item) return [err(f.error ?? "Not found.")];
  const u = f.item;
  const lastOwner = u.role === "Owner" && u.status === "active" && activeOwners(users) <= 1;
  const LAST = "At least one active Owner is required. Make someone else an Owner first.";
  const setStatus = (status: UserStatus): Line[] => {
    if (lastOwner && status !== "active") return [err(LAST)];
    saveUsers(users.map((x) => (x.id === u.id ? { ...x, status } : x)));
    return [ok(u.email + " is now " + status + ".")];
  };
  switch (verb) {
    case "disable":
    case "pause":
      return setStatus("disabled");
    case "enable":
    case "resume":
      return setStatus("active");
    case "role": {
      const role: Role | undefined = ROLES.find((r) => r.toLowerCase() === (a.pos[1] ?? "").toLowerCase());
      if (!role) return [err("Usage: user role <email> Owner|Editor|Viewer")];
      if (lastOwner && role !== "Owner") return [err(LAST)];
      saveUsers(users.map((x) => (x.id === u.id ? { ...x, role } : x)));
      return [ok(u.email + " is now " + role + ".")];
    }
    case "remove":
    case "delete":
    case "rm":
      if (lastOwner) return [err(LAST)];
      if (!a.yes) return [err("This removes " + u.email + ". Run again with --yes to confirm.")];
      saveUsers(users.filter((x) => x.id !== u.id));
      return [ok(u.email + " removed.")];
    default:
      return [err("User commands: add, role, disable, enable, remove.")];
  }
}

function publishCmd(note: string): Line[] {
  const pending = loadPending();
  if (pending.length === 0) return [info("Nothing to publish.")];
  const store = loadStore();
  const version = nextVersion(store.list);
  const rel: Release = { version, scope: note.trim() || pending.map((p) => p.title).join(", "), items: pending.length, date: todayLabel() };
  const next: Store = { list: [rel, ...store.list], live: version };
  if (!saveStore(next)) return [err("Could not publish (storage blocked or full).")];
  publishDrafts();
  const saved = saveSnapshot(captureLive(version));
  const lines: Line[] = [ok(version + " is live (" + pending.length + " change" + (pending.length === 1 ? "" : "s") + "). Simulated for now.")];
  if (!saved) lines.push(err("Rollback data could not be saved (storage full)."));
  return lines;
}

async function backupCmd(): Promise<Line[]> {
  const r = await buildBackup(false);
  const blob = new Blob([JSON.stringify(r.backup)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "saleproof-admin-backup-" + new Date().toISOString().slice(0, 10) + ".json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return [ok("Backup downloaded (" + formatSize(blob.size) + ", without uploaded files).")];
}

export async function runCommand(line: string): Promise<Line[]> {
  const toks = tokenize(line);
  if (toks.length === 0) return [];
  let first = toks[0].t.toLowerCase();
  let rest = toks.slice(1);
  if (first === "ls") first = "list";

  // "pause shop ali" -> "shop pause ali"
  if (VERBS.includes(first) && rest.length > 0 && !rest[0].q && NOUNS[rest[0].t.toLowerCase()]) {
    const noun = rest[0].t.toLowerCase();
    rest = [{ t: first, q: false }, ...rest.slice(1)];
    first = noun;
  }
  const noun = NOUNS[first];

  switch (first) {
    case "help":
    case "?":
      return HELP.map((t) => (t.startsWith("  ") || t.startsWith("You ") ? out(t) : info(t)));
    case "stats":
    case "status":
      return stats();
    case "pending":
      return loadPending().length === 0 ? [info("Nothing waiting.")] : loadPending().map((p) => out(p.title + "   (" + p.meta + ")"));
    case "publish":
      return publishCmd(rest.map((t) => t.t).join(" "));
    case "discard": {
      if (!parseArgs(rest).yes) return [err("This throws away all drafts. Run again with --yes to confirm.")];
      discardDrafts();
      return [ok("All drafts discarded.")];
    }
    case "backup":
      return backupCmd();
    case "list": {
      const what = (rest[0]?.t ?? "").toLowerCase();
      const key = NOUNS[what] ?? (what === "media" ? "media" : what === "datasets" || what === "dataset" ? "dataset" : what === "releases" || what === "release" ? "release" : what);
      return listCmd(key, rest.slice(1).map((t) => t.t).join(" "));
    }
  }

  if (noun) {
    const verb = (rest[0]?.t ?? "").toLowerCase();
    const a = parseArgs(rest.slice(1));
    if (!verb) return [err("What should I do with " + first + "? Type help.")];
    if (noun === "shop") return shopCmd(verb, a);
    if (noun === "ad") return adCmd(verb, a);
    if (noun === "download") return downloadCmd(verb, a);
    if (noun === "feature") return featureCmd(verb, a);
    if (noun === "user") return userCmd(verb, a);
  }
  return [err('I did not understand "' + line.trim() + '". Type help to see what you can do.')];
}