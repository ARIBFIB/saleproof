import { notFound } from "next/navigation";
import ShopFrame from "@/components/ShopFrame";
import ItemList from "@/components/ItemList";
import { findShop, loadSite } from "@/lib/data";
import { pickAd } from "@/lib/ads";
import { feature } from "@/lib/settings";
import { CFG } from "@/lib/layouts";

export const dynamic = "force-dynamic";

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
  const site = await loadSite();
  const inlineAd = feature(site, "ad-list", true) ? pickAd(site, shop.id, "inline") : null;
  return (
    <ShopFrame shop={shop} dataset={dataset}>
      <h1>{CFG[dataset.layout].nav}</h1>
      <p className="muted">{dataset.name}</p>
      <ItemList sub={shop.sub} layout={dataset.layout} map={dataset.map} rows={dataset.rows} inlineAd={inlineAd} showSearch={feature(site, "shop-search", true)} />
    </ShopFrame>
  );
}