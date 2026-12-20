// Locks sign-in for one email after too many wrong passwords, whatever address the tries come from.
// The per-address limit alone does not stop someone who changes address on every try.
// Kept in memory: a restart clears it, and with several API servers each one counts on its own.
// Unknown emails are counted too, so the answer never shows which emails have an account.

export type Lockout = {
  // Seconds this email is still locked, or 0 when it may try.
  wait(email: string): number;
  // One wrong try.
  fail(email: string): void;
  // A right password: the count starts again.
  clear(email: string): void;
};

type Entry = { fails: number; first: number; until: number };

export function createLockout(opts: { max?: number; windowMs?: number; lockMs?: number; maxKeys?: number; now?: () => number } = {}): Lockout {
  const max = opts.max ?? 8;
  const windowMs = opts.windowMs ?? 15 * 60 * 1000;
  const lockMs = opts.lockMs ?? 10 * 60 * 1000;
  const maxKeys = opts.maxKeys ?? 10_000;
  const now = opts.now ?? Date.now;
  const map = new Map<string, Entry>();

  // Over: the lock time has passed, or the first wrong try is older than the window.
  const over = (e: Entry, t: number) => (e.until > 0 ? e.until <= t : t - e.first > windowMs);

  // Keeps the memory bounded even when someone sends endless different emails.
  function makeRoom(t: number): void {
    for (const [k, e] of map) if (over(e, t)) map.delete(k);
    while (map.size >= maxKeys) {
      const oldest = map.keys().next().value;
      if (oldest === undefined) break;
      map.delete(oldest);
    }
  }

  return {
    wait(email) {
      const e = map.get(email);
      if (!e) return 0;
      const t = now();
      if (over(e, t)) {
        map.delete(email);
        return 0;
      }
      return e.until > t ? Math.ceil((e.until - t) / 1000) : 0;
    },
    fail(email) {
      const t = now();
      let e = map.get(email);
      if (e && over(e, t)) {
        map.delete(email);
        e = undefined;
      }
      if (!e) {
        if (map.size >= maxKeys) makeRoom(t);
        e = { fails: 0, first: t, until: 0 };
        map.set(email, e);
      }
      e.fails += 1;
      if (e.fails >= max) e.until = t + lockMs;
    },
    clear(email) {
      map.delete(email);
    },
  };
}
