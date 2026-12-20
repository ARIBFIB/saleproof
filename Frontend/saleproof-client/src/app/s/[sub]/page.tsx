import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ShopFrame from "@/components/ShopFrame";
import ItemList from "@/components/ItemList";
import { findShop, loadSite } from "@/lib/data";
import { pickAd } from "@/lib/ads";
import { feature } from "@/lib/settings";
import { cfgFor } from "@/lib/layouts";
import { rowIds } from "@/lib/rowid";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ sub: string }> }): Promise<Metadata> {
  const { sub } = await params;
  const found = await findShop(sub);
  if (!found) return { title: "Shop not found", robots: { index: false, follow: false } };
  const { shop } = found;
  const title = shop.city ? shop.name + " - " + shop.city : shop.name;
  if (shop.status !== "live") return { title, robots: { index: false, follow: false } };
  return { title, description: title + " on getsaleproof" };
}

export default async function ShopPage({ params }: { params: Promise<{ sub: string }> }) {
  const { sub } = await params;
  const found = await findShop(sub);
  if (!found) notFound();
  const { shop, dataset } = found;

  if (shop.status !== "live") {
    return (
      <ShopFrame shop={shop} dataset={null}>
        <div className="empty">This shop is not available right now.</div>
      </ShopFrame>
    );
  }
  if (!dataset) {
    return (
      <ShopFrame shop={shop} dataset={null}>
        <div className="empty">Coming soon.</div>
      </ShopFrame>
    );
  }
  const site = await loadSite(shop.id);
  const inlineAd = feature(site, "ad-list", true) ? pickAd(site, shop.id, "inline") : null;
  return (
    <ShopFrame shop={shop} dataset={dataset}>
      <h1>{cfgFor(dataset.layout, dataset.options).nav}</h1>
      <p className="muted">{dataset.name}</p>
      <ItemList
        sub={shop.sub}
        ids={rowIds(dataset.rows)}
        layout={dataset.layout}
        options={dataset.options}
        map={dataset.map}
        rows={dataset.rows}
        inlineAd={inlineAd}
        showSearch={feature(site, "shop-search", true)}
      />
    </ShopFrame>
  );
}
