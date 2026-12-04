"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { IconName } from "@/components/Icon";
import { loadAds } from "@/lib/ads";
import { listComponents } from "@/lib/componentStore";
import { loadPending } from "@/lib/releases";

// Optional admin tools that can be turned on or off in Settings.
// Turning a tool off only hides it. Saved data is kept and the live client site does not change.
// Placeholder logic (saved in localStorage). Replace with api() calls (src/lib/api.ts) when the backend is ready.

export type ModuleId = "ads" | "designer" | "custom";
export type PathState = "on" | "off" | "loading";

export type OptionalModule = {
  id: ModuleId;
  label: string;
  desc: string;
  adds: string[];
  icon: IconName;
  paths: string[];
  defaultOn: boolean; // first run only. A tool that already has data starts turned on.
};

// To make a tool always available, remove it from this list.
export const MODULES: OptionalModule[] = [
  {
    id: "ads",
    label: "Ads Manager",
    icon: "trending",
    paths: ["/ads-manager"],
    defaultOn: false,
    desc: "Create banner ads and choose which shops show them.",
    adds: [
      "Banner ads with an image, text and link",
      "Show ads at the top, inside lists or on item pages",
      "Target all shops or only some, with start and end dates",
    ],
  },
  {
    id: "designer",
    label: "Component Designer",
    icon: "layout",
    paths: ["/component-designer"],
    defaultOn: true,
    desc: "Choose button designs, animated backgrounds and borders for the client site.",
    adds: ["Ready-made button designs", "Animated backgrounds", "Border styles", "Live preview before publishing"],
  },
  {
    id: "custom",
    label: "Custom Components",
    icon: "layout",
    paths: ["/add-component"],
    defaultOn: false,
    desc: "Paste a prompt from 21st.dev to preview and save your own components (advanced).",
    adds: ["Paste and preview React components", "A library to edit, duplicate, export and import them"],
  },
];

export const MODULES_KEY = "sp-admin-modules";

type State = { ready: boolean; on: Record<ModuleId, boolean> };

const OFF: Record<ModuleId, boolean> = { ads: false, designer: false, custom: false };
const SERVER_STATE: State = { ready: false, on: OFF };

let state: State = SERVER_STATE;
const listeners = new Set<() => void>();
let started = false;

function publish(next: State): void {
  state = next;
  listeners.forEach((l) => l());
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

function readStored(): Partial<Record<ModuleId, boolean>> {
  const out: Partial<Record<ModuleId, boolean>> = {};
  try {
    const raw = localStorage.getItem(MODULES_KEY);
    if (!raw) return out;
    const data = JSON.parse(raw) as unknown;
    if (typeof data !== "object" || data === null) return out;
    for (const m of MODULES) {
      const v = (data as Record<string, unknown>)[m.id];
      if (typeof v === "boolean") out[m.id] = v;
    }
  } catch {
    /* nothing saved yet */
  }
  return out;
}

function writeStored(on: Record<ModuleId, boolean>): void {
  try {
    localStorage.setItem(MODULES_KEY, JSON.stringify(on));
  } catch {
    /* storage blocked: the choice lasts until the page is closed */
  }
}

async function hasData(id: ModuleId): Promise<boolean> {
  try {
    if (id === "ads") return loadAds().length > 0;
    if (id === "custom") return (await listComponents()).length > 0;
  } catch {
    /* treat as no data */
  }
  return false;
}

async function init(): Promise<void> {
  if (started) return;
  started = true;
  const on: Record<ModuleId, boolean> = { ...OFF };
  try {
    const stored = readStored();
    let decided = true;
    for (const m of MODULES) {
      const v = stored[m.id];
      if (typeof v === "boolean") {
        on[m.id] = v;
      } else {
        decided = false;
        on[m.id] = m.defaultOn || (await hasData(m.id));
      }
    }
    if (!decided) writeStored(on);
  } catch {
    for (const m of MODULES) on[m.id] = m.defaultOn;
  }
  publish({ ready: true, on });
  window.addEventListener("storage", (e) => {
    if (e.key !== MODULES_KEY) return;
    const st = readStored();
    const next = { ...state.on };
    for (const m of MODULES) {
      const v = st[m.id];
      if (typeof v === "boolean") next[m.id] = v;
    }
    publish({ ready: true, on: next });
  });
}

export function moduleOfPath(pathname: string): OptionalModule | undefined {
  return MODULES.find((m) => m.paths.some((p) => pathname === p || pathname.startsWith(p + "/")));
}

export function setModule(id: ModuleId, value: boolean): void {
  const on = { ...state.on, [id]: value };
  writeStored(on);
  publish({ ready: true, on });
}

// Reasons why a tool cannot be turned off right now (empty list = it can).
export function blockersFor(id: ModuleId): string[] {
  if (id === "designer") {
    try {
      const n = loadPending().filter((p) => p.id === "components" || p.id === "border" || p.id === "background").length;
      if (n > 0) {
        return [n + " unpublished design draft" + (n === 1 ? "" : "s") + ". Publish or discard " + (n === 1 ? "it" : "them") + " first."];
      }
    } catch {
      /* ignore */
    }
  }
  return [];
}

export function useModules() {
  const s = useSyncExternalStore(
    subscribe,
    () => state,
    () => SERVER_STATE,
  );
  useEffect(() => {
    void init();
  }, []);
  return {
    ready: s.ready,
    // Changes whenever a tool is switched. Use it as a hook dependency.
    sig: (s.ready ? "1" : "0") + MODULES.map((m) => (s.on[m.id] ? "1" : "0")).join(""),
    isOn: (id: ModuleId): boolean => s.on[id],
    pathState: (pathname: string): PathState => {
      const m = moduleOfPath(pathname);
      if (!m) return "on";
      if (!s.ready) return "loading";
      return s.on[m.id] ? "on" : "off";
    },
  };
}