import { useEffect, useState } from "react";

export type CartLine = { id: string; qty: number };

const EVT = "sp-cart-change";
const MAX_QTY = 99;
// Record ids look like r1k3x9a2b or r1k3x9a2b-2 (see lib/rowid.ts). Carts saved by the old version used numbers and are ignored.
const ID_OK = /^r[a-z0-9]{1,20}(-\d{1,4})?$/;

function key(sub: string): string {
  return "sp-client-cart-" + sub;
}

export function readCart(sub: string): CartLine[] {
  try {
    const raw = localStorage.getItem(key(sub));
    if (!raw) return [];
    const list = JSON.parse(raw) as CartLine[];
    if (!Array.isArray(list)) return [];
    return list.filter((l) => l && typeof l.id === "string" && ID_OK.test(l.id) && Number.isInteger(l.qty) && l.qty > 0);
  } catch {
    return [];
  }
}

function write(sub: string, lines: CartLine[]): void {
  try {
    localStorage.setItem(key(sub), JSON.stringify(lines));
  } catch {
    /* storage unavailable: cart works for this page only */
  }
  window.dispatchEvent(new Event(EVT));
}

export function addLine(sub: string, id: string, qty: number): void {
  if (!ID_OK.test(id)) return;
  const lines = readCart(sub);
  const found = lines.find((l) => l.id === id);
  if (found) found.qty = Math.min(MAX_QTY, found.qty + qty);
  else lines.push({ id, qty: Math.min(MAX_QTY, qty) });
  write(sub, lines);
}

// qty 0 or less removes the line. The order of the lines stays as it is.
export function setQty(sub: string, id: string, qty: number): void {
  const lines = readCart(sub);
  const next = qty > 0 ? lines.map((l) => (l.id === id ? { ...l, qty: Math.min(MAX_QTY, qty) } : l)) : lines.filter((l) => l.id !== id);
  write(sub, next);
}

export function clearCart(sub: string): void {
  write(sub, []);
}

export function rs(n: number): string {
  return "Rs " + n.toLocaleString("en-US");
}

export function useCart(sub: string): { lines: CartLine[]; ready: boolean } {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const sync = () => setLines(readCart(sub));
    sync();
    setReady(true);
    window.addEventListener(EVT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [sub]);

  return { lines, ready };
}