import { notFound } from "next/navigation";
import ShopFrame from "@/components/ShopFrame";
import CartView from "@/components/CartView";
import { findShop, loadSite } from "@/lib/data";
import { getLang, tr } from "@/lib/i18n";
import { feature } from "@/lib/settings";
import { CFG } from "@/lib/layouts";
import { buildLite } from "@/lib/lite";

export const dynamic = "force-dynamic";

export default async function CartPage({ params }: { params: Promise<{ sub: string }> }) {
  const { sub } = await params;
  const found = await findShop(sub);
  if (!found || !found.dataset || found.shop.status !== "live") notFound();
  const { shop, dataset } = found;
  const cfg = CFG[dataset.layout];
  const site = await loadSite(shop.id);
  if (!cfg.cart || !cfg.form || !feature(site, "ordering", true)) notFound();
  const totalLabel = tr(site, await getLang(site), "billing.total", "Total");

  return (
    <ShopFrame shop={shop} dataset={dataset}>
      <h1>Your cart</h1>
      <CartView
        sub={shop.sub}
        lite={buildLite(dataset)}
        totalLabel={totalLabel}
        shopHref={"/s/" + shop.sub}
        shopLabel={cfg.nav}
        checkoutHref={"/s/" + shop.sub + "/form/" + cfg.form.slug}
      />
    </ShopFrame>
  );
}
