import type { KeyValueStore, LineDraft, Menu, Order } from "../../contracts/index.ts";
import { addLine } from "../../order/index.ts";
import type { Device } from "../device.ts";
import type { Club, ClubData, ClubOrder, Member, Status } from "./types.ts";

// The one on-device implementation of `Club`. A server would replace this file and nothing else (CONTRACTS 0.16 a).
const KEY = `chumi:club:${__BUILD__}`;
const CHANNEL = "chumi-club";
const CODE_CHARS = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
const KEEP_ORDERS = 40;
const EMPTY: ClubData = { v: 1, me: null, members: {}, orders: {}, usual: null, ref: null };

/** Stamps in hand: every stamp earned, less nine for each free drink already given. */
export const stampsOf = (m: Member): number => m.stamps.reduce((a, s) => a + s.n, 0) - 9 * m.claimed;
const newCode = (): string => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => CODE_CHARS[b % CODE_CHARS.length]).join("");
const lineId = (ids: readonly string[]): string => { let n = 1; while (ids.includes(`line-${n}`)) n++; return `line-${n}`; };

function parse(raw: string | null): ClubData {
  if (raw === null) return EMPTY;
  try {
    const x: unknown = JSON.parse(raw);
    return typeof x === "object" && x !== null && (x as { v?: unknown }).v === 1 ? (x as ClubData) : EMPTY;
  } catch { return EMPTY; }
}

export function createClub(store: KeyValueStore | null, now: () => number = Date.now): Club {
  let raw: string | null = null, state = EMPTY;
  const listeners = new Set<() => void>();
  const read = (): void => {
    let next: string | null = null;
    try { next = store?.get(KEY) ?? null; } catch { return; }
    if (next === raw) return;
    raw = next; state = parse(next);
    for (const f of listeners) f();
  };
  const channel = typeof BroadcastChannel === "undefined" || store === null ? null : new BroadcastChannel(CHANNEL);
  const write = (next: ClubData): void => {
    state = next;
    const text = JSON.stringify(next);
    try { store?.set(KEY, text); raw = text; } catch { /* kept in memory; the page says it is only on this device */ }
    for (const f of listeners) f();
    channel?.postMessage("changed");
  };
  read();
  if (store !== null && typeof window !== "undefined") {
    channel?.addEventListener("message", read);
    window.addEventListener("storage", read);
    document.addEventListener("visibilitychange", read);
    window.addEventListener("pagehide", () => { channel?.close(); });
  }
  const member = (phone: string | null): Member | undefined => (phone === null ? undefined : state.members[phone]);
  const withMember = (m: Member): ClubData => ({ ...state, members: { ...state.members, [m.phone]: m } });
  const club: Club = {
    data: () => state,
    subscribe: (f) => { listeners.add(f); return () => { listeners.delete(f); }; },
    refresh: read,
    signIn(name, phone) {
      const n = name.trim(), p = phone.replace(/[\s-]/g, "");
      if (n.length < 1 || n.length > 40) return "badName";
      if (!/^0\d{8,9}$/.test(p)) return "badPhone";
      const old = state.members[p];
      const base: Member = old ? { ...old, name: n } : { phone: p, name: n, code: newCode(), stamps: [], claimed: 0, usedCode: null };
      // The invite code that brought this visitor, unless it is their own.
      const m = base.usedCode === null && state.ref !== null && state.ref !== base.code ? { ...base, usedCode: state.ref } : base;
      write({ ...withMember(m), me: p });
      return "ok";
    },
    signOut() { write({ ...state, me: null }); },
    noteOrder(order: Order) {
      const o: ClubOrder = { orderId: order.id, phone: state.me, drinks: order.lines.reduce((a, l) => a + l.qty, 0), status: null, readyAt: null, at: order.createdAt };
      const usual: LineDraft[] = order.lines.map((l) => ({ itemId: l.itemId, variantId: l.variantId, qty: l.qty, selections: l.selections.map((s) => ({ groupId: s.groupId, optionIds: s.options.map((x) => x.id) })) }));
      const kept = Object.values({ ...state.orders, [o.orderId]: o }).sort((a, b) => b.at - a.at).slice(0, KEEP_ORDERS);
      write({ ...state, orders: Object.fromEntries(kept.map((k) => [k.orderId, k])), usual });
    },
    setStatus(id, status: Status) {
      const o = state.orders[id];
      if (!o) return true;
      let m = member(o.phone);
      const had = m?.stamps.some((s) => s.orderId === id) ?? false;
      if (m && status === "pickedUp" && !had) m = { ...m, stamps: [...m.stamps, { orderId: id, n: o.drinks }] };
      else if (m && status !== "pickedUp" && had) {
        const next = { ...m, stamps: m.stamps.filter((s) => s.orderId !== id) };
        if (stampsOf(next) < 0) return false;
        m = next;
      }
      write({ ...(m ? withMember(m) : state), orders: { ...state.orders, [id]: { ...o, status } } });
      return true;
    },
    setReadyIn(id, minutes) {
      const o = state.orders[id];
      if (o) write({ ...state, orders: { ...state.orders, [id]: { ...o, readyAt: minutes === null ? null : now() + minutes * 60_000 } } });
    },
    claimFree(phone) {
      const m = state.members[phone];
      if (!m || stampsOf(m) < 9) return false;
      write(withMember({ ...m, claimed: m.claimed + 1 }));
      return true;
    },
    inviteLink() {
      const m = member(state.me);
      return m ? `${typeof location === "undefined" ? "" : location.origin}/?ref=${m.code}` : null;
    },
    reorderUsual(menu: Menu, device: Device) {
      let added = 0, skipped = 0;
      for (const draft of state.usual ?? []) {
        const r = device.changeCart((cart) => addLine(cart, menu, draft, lineId(cart.lines.map((l) => l.lineId))));
        if (r.ok) added++; else skipped++;
      }
      return { added, skipped };
    },
  };
  // The invite code in the address is read once, and kept.
  const ref = typeof location === "undefined" ? null : /[?&]ref=([2-9A-Z]{6})(?:&|$)/.exec(location.search)?.[1] ?? null;
  if (ref !== null && state.ref !== ref) write({ ...state, ref });
  return club;
}
