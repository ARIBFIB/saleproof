import Link from "next/link";
import AdBox from "@/components/AdBox";
import CartLink from "@/components/CartLink";
import LangSwitch from "@/components/LangSwitch";
import { loadSite } from "@/lib/data";
import { pickAd } from "@/lib/ads";
import { getLang, tr } from "@/lib/i18n";
import { feature } from "@/lib/settings";
import type { Dataset, Shop } from "@/lib/types";
import { cfgFor } from "@/lib/layouts";

export default async function ShopFrame({ shop, dataset, children }: { shop: Shop; dataset: Dataset | null; children: React.ReactNode }) {
  const cfg = dataset ? cfgFor(dataset.layout, dataset.options) : null;
  const site = await loadSite(shop.id);
  const lang = await getLang(site);
  const topAd = feature(site, "ad-top", true) ? pickAd(site, shop.id, "top") : null;
  const cartOn = !!cfg?.cart && feature(site, "ordering", true);
  const canSwitch = feature(site, "urdu", true) && feature(site, "lang-switch", true);
  const logo = site.settings?.theme?.logo;
  const logoOk = typeof logo === "string" && logo.startsWith("data:image/");
  return (
    <>
      <header className="site-head">
        <div className="wrap">
          <Link href={"/s/" + shop.sub} className="brand">
            {logoOk ? <img src={logo as string} alt="" className="logo-img" /> : null}
            <span>
              {shop.name}
              <small>{shop.city}</small>
            </span>
          </Link>
          <nav className="site-nav">
            {cfg ? (
              <Link href={"/s/" + shop.sub} className="on">
                {cfg.nav}
              </Link>
            ) : null}
            {cartOn ? <CartLink sub={shop.sub} /> : null}
            {feature(site, "downloads", true) && site.downloads && site.downloads.length > 0 ? (
              <Link href="/downloads">{tr(site, lang, "downloads.title", "Downloads")}</Link>
            ) : null}
            <Link href="/">{tr(site, lang, "nav.home", "All shops")}</Link>
            {canSwitch ? <LangSwitch current={lang} /> : null}
          </nav>
        </div>
      </header>
      {topAd ? (
        <div className="wrap ad-top">
          <AdBox ad={topAd} wide />
        </div>
      ) : null}
      {dataset && !dataset.published ? <div className="ribbon">Draft preview: this data is not published yet.</div> : null}
      <main className="wrap">{children}</main>
      <footer className="site-foot">
        <div className="wrap">
          <span>
            {shop.name} &middot; {tr(site, lang, "footer.rights", "All rights reserved")}
          </span>
          <span className="muted">{tr(site, lang, "footer.help", "Need help?")}</span>
        </div>
      </footer>
    </>
  );
}
