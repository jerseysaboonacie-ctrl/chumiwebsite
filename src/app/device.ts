import type { Cart, EpochMs, KeyValueStore, Lang, LoyaltyError, LoyaltyState, Order, OrderEvent, Result, StoreKey } from "../contracts/index.ts";
import { readVersioned, writeVersioned } from "../core/index.ts";
import { loadLoyalty, refund, saveLoyalty } from "../loyalty/index.ts";
import { clearDeviceData, loadCart, loadOrders, saveCart, saveOrder, transition } from "../order/index.ts";

const LANG_KEY: StoreKey = `chumi:lang:${__BUILD__}`;
const LEDGER_KEY: StoreKey = `chumi:loyalty:${__BUILD__}`;
const EMPTY_CART: Cart = { lines: [] };
const NO_STAMPS: LoyaltyState = { entries: [] };

export type StorageNote = "unavailable" | "writeFailed" | "newer" | "cartCorrupt" | "ordersCorrupt" | "loyaltyCorrupt";
export interface DeviceData {
  readonly cart: Cart;
  /** Newest first. */
  readonly orders: readonly Order[];
  /** null: the card is off, because it is not configured or cannot be kept on this device. */
  readonly loyalty: LoyaltyState | null;
  readonly notes: readonly StorageNote[];
  /** Stored orders that could not be read. */
  readonly dropped: number;
}

/** The stored ledger, byte for byte: as it was read before a redemption, and as that redemption left it. */
export interface Redeemed { readonly before: string; readonly left: string }

/** null when the browser has no storage for this site. */
export function browserStore(): KeyValueStore | null {
  try {
    const s = window.localStorage;
    return { get: (k) => s.getItem(k), set: (k, v) => { s.setItem(k, v); }, remove: (k) => { s.removeItem(k); }, keys: () => Object.keys(s) };
  } catch {
    return null;
  }
}

export function loadLang(s: KeyValueStore | null): Lang {
  const r = readVersioned<Lang>(s, LANG_KEY, 1, (x) => (x === "th" || x === "en" ? { ok: true, value: { value: x, dropped: 0 } } : { ok: false, error: "corrupt" }));
  return r.kind === "ok" ? r.value : "th";
}
/** A language that could not be saved still works until the page is loaded again. */
export function saveLang(s: KeyValueStore | null, lang: Lang): void { writeVersioned(s, LANG_KEY, 1, lang); }

/**
 * What this browser keeps (CONTRACTS 4.7). Every change starts from the newest stored value.
 * What could not be saved is kept in memory, and the customer is told.
 */
export class Device {
  readonly #store: KeyValueStore | null;
  readonly #loyaltyConfigured: boolean;
  readonly #listeners = new Set<() => void>();
  #memoryCart: Cart | null = null;
  readonly #memoryOrders = new Map<string, Order>();
  #writeFailed = false;
  #data: DeviceData;

  constructor(store: KeyValueStore | null, loyaltyConfigured: boolean) {
    this.#store = store;
    this.#loyaltyConfigured = loyaltyConfigured;
    this.#data = this.#read();
  }

  readonly subscribe = (f: () => void): (() => void) => { this.#listeners.add(f); return () => { this.#listeners.delete(f); }; };
  readonly data = (): DeviceData => this.#data;
  /** Also called when another tab has changed something. */
  readonly refresh = (): void => {
    this.#data = this.#read();
    for (const f of this.#listeners) f();
  };

  #read(): DeviceData {
    const cart = loadCart(this.#store), orders = loadOrders(this.#store);
    const loyalty = this.#loyaltyConfigured ? loadLoyalty(this.#store) : null;
    const kinds = [cart.kind, orders.kind, loyalty?.kind];
    const notes: StorageNote[] = [];
    if (kinds.includes("unavailable")) notes.push("unavailable");
    else if (this.#writeFailed) notes.push("writeFailed");
    if (kinds.includes("newer")) notes.push("newer");
    if (cart.kind === "corrupt") notes.push("cartCorrupt");
    if (orders.kind === "corrupt") notes.push("ordersCorrupt");
    if (loyalty?.kind === "corrupt") notes.push("loyaltyCorrupt");
    const stored = orders.kind === "ok" ? orders.value : [];
    const all = [...this.#memoryOrders.values(), ...stored.filter((o) => !this.#memoryOrders.has(o.id))];
    return {
      cart: this.#memoryCart ?? (cart.kind === "ok" ? cart.value : EMPTY_CART),
      orders: all.sort((a, b) => b.createdAt - a.createdAt),
      loyalty: this.#writeFailed ? null : loyalty?.kind === "ok" ? loyalty.value : loyalty?.kind === "absent" || loyalty?.kind === "corrupt" ? NO_STAMPS : null,
      notes,
      dropped: orders.kind === "ok" ? orders.dropped : 0,
    };
  }

  changeCart<E>(change: (c: Cart) => Result<Cart, E>): Result<Cart, E> {
    this.refresh();
    const next = change(this.#data.cart);
    if (!next.ok) return next;
    const saved = saveCart(this.#store, next.value);
    this.#memoryCart = saved.ok ? null : next.value;
    if (!saved.ok && saved.error !== "newer") this.#writeFailed = true;
    if (saved.ok && this.#memoryOrders.size === 0) this.#writeFailed = false;
    this.refresh();
    return next;
  }

  findOrder(id: string): Order | null { return this.#data.orders.find((o) => o.id === id) ?? null; }

  /** Saves the order, or keeps it in memory when that fails. */
  putOrder(o: Order, now: EpochMs): void {
    const saved = saveOrder(this.#store, o, now);
    if (!saved.ok && saved.error !== "newer") this.#writeFailed = true;
    // A save keeps the order it writes (CONTRACTS 4.7). One that cannot be read back stays in sight until the page is closed.
    if (saved.ok && this.#isStored(o.id)) this.#memoryOrders.delete(o.id);
    else this.#memoryOrders.set(o.id, o);
    this.refresh();
  }
  #isStored(id: string): boolean {
    const read = loadOrders(this.#store);
    return read.kind === "ok" && read.value.some((x) => x.id === id);
  }
  /** True only when the order can be read back after the save; if not, the caller refunds. An order with a reward never exists in memory only (CONTRACTS 0.9 c). */
  saveOrderOrNothing(o: Order, now: EpochMs): boolean {
    const stored = saveOrder(this.#store, o, now).ok && this.#isStored(o.id);
    this.refresh();
    return stored;
  }

  /** The order before and after the event, or null when the event is not allowed. */
  orderEvent(id: string, e: OrderEvent, now: EpochMs): { before: Order; after: Order } | null {
    this.refresh();
    const before = this.findOrder(id);
    if (!before) return null;
    const after = transition(before, e, now);
    if (!after.ok) return null;
    if (after.value.state !== before.state) this.putOrder(after.value, now);
    return { before, after: after.value };
  }

  changeLoyalty(change: (s: LoyaltyState) => Result<LoyaltyState, LoyaltyError>): Result<void, LoyaltyError | "not_saved"> {
    this.refresh();
    if (this.#data.loyalty === null) return { ok: false, error: "not_saved" };
    const next = change(this.#data.loyalty);
    if (!next.ok) return next;
    const saved = saveLoyalty(this.#store, next.value);
    if (!saved.ok && saved.error !== "newer") this.#writeFailed = true;
    this.refresh();
    return saved.ok ? saved : { ok: false, error: "not_saved" };
  }
  /** Redeems and saves; null when that failed. The result is what putBack needs. */
  redeemStamps(change: (s: LoyaltyState) => Result<LoyaltyState, LoyaltyError>): Redeemed | null {
    this.refresh();
    const s = this.#store;
    if (s === null || this.#data.loyalty === null) return null;
    // What was really read and written, not what is there a moment later: another tab may write in between.
    const seen: { before: string | null; left: string | null } = { before: null, left: null };
    const read = loadLoyalty({ ...s, get: (k) => { seen.before = s.get(k); return seen.before; } });
    const next = read.kind === "ok" ? change(read.value) : null;
    if (!next?.ok) return null;
    const saved = saveLoyalty({ ...s, set: (k, v) => { seen.left = v; s.set(k, v); } }, next.value);
    if (!saved.ok && saved.error !== "newer") this.#writeFailed = true;
    this.refresh();
    const { before, left } = seen;
    return saved.ok && before !== null && left !== null ? { before, left } : null;
  }
  /** Undoes a redemption whose order was not stored (CONTRACTS 0.13 i). False when the stamps could not be put back. */
  putBack(orderId: string, { before, left }: Redeemed, now: EpochMs): boolean {
    this.refundStamps(orderId, now);
    const s = this.#store, ledger = loadLoyalty(s);
    let back = ledger.kind === "ok" && ledger.value.entries.some((e) => e.kind === "refund" && e.orderId === orderId);
    if (!back && s !== null) {
      try {
        // Anything else there comes from another tab and is left alone.
        if (s.get(LEDGER_KEY) === left) s.set(LEDGER_KEY, before);
        back = s.get(LEDGER_KEY) === before;
      } catch { /* not put back: the customer is told */ }
      this.refresh();
    }
    return back;
  }
  refundStamps(orderId: string, now: EpochMs): boolean { return this.changeLoyalty((s) => refund(s, orderId, now)).ok; }

  clear(): boolean {
    const r = clearDeviceData(this.#store);
    this.#memoryCart = null;
    this.#memoryOrders.clear();
    this.#writeFailed = false;
    this.refresh();
    return r.ok;
  }
}
