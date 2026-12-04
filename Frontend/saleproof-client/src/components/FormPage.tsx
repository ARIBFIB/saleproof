"use client";

import Link from "next/link";
import { useState } from "react";
import { clearCart, rs, useCart } from "@/lib/cart";
import type { Lite } from "@/lib/lite";

type Props = { sub: string; slug: string; fields: string[]; button: string; about: string; cart?: boolean; lite?: Lite[]; totalLabel?: string };

const KEY = "sp-client-submissions";

export default function FormPage({ sub, slug, fields, button, about, cart, lite, totalLabel }: Props) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const { lines, ready } = useCart(sub);

  const byId = new Map((lite ?? []).map((x) => [x.id, x]));
  const items =
    cart && lite
      ? lines.flatMap((l) => {
          const it = byId.get(l.id);
          return it ? [{ title: it.t, qty: l.qty, price: it.p }] : [];
        })
      : [];
  const total = items.reduce((sum, it) => sum + (it.price ?? 0) * it.qty, 0);

  function submit(ev: React.FormEvent) {
    ev.preventDefault();
    if (cart && items.length === 0) {
      setError("Your cart is empty.");
      return;
    }
    const missing = fields.find((f) => !(values[f] ?? "").trim());
    if (missing) {
      setError("Please fill in: " + missing);
      return;
    }
    try {
      const raw = localStorage.getItem(KEY);
      const list = raw ? (JSON.parse(raw) as unknown[]) : [];
      list.push({ sub, form: slug, about, values, items: cart ? items : undefined, total: cart ? total : undefined, at: new Date().toISOString() });
      localStorage.setItem(KEY, JSON.stringify(list));
    } catch {
      /* storage unavailable: demo only */
    }
    if (cart) clearCart(sub);
    setError("");
    setDone(true);
  }

  if (done) {
    return (
      <div className="notice">
        Thank you! Your request was recorded on this device (demo). Once the backend is connected it will go straight to the shop owner.
      </div>
    );
  }

  if (cart && ready && items.length === 0) {
    return (
      <div className="empty">
        Your cart is empty. <Link href={"/s/" + sub} className="back">Go back to the shop</Link>
      </div>
    );
  }

  return (
    <form className="form" onSubmit={submit} noValidate>
      {about ? <div className="muted">About: <strong>{about}</strong></div> : null}
      {cart && items.length > 0 ? (
        <div className="order-box">
          <strong>Your order</strong>
          {items.map((it, k) => (
            <div key={k} className="order-line">
              <span>{it.title} x {it.qty}</span>
              <span>{it.price === null ? "-" : rs(it.price * it.qty)}</span>
            </div>
          ))}
          <div className="order-line order-total">
            <span>{totalLabel ?? "Total"}</span>
            <span>{rs(total)}</span>
          </div>
        </div>
      ) : null}
      {fields.map((f) => (
        <div key={f} className="field">
          <label htmlFor={"f-" + f}>{f}</label>
          <input id={"f-" + f} value={values[f] ?? ""} onChange={(ev) => setValues((v) => ({ ...v, [f]: ev.target.value }))} />
        </div>
      ))}
      {error ? <div style={{ color: "#d32f2f", fontSize: 14 }}>{error}</div> : null}
      <button type="submit" className="btn btn-primary">{button}</button>
    </form>
  );
}