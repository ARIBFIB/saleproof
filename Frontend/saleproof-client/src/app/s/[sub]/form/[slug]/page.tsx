import Link from "next/link";
import { notFound } from "next/navigation";
import ShopFrame from "@/components/ShopFrame";
import FormPage from "@/components/FormPage";
import { findShop, loadSite } from "@/lib/data";
import { getLang, tr } from "@/lib/i18n";
import { feature } from "@/lib/settings";
import { CFG } from "@/lib/layouts";
import { slot } from "@/lib/format";
import { buildLite } from "@/lib/lite";
import { indexOfRow } from "@/lib/rowid";

export const dynamic = "force-dynamic";

export default async function FormRoute({
  params,
  searchParams,
}: {
  params: Promise<{ sub: string; slug: string }>;
  searchParams: Promise<{ item?: string }>;
}) {
  const { sub, slug } = await params;
  const { item } = await searchParams;
  const found = await findShop(sub);
  if (!found || !found.dataset || found.shop.status !== "live") notFound();
  const { shop, dataset } = found;
  const cfg = CFG[dataset.layout];
  if (!cfg.form || cfg.form.slug !== slug) notFound();
  const site = await loadSite(shop.id);
  if (cfg.cart && !feature(site, "ordering", true)) notFound();
  const totalLabel = tr(site, await getLang(site), "billing.total", "Total");

  // ?item= is a record id (or an old record number from an earlier link).
  const idx = item === undefined ? -1 : /^\d+$/.test(item) ? Number.parseInt(item, 10) : indexOfRow(dataset.rows, item);
  const row = idx >= 0 ? dataset.rows[idx] : undefined;
  const about = row && cfg.title ? slot(row, dataset.map, cfg.title) : "";

  return (
    <ShopFrame shop={shop} dataset={dataset}>
      <Link href={"/s/" + shop.sub} className="back">
        &larr; Back to {cfg.nav}
      </Link>
      <h1>{cfg.form.title}</h1>
      <FormPage
        sub={shop.sub}
        slug={cfg.form.slug}
        fields={cfg.form.fields}
        button={cfg.form.button}
        about={cfg.cart ? "" : about}
        cart={cfg.cart ?? false}
        lite={cfg.cart ? buildLite(dataset) : undefined}
        totalLabel={totalLabel}
      />
    </ShopFrame>
  );
}
