import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import ShopFrame from "@/components/ShopFrame";
import AdBox from "@/components/AdBox";
import AddToCart from "@/components/AddToCart";
import { findShop, loadSite } from "@/lib/data";
import { pickAd } from "@/lib/ads";
import { feature } from "@/lib/settings";
import { cfgFor } from "@/lib/layouts";
import { indexOfRow, rowIds } from "@/lib/rowid";
import { isImage, slot, text } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ItemPage({ params }: { params: Promise<{ sub: string; i: string }> }) {
  const { sub, i } = await params;
  const found = await findShop(sub);
  if (!found || !found.dataset || found.shop.status !== "live") notFound();
  const { shop, dataset } = found;
  const ids = rowIds(dataset.rows);
  // Old links used the record number (/item/5). They still work: they are sent to the stable address.
  if (/^\d+$/.test(i)) {
    const stable = ids[Number.parseInt(i, 10)];
    if (stable) redirect("/s/" + shop.sub + "/item/" + stable);
    notFound();
  }
  const idx = indexOfRow(dataset.rows, i);
  const row = idx >= 0 ? dataset.rows[idx] : undefined;
  if (!row) notFound();

  const cfg = cfgFor(dataset.layout, dataset.options);
  const title = cfg.title ? slot(row, dataset.map, cfg.title) || "Untitled" : "Record " + (idx + 1);
  const img = cfg.image && dataset.map[cfg.image] ? slot(row, dataset.map, cfg.image, 400) : "";
  const phone = cfg.call ? slot(row, dataset.map, cfg.call) : "";
  const keys = Object.keys(row);
  const site = await loadSite(shop.id);
  const detailAd = feature(site, "ad-detail", true) ? pickAd(site, shop.id, "detail") : null;
  const ordering = feature(site, "ordering", true);

  return (
    <ShopFrame shop={shop} dataset={dataset}>
      <Link href={"/s/" + shop.sub} className="back">
        &larr; Back to {cfg.nav}
      </Link>
      <div className="detail">
        {isImage(img) ? <img src={img} alt="" className="pic" /> : null}
        <div className="info">
          <h1>{title}</h1>
          <div>
            {keys.map((k) => (
              <div key={k} className="kv-row">
                <span>{k}</span>
                <span>{text(row[k]) || "-"}</span>
              </div>
            ))}
          </div>
          <div className="actions">
            {cfg.cart ? (
              ordering ? (
                <AddToCart sub={shop.sub} id={ids[idx]} label={cfg.action ?? "Add to cart"} cartHref={"/s/" + shop.sub + "/cart"} />
              ) : null
            ) : cfg.form ? (
              <Link href={"/s/" + shop.sub + "/form/" + cfg.form.slug + "?item=" + ids[idx]} className="btn btn-primary">
                {cfg.action ?? cfg.form.title}
              </Link>
            ) : null}
            {phone && !cfg.form ? (
              <a href={"tel:" + phone.replace(/[^+\d]/g, "")} className="btn btn-primary">
                {cfg.action ?? "Call"}
              </a>
            ) : null}
            {phone && cfg.form ? (
              <a href={"tel:" + phone.replace(/[^+\d]/g, "")} className="btn">
                Call
              </a>
            ) : null}
          </div>
        </div>
      </div>
      {detailAd ? (
        <div style={{ marginTop: 24 }}>
          <AdBox ad={detailAd} wide />
        </div>
      ) : null}
    </ShopFrame>
  );
}
