import type { Cart, EpochMs, KeyValueStore, Order, Result, StoreRead, StoreWriteError } from "../contracts/index.ts";
import { readVersioned, writeVersioned } from "../core/index.ts";
import { readCart, readOrder } from "./parse.ts";

const VERSION = 1;
const PREFIX = "chumi:";
const MAX_AGE_MS = 7 * 86_400_000;
const MAX_ORDERS = 20;

/** The sort is stable, so orders of the same instant stay in their order. */
const newestFirst = (orders: readonly Order[]): Order[] => [...orders].sort((a, b) => b.createdAt - a.createdAt);

export function loadCart(s: KeyValueStore | null): StoreRead<Cart> {
  return readVersioned(s, `chumi:cart:${__BUILD__}`, VERSION, (x) => {
    const cart = readCart(x);
    return cart ? { ok: true, value: { value: cart, dropped: 0 } } : { ok: false, error: "corrupt" };
  });
}

export function saveCart(s: KeyValueStore | null, c: Cart): Result<void, StoreWriteError> {
  return writeVersioned(s, `chumi:cart:${__BUILD__}`, VERSION, { lines: c.lines });
}

/** A bad order, and a second one with the same ID, is dropped alone. */
export function loadOrders(s: KeyValueStore | null): StoreRead<Order[]> {
  return readVersioned(s, `chumi:orders:${__BUILD__}`, VERSION, (x) => {
    if (!Array.isArray(x)) return { ok: false, error: "corrupt" };
    const byId = new Map<string, Order>();
    for (const entry of x as unknown[]) {
      const o = readOrder(entry, __BUILD__);
      if (o && !byId.has(o.id)) byId.set(o.id, o);
    }
    return { ok: true, value: { value: newestFirst([...byId.values()]), dropped: x.length - byId.size } };
  });
}

/**
 * The stored list is read again here, so that the change applies to its newest value.
 * Only the other orders are purged; the one being written is one of the MAX_ORDERS (CONTRACTS 4.7).
 */
export function saveOrder(s: KeyValueStore | null, o: Order, now: EpochMs): Result<void, StoreWriteError> {
  const read = loadOrders(s);
  if (read.kind === "unavailable" || read.kind === "newer") return { ok: false, error: read.kind };
  const others = read.kind === "ok" ? read.value.filter((x) => x.id !== o.id && now - x.createdAt <= MAX_AGE_MS) : [];
  return writeVersioned(s, `chumi:orders:${__BUILD__}`, VERSION, newestFirst([o, ...others.slice(0, MAX_ORDERS - 1)]));
}

/** Removes as much as it can, also after a failure. */
export function clearDeviceData(s: KeyValueStore | null): Result<void, "unavailable"> {
  if (s === null) return { ok: false, error: "unavailable" };
  let keys: string[];
  try { keys = [...s.keys()]; } catch { return { ok: false, error: "unavailable" }; }
  let failed = false;
  for (const k of keys) {
    if (!k.startsWith(PREFIX)) continue;
    try { s.remove(k); } catch { failed = true; }
  }
  return failed ? { ok: false, error: "unavailable" } : { ok: true, value: undefined };
}
