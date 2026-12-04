"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import { loadAds } from "@/lib/ads";
import { exportDownloads } from "@/lib/downloads";
import { loadAssign } from "@/lib/assign";
import { CONTENT } from "@/lib/content";
import { loadLive as loadLiveFeatures } from "@/lib/features";
import { loadPending } from "@/lib/releases";
import { loadLiveContent, loadLiveTheme, type Pair } from "@/lib/live";
import { loadDatasets } from "@/lib/datasets";
import { exportComponents } from "@/lib/buttons";
import { exportBackground } from "@/lib/backgrounds";
import { exportBorder } from "@/lib/borders";
import { BASE_DOMAIN, loadShops } from "@/lib/shops";

const DEFAULT_THEME = { primary: "#673ab7", radius: 12, font: "sans", mode: "system", logo: null as string | null };

export default function ExportSiteData() {
  const [msg, setMsg] = useState("");

  function download() {
    const shops = loadShops();
    const datasets = loadDatasets();
    const assign = loadAssign();
    const ads = loadAds();

    // Only published (live) data is exported. Drafts wait for Publish Center.
    const liveText = loadLiveContent();
    const content: Record<string, Pair> = {};
    for (const e of CONTENT) content[e.key] = liveText[e.key] ?? { en: e.en, ur: e.ur };
    const theme = { ...DEFAULT_THEME, ...(loadLiveTheme() ?? {}) };
    const features = loadLiveFeatures();

    const used: Record<string, unknown> = {};
    let linked = 0;
    for (const shop of shops) {
      const d = datasets.find((x) => x.id === assign[shop.id] && x.published);
      if (d) {
        used[d.id] = { id: d.id, name: d.name, layout: d.layout, map: d.map, rows: d.rows, published: d.published };
        linked += 1;
      }
    }

    const components = { ...exportComponents(), background: exportBackground(), border: exportBorder() };
    const payload = {
      generated: new Date().toISOString(),
      baseDomain: BASE_DOMAIN,
      shops: shops.map((s) => ({ id: s.id, name: s.name, city: s.city, sub: s.sub, status: s.status, icon: s.icon ?? null })),
      datasets: used,
      assign: Object.fromEntries(Object.entries(assign).filter(([, id]) => id in used)),
      settings: { theme, content, features, components },
      downloads: exportDownloads(),
      ads: ads.map((a) => ({
        id: a.id,
        title: a.title,
        text: a.text,
        image: a.image,
        link: a.link,
        slot: a.slot,
        target: a.target,
        start: a.start,
        end: a.end,
        active: a.active,
      })),
    };

    try {
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "site-data.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      const waiting = loadPending().length;
      setMsg((waiting > 0 ? "Note: " + waiting + " unpublished draft group(s) were NOT included. Publish them first if needed. " : "") + "Downloaded site-data.json with " + shops.length + " shops and " + linked + " linked data sets and " + ads.length + " ads. Online ordering is " + (features.ordering ? "ON" : "OFF (cart hidden)") + "; ad slots: top " + (features["ad-top"] ? "ON" : "OFF") + ", list " + (features["ad-list"] ? "ON" : "OFF") + ".");
    } catch {
      setMsg("Could not create the file in this browser.");
    }
  }

  return (
    <div className="card" style={{ marginTop: 16 }}>
      <div className="card-head">
        <h3>Send data to the client site</h3>
        <button type="button" className="btn btn-primary" onClick={download}>
          <Icon name="upload" size={18} /> Export site data
        </button>
      </div>
      <p className="muted" style={{ margin: 0 }}>
        Downloads <strong>site-data.json</strong>. Put it in <strong>saleproof-client\public</strong> (replace the old one), then open
        http://localhost:3002. Only published changes are included (shops and ads are always current). It carries shops, data, ads, theme, English/Urdu texts and feature toggles. Until the backend is ready, this file is how the client site gets everything.
      </p>
      {msg ? <p role="status" className="muted notice" style={{ marginTop: 12 }}>{msg}</p> : null}
    </div>
  );
}
