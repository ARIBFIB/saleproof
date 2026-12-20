"use client";

import Link from "next/link";
import { useState } from "react";
import { clearCart, rs, useCart } from "@/lib/cart";
import { sendOrder } from "@/lib/orderPayload";
import type { Lite } from "@/lib/lite";

type Props = { sub: string; slug: string; fields: string[]; button: string; about: string; cart?: boolean; lite?: Lite[]; totalLabel?: string };

export default function FormPage({ sub, slug, fields, button, about, cart, lite, totalLabel }: Props) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [ref, setRef] = useState("");
  // Bot trap: people never see this field. A bot fills it, and the shop then ignores the request.
  const [trap, setTrap] = useState("");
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

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    if (sending) return;
    // Only the record ids and quantities are sent. The server reads titles and prices from the published data.
    const cartItems = cart ? lines.filter((l) => byId.has(l.id)).map((l) => ({ id: l.id, qty: l.qty })) : [];
    if (cart && cartItems.length === 0) {
      setError("Your cart is empty.");
      return;
    }
    const missing = fields.find((f) => !(values[f] ?? "").trim());
    if (missing) {
      setError("Please fill in: " + missing);
      return;
    }
    setError("");
    setSending(true);
    const r = await sendOrder(sub, { values, about, items: cartItems, website: trap });
    setSending(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    if (cart) clearCart(sub);
    setRef(r.ref);
    setDone(true);
  }

  if (done) {
    return <div className="notice">Thank you! Your request was sent to the shop.{ref ? " Your reference number is " + ref + "." : ""}</div>;
  }

  if (cart && ready && items.length === 0) {
    return (
      <div className="empty">
        Your cart is empty.{" "}
        <Link href={"/s/" + sub} className="back">
          Go back to the shop
        </Link>
      </div>
    );
  }

  return (
    <form className="form" onSubmit={submit} noValidate>
      {about ? (
        <div className="muted">
          About: <strong>{about}</strong>
        </div>
      ) : null}
      {cart && items.length > 0 ? (
        <div className="order-box">
          <strong>Your order</strong>
          {items.map((it, k) => (
            <div key={k} className="order-line">
              <span>
                {it.title} x {it.qty}
              </span>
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
      <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
        <label htmlFor="f-hp">Leave this empty</label>
        <input id="f-hp" name="hp-field" tabIndex={-1} autoComplete="off" value={trap} onChange={(ev) => setTrap(ev.target.value)} />
      </div>
      {error ? <div style={{ color: "#d32f2f", fontSize: 14 }}>{error}</div> : null}
      <button type="submit" className="btn btn-primary" disabled={sending}>
        {sending ? "Sending..." : button}
      </button>
    </form>
  );
}
