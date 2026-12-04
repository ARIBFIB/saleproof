import { useEffect, useState } from "react";

export type CartLine = { i: number; qty: number };

const EVT = "sp-cart-change";
const MAX_QTY = 99;

function key(sub: string): string {
  return "sp-client-cart-" + sub;
}

export function readCart(sub: string): CartLine[] {
  try {
    const raw = localStorage.getItem(key(sub));
    if (!raw) return [];
    const list = JSON.parse(raw) as CartLine[];
    if (!Array.isArray(list)) return [];
    return list.filter((l) => l && Number.isInteger(l.i) && l.i >= 0 && Number.isInteger(l.qty) && l.qty > 0);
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

export function addLine(sub: string, i: number, qty: number): void {
  const lines = readCart(sub);
  const found = lines.find((l) => l.i === i);
  if (found) found.qty = Math.min(MAX_QTY, found.qty + qty);
  else lines.push({ i, qty: Math.min(MAX_QTY, qty) });
  write(sub, lines);
}

export function setQty(sub: string, i: number, qty: number): void {
  const lines = readCart(sub).filter((l) => l.i !== i);
  if (qty > 0) lines.push({ i, qty: Math.min(MAX_QTY, qty) });
  write(sub, lines.sort((a, b) => a.i - b.i));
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