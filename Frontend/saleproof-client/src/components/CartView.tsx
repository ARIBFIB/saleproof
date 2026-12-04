"use client";

import Link from "next/link";
import { useMemo } from "react";
import { clearCart, rs, setQty, useCart } from "@/lib/cart";
import { isImage } from "@/lib/format";
import type { Lite } from "@/lib/lite";

type Props = { sub: string; lite: Lite[]; shopHref: string; shopLabel: string; checkoutHref: string; totalLabel: string };

export default function CartView({ sub, lite, shopHref, shopLabel, checkoutHref, totalLabel }: Props) {
  const { lines, ready } = useCart(sub);
  const byId = useMemo(() => new Map(lite.map((x) => [x.id, x])), [lite]);
  const valid = lines.filter((l) => byId.has(l.id));

  if (!ready) return <div className="empty">Loading your cart...</div>;
  if (valid.length === 0) {
    return (
      <div className="empty">
        Your cart is empty. <Link href={shopHref} className="back">Browse {shopLabel}</Link>
      </div>
    );
  }

  let total = 0;
  let unpriced = false;
  for (const l of valid) {
    const p = byId.get(l.id)!.p;
    if (p === null) unpriced = true;
    else total += p * l.qty;
  }

  return (
    <>
      <div className="list">
        {valid.map((l) => {
          const it = byId.get(l.id)!;
          return (
            <div key={l.id} className="card row">
              {isImage(it.im) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={it.im} alt="" className="pic" />
              ) : null}
              <div className="body">
                <Link href={"/s/" + sub + "/item/" + l.id}><strong>{it.t}</strong></Link>
                <span className="muted">{it.p === null ? "Price on request" : rs(it.p) + " each"}</span>
              </div>
              <div className="qty" role="group" aria-label={"Quantity of " + it.t}>
                <button type="button" className="btn" onClick={() => setQty(sub, l.id, l.qty - 1)} aria-label="Less">-</button>
                <span className="qty-num">{l.qty}</span>
                <button type="button" className="btn" onClick={() => setQty(sub, l.id, l.qty + 1)} aria-label="More">+</button>
              </div>
              <span className="price cart-line">{it.p === null ? "-" : rs(it.p * l.qty)}</span>
              <button type="button" className="btn" onClick={() => setQty(sub, l.id, 0)}>Remove</button>
            </div>
          );
        })}
      </div>

      <div className="cart-total">
        <div>
          <span className="muted">{totalLabel}{unpriced ? " (without items priced on request)" : ""}</span>
          <div className="price">{rs(total)}</div>
        </div>
        <div className="actions">
          <button type="button" className="btn" onClick={() => clearCart(sub)}>Clear cart</button>
          <Link href={checkoutHref} className="btn btn-primary">Checkout</Link>
        </div>
      </div>
    </>
  );
}