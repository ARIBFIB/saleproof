"use client";

import Link from "next/link";
import { useState } from "react";
import { addLine } from "@/lib/cart";

type Props = { sub: string; id: string; label: string; cartHref: string };

export default function AddToCart({ sub, id, label, cartHref }: Props) {
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(0);

  function add() {
    addLine(sub, id, qty);
    setAdded((n) => n + qty);
    setQty(1);
  }

  return (
    <div className="add-cart">
      <div className="qty" role="group" aria-label="Quantity">
        <button type="button" className="btn" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Less">-</button>
        <span className="qty-num">{qty}</span>
        <button type="button" className="btn" onClick={() => setQty((q) => Math.min(99, q + 1))} aria-label="More">+</button>
      </div>
      <button type="button" className="btn btn-primary" onClick={add}>{label}</button>
      {added > 0 ? (
        <span className="add-note">
          {added} in your cart. <Link href={cartHref} className="back">View cart</Link>
        </span>
      ) : null}
    </div>
  );
}