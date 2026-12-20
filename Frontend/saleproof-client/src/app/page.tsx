import Link from "next/link";
import LangSwitch from "@/components/LangSwitch";
import { loadSite } from "@/lib/data";
import { getLang, tr } from "@/lib/i18n";
import { cfgFor } from "@/lib/layouts";
import { feature } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function Home() {
  const site = await loadSite();
  const lang = await getLang(site);
  const canSwitch = feature(site, "urdu", true) && feature(site, "lang-switch", true);
  const cta = tr(site, lang, "home.cta", "Shop now");
  const live = site.shops.filter((s) => s.status === "live" && site.assign[s.id] && site.datasets[site.assign[s.id]]);
  return (
    <main className="wrap">
      <div className="home-top">
        <h1>{tr(site, lang, "home.title", "SaleProof shops")}</h1>
        {canSwitch ? <LangSwitch current={lang} /> : null}
      </div>
      <p className="muted">{tr(site, lang, "home.subtitle", "Pick a shop to browse.")}</p>
      <p className="muted" style={{ fontSize: 13 }}>
        Development index. In production each shop opens on its own address, like <strong>name.{site.baseDomain}</strong>. Data comes from data/site-data.json
        {site.generated ? " (" + site.generated + ")" : ""}.
      </p>
      {feature(site, "downloads", true) && (site.downloads ?? []).length > 0 ? (
        <p>
          <Link href="/downloads" className="btn btn-primary">
            {tr(site, lang, "downloads.title", "Downloads")}
          </Link>
        </p>
      ) : null}
      {live.length === 0 ? <div className="empty">No live shop with data yet. Export site data from the admin.</div> : null}
      <div className="shop-cards">
        {live.map((s) => {
          const ds = site.datasets[site.assign[s.id]];
          return (
            <Link key={s.id} href={"/s/" + s.sub} className="card">
              <strong>{s.name}</strong>
              <span className="muted">{s.city}</span>
              <div className="chips">
                <span className="chip">{cfgFor(ds.layout, ds.options).nav}</span>
                <span className="chip">{ds.rows.length} records</span>
              </div>
              <span className="muted">
                {s.sub}.{site.baseDomain}
              </span>
              <span className="btn btn-primary">{cta}</span>
            </Link>
          );
        })}
      </div>
    </main>
  );
}
