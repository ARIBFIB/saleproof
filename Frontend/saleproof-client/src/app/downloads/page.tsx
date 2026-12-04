import Link from "next/link";
import { loadSite } from "@/lib/data";
import { getLang, tr } from "@/lib/i18n";
import { feature } from "@/lib/settings";

export const dynamic = "force-dynamic";

const LABEL: Record<string, string> = {
  windows: "Windows",
  android: "Android",
  ios: "iPhone / iPad",
  mac: "macOS",
  linux: "Linux",
  archive: "Archive",
  other: "File",
};

function sizeText(n: number): string {
  if (!n || n <= 0) return "";
  if (n < 1024 * 1024) return Math.max(1, Math.round(n / 1024)) + " KB";
  if (n < 1024 * 1024 * 1024) return (n / (1024 * 1024)).toFixed(1) + " MB";
  return (n / (1024 * 1024 * 1024)).toFixed(2) + " GB";
}

// Only plain web links or files from our own /downloads folder are allowed.
function safeHref(h: string): boolean {
  return /^https?:\/\/\S+$/i.test(h) || h.startsWith("/downloads/");
}

export default async function DownloadsPage() {
  const site = await loadSite();
  const lang = await getLang(site);
  const list = (feature(site, "downloads", true) ? site.downloads ?? [] : []).filter((d) => typeof d.href === "string" && safeHref(d.href));
  return (
    <main className="wrap">
      <Link href="/" className="muted">&larr; {tr(site, lang, "nav.home", "All shops")}</Link>
      <h1>{tr(site, lang, "downloads.title", "Downloads")}</h1>
      <p className="muted">{tr(site, lang, "downloads.subtitle", "Get the app for your device.")}</p>
      {list.length === 0 ? <div className="empty">No downloads yet.</div> : null}
      <div className="dl-list">
        {list.map((d) => (
          <div key={d.id} className="dl-item">
            <div className="dl-info">
              <strong>{d.title}{d.version ? " v" + d.version.replace(/^v/i, "") : ""}</strong>
              {d.desc ? <span className="muted">{d.desc}</span> : null}
              <div className="chips">
                <span className="chip">{LABEL[d.platform] ?? LABEL.other}</span>
                {sizeText(d.size) ? <span className="chip">{sizeText(d.size)}</span> : null}
              </div>
            </div>
            {d.external ? (
              <a className="btn btn-primary" href={d.href} target="_blank" rel="noopener noreferrer">
                {tr(site, lang, "downloads.button", "Download")}
              </a>
            ) : (
              <a className="btn btn-primary" href={d.href} download={d.fileName || undefined}>
                {tr(site, lang, "downloads.button", "Download")}
              </a>
            )}
          </div>
        ))}
      </div>
    </main>
  );
}