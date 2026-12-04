"use client";

import Link from "next/link";
import { useCart } from "@/lib/cart";

export default function CartLink({ sub }: { sub: string }) {
  const { lines, ready } = useCart(sub);
  const n = lines.reduce((sum, l) => sum + l.qty, 0);
  return (
    <Link href={"/s/" + sub + "/cart"}>
      Cart
      {ready && n > 0 ? <span className="cart-count">{n}</span> : null}
    </Link>
  );
}