import { describe, expect, test } from "vitest";
import type { Cart, Order, StoreRead } from "../../src/contracts/index.ts";
import { clearDeviceData, loadCart, loadOrders, saveCart, saveOrder } from "../../src/order/index.ts";
import { st } from "./support/fixtures.ts";
import { CART_AB, DELIVERY_ORDER, ORDER } from "./support/orders.ts";
import { fakeStore, type FakeStore, findObject, throwing } from "./support/store.ts";

// vitest runs with __BUILD__ = "test" (vitest.config.ts), so these are this build's keys.
const ORDERS = "chumi:orders:test", CART = "chumi:cart:test";
const DAY = 86_400_000;
const T0 = 1_795_867_200_000;                                           // 2026-11-28T12:00:00Z
const idOf = (n: number) => `CM-261128-0000${"0123456789ABCDEFGHJKMNPQRSTVWXYZ"[Math.floor(n / 32)]!}${"0123456789ABCDEFGHJKMNPQRSTVWXYZ"[n % 32]!}`;
const orderAt = (n: number, createdAt: number, base: Order = ORDER): Order => ({ ...base, id: idOf(n), createdAt, stateAt: createdAt });
const save = (s: FakeStore, o: Order, now: number) => { expect(saveOrder(s, o, now).ok).toBe(true); };
const value = <T,>(r: StoreRead<T>): T => {
  expect(r.kind).toBe("ok");
  if (r.kind !== "ok") throw new Error("not ok");
  return r.value;
};
const ids = (s: FakeStore) => value(loadOrders(s)).map((o) => o.id);
/** Edits the stored order `id` in place, whatever shape the list has. */
const tamper = (s: FakeStore, id: string, edit: (o: Record<string, unknown>) => void) => {
  const doc: unknown = JSON.parse(s.data.get(ORDERS)!);
  const o = findObject(doc, (x) => x["id"] === id && "totals" in x);
  if (!o) throw new Error("stored order not found");
  edit(o);
  s.data.set(ORDERS, JSON.stringify(doc));
};

describe("SG-05 stored orders and cart are untrusted", () => {
  test("[SG-05] round trip, newest first, under this build's keys only", () => {
    const s = fakeStore();
    const old = orderAt(1, T0), mid = { ...orderAt(2, T0 + 1000, DELIVERY_ORDER) }, young = orderAt(3, T0 + 2000);
    for (const o of [mid, young, old]) save(s, o, T0 + 3000);
    expect(loadOrders(s)).toEqual({ kind: "ok", value: [young, mid, old], dropped: 0 });
    expect(saveCart(s, CART_AB).ok).toBe(true);
    expect(loadCart(s)).toEqual({ kind: "ok", value: CART_AB, dropped: 0 });
    expect([...s.data.keys()].sort()).toEqual([CART, ORDERS]);
  });
  test("[SG-05] absent", () => {
    expect(loadOrders(fakeStore())).toEqual({ kind: "absent" });
    expect(loadCart(fakeStore())).toEqual({ kind: "absent" });
  });
  const bad: [string, (o: Record<string, unknown>) => void][] = [
    ["total changed", (o) => { (o["totals"] as Record<string, number>)["totalSatang"] = 1; }], ["discount changed", (o) => { (o["totals"] as Record<string, number>)["discountSatang"] = 1; }],
    ["fee changed", (o) => { (o["totals"] as Record<string, number>)["feeSatang"] = 1; }], ["subtotal changed", (o) => { (o["totals"] as Record<string, number>)["subtotalSatang"] = 1; }],
    ["all totals changed together, lines not", (o) => { o["totals"] = { subtotalSatang: 100, discountSatang: 0, feeSatang: 0, totalSatang: 100 }; }],
    ["fee on a pickup order", (o) => { const t = o["totals"] as Record<string, number>; t["feeSatang"] = 100; t["totalSatang"] = t["totalSatang"]! + 100; }],
    ["line total changed", (o) => { (o["lines"] as Record<string, number>[])[0]!["lineTotalSatang"] = 1; }], ["quantity changed", (o) => { (o["lines"] as Record<string, number>[])[0]!["qty"] = 1; }],
    ["quantity 0", (o) => { const l = (o["lines"] as Record<string, unknown>[])[1]!; l["qty"] = 0; l["lineTotalSatang"] = 0; o["totals"] = { subtotalSatang: 17750, discountSatang: 0, feeSatang: 0, totalSatang: 17750 }; }],
    ["negative unit", (o) => { (o["lines"] as Record<string, number>[])[0]!["unitSatang"] = -1; }], ["text unit", (o) => { (o["lines"] as Record<string, unknown>[])[0]!["unitSatang"] = "8875"; }],
    ["no lines", (o) => { o["lines"] = []; }], ["unknown state", (o) => { o["state"] = "paid"; }], ["unknown payment", (o) => { o["payment"] = "card"; }], ["none with a total", (o) => { o["payment"] = "none"; }],
    ["unknown fulfilment", (o) => { o["fulfilment"] = "drone"; }], ["no id", (o) => { delete o["totals"]; o["totals"] = ORDER.totals; o["id"] = "x"; }], ["bad date", (o) => { o["createdAt"] = "yesterday"; }], ["null date", (o) => { o["createdAt"] = null; }],
    ["no customer", (o) => { delete o["customer"]; }], ["name number", (o) => { (o["customer"] as Record<string, unknown>)["name"] = 1; }], ["pickup with a phone", (o) => { (o["customer"] as Record<string, unknown>)["phone"] = "0812345678"; }],
    ["reward flag not boolean", (o) => { o["rewardUsed"] = "yes"; }], ["unknown language", (o) => { o["lang"] = "fr"; }], ["extra key", (o) => { o["paid"] = true; }],
    ["item name number", (o) => { (o["lines"] as Record<string, unknown>[])[0]!["itemName"] = 1; }], ["unknown build", (o) => { o["build"] = "zzfix"; }],
  ];
  for (const [n, edit] of bad) test(`[SG-05] one bad order is dropped alone and counted: ${n}`, () => {
    const s = fakeStore();
    for (const i of [1, 2, 3]) save(s, orderAt(i, T0 + i), T0 + 10);
    tamper(s, idOf(2), edit);
    const before = s.snapshot();
    expect(loadOrders(s)).toEqual({ kind: "ok", value: [orderAt(3, T0 + 3), orderAt(1, T0 + 1)], dropped: 1 });
    expect(s.snapshot()).toEqual(before);
  });
  // LINE_A: 88.75 a piece with options of 3.00 + 10.00 + 15.50. Its sums stay right here; only the options change.
  const firstDelta = (n: number) => (o: Record<string, unknown>) => { (o["lines"] as { selections: { options: { deltaSatang: number }[] }[] }[])[0]!.selections[0]!.options[0]!.deltaSatang = n; };
  test.each<[string, number, boolean]>([["equal to the unit price", 8875 - 2550, true], ["1 satang above the unit price", 8875 - 2550 + 1, false], ["far above the unit price", 999_999, false]])("[SG-05] options that add up to %s", (_n, delta, kept) => {
    const s = fakeStore();
    for (const i of [1, 2, 3]) save(s, orderAt(i, T0 + i), T0 + 10);
    tamper(s, idOf(2), firstDelta(delta));
    const r = loadOrders(s);
    expect(r).toMatchObject({ kind: "ok", dropped: kept ? 0 : 1 });
    expect(ids(s)).toEqual(kept ? [idOf(3), idOf(2), idOf(1)] : [idOf(3), idOf(1)]);
  });
  test("[SG-05] a list entry that is not an object at all is dropped alone", () => {
    const s = fakeStore();
    for (const i of [1, 2]) save(s, orderAt(i, T0 + i), T0 + 10);
    const raw = s.data.get(ORDERS)!;
    const doc: unknown = JSON.parse(raw);
    const target = JSON.stringify(findObject(doc, (x) => x["id"] === idOf(2)));
    expect(JSON.stringify(doc)).toContain(target);
    s.data.set(ORDERS, JSON.stringify(doc).replace(target, "null"));
    expect(loadOrders(s)).toEqual({ kind: "ok", value: [orderAt(1, T0 + 1)], dropped: 1 });
  });
  test("[SG-05] the dropped order disappears at the next write, the others stay", () => {
    const s = fakeStore();
    for (const i of [1, 2, 3]) save(s, orderAt(i, T0 + i), T0 + 10);
    tamper(s, idOf(2), (o) => { o["state"] = "paid"; });
    save(s, orderAt(4, T0 + 4), T0 + 10);
    expect(loadOrders(s)).toEqual({ kind: "ok", value: [orderAt(4, T0 + 4), orderAt(3, T0 + 3), orderAt(1, T0 + 1)], dropped: 0 });
  });
  for (const b of ["preview", "final"] as const) {
    test(`[SG-05] an order of the ${b} build under this build's key is not returned`, () => {
      const s = fakeStore();
      for (const i of [1, 2]) save(s, orderAt(i, T0 + i), T0 + 10);
      tamper(s, idOf(2), (o) => { o["build"] = b; });
      expect(ids(s)).toEqual([idOf(1)]);
    });
    test(`[SG-05] keys of the ${b} build are not read`, () => {
      const s = fakeStore();
      save(s, orderAt(1, T0), T0);
      expect(saveCart(s, CART_AB).ok).toBe(true);
      const moved = fakeStore({ [`chumi:orders:${b}`]: s.data.get(ORDERS)!, [`chumi:cart:${b}`]: s.data.get(CART)! });
      expect([loadOrders(moved), loadCart(moved)]).toEqual([{ kind: "absent" }, { kind: "absent" }]);
    });
  }
  test.each<[string]>([["x"], ["null"], ["[]"], ['{"v":1}'], ['{"v":1,"data":7}'], ['{"v":1,"data":"x"}'], ['{"v":1,"data":null}'], ['{"v":0,"data":[]}']])("[SG-05] bad envelope %s is corrupt", (raw) => {
    const s = fakeStore({ [ORDERS]: raw, [CART]: raw });
    expect([loadOrders(s), loadCart(s)]).toEqual([{ kind: "corrupt" }, { kind: "corrupt" }]);
    expect(s.snapshot()).toEqual({ [ORDERS]: raw, [CART]: raw });
  });
  test.each<[string, (l: Record<string, unknown>) => void]>([
    ["qty 0", (l) => { l["qty"] = 0; }], ["qty 100", (l) => { l["qty"] = 100; }], ["qty text", (l) => { l["qty"] = "1"; }], ["seen negative", (l) => { l["seenUnitSatang"] = -1; }], ["seen fraction", (l) => { l["seenUnitSatang"] = 0.5; }],
    ["item number", (l) => { l["itemId"] = 1; }], ["variant null", (l) => { l["variantId"] = null; }], ["selections missing", (l) => { delete l["selections"]; }], ["selection null", (l) => { l["selections"] = [null]; }],
  ])("[SG-05] bad cart is corrupt: %s", (_n, edit) => {
    const s = fakeStore();
    expect(saveCart(s, CART_AB).ok).toBe(true);
    const doc: unknown = JSON.parse(s.data.get(CART)!);
    edit(findObject(doc, (x) => x["lineId"] === "l1")!);
    s.data.set(CART, JSON.stringify(doc));
    expect(loadCart(s)).toEqual({ kind: "corrupt" });
  });
  test("[SG-05] a cart of 31 lines is corrupt, of 30 is not", () => {
    const n = (k: number): Cart => ({ lines: Array.from({ length: k }, (_x, i) => ({ ...CART_AB.lines[1]!, lineId: `l${i}`, seenUnitSatang: st(i) })) });
    const s = fakeStore();
    saveCart(s, n(30));
    expect(value(loadCart(s)).lines.length).toBe(30);
    const doc: unknown = JSON.parse(s.data.get(CART)!);
    (findObject(doc, (x) => Array.isArray(x["lines"]))!["lines"] as unknown[]).push({ ...CART_AB.lines[1]!, lineId: "l30" });
    s.data.set(CART, JSON.stringify(doc));
    expect(loadCart(s)).toEqual({ kind: "corrupt" });
  });
  test("[SG-05] a corrupt value is replaced by the next write", () => {
    const s = fakeStore({ [ORDERS]: "x", [CART]: "x" });
    save(s, orderAt(1, T0), T0);
    saveCart(s, CART_AB);
    expect([ids(s), value(loadCart(s))]).toEqual([[idOf(1)], CART_AB]);
  });
  test("[SG-05] a newer version is neither read nor overwritten", () => {
    const raw = { [ORDERS]: '{"v":2,"data":[]}', [CART]: '{"v":2,"data":{}}' };
    const s = fakeStore(raw);
    expect([loadOrders(s), loadCart(s)]).toEqual([{ kind: "newer" }, { kind: "newer" }]);
    expect([saveOrder(s, orderAt(1, T0), T0), saveCart(s, CART_AB)]).toEqual([{ ok: false, error: "newer" }, { ok: false, error: "newer" }]);
    expect(s.snapshot()).toEqual(raw);
  });
  test("[SG-05] null or throwing store, and quota", () => {
    const dead = throwing(fakeStore(), ["get", "set", "remove", "keys"]);
    for (const s of [null, dead]) {
      expect([loadOrders(s), loadCart(s)]).toEqual([{ kind: "unavailable" }, { kind: "unavailable" }]);
      expect([saveOrder(s, orderAt(1, T0), T0), saveCart(s, CART_AB)]).toEqual([{ ok: false, error: "unavailable" }, { ok: false, error: "unavailable" }]);
    }
    const inner = fakeStore();
    save(inner, orderAt(1, T0), T0);
    const before = inner.snapshot();
    expect(saveOrder(throwing(inner, ["set"], "QuotaExceededError"), orderAt(2, T0), T0)).toEqual({ ok: false, error: "quota" });
    expect(inner.snapshot()).toEqual(before);
  });
  test("[SG-05] saving an order again replaces it", () => {
    const s = fakeStore();
    save(s, orderAt(1, T0), T0);
    save(s, orderAt(2, T0 + 1), T0 + 1);
    const sent: Order = { ...orderAt(1, T0), state: "marked_sent", stateAt: T0 + 5 };
    save(s, sent, T0 + 5);
    expect(value(loadOrders(s))).toEqual([orderAt(2, T0 + 1), sent]);
  });
});

describe("SG-06 purge", () => {
  test.each<[string, number, boolean]>([["1 ms under 7 days", 7 * DAY - 1, true], ["exactly 7 days", 7 * DAY, true], ["1 ms over 7 days", 7 * DAY + 1, false], ["a year", 365 * DAY, false]])("[SG-06] %s old", (_n, age, kept) => {
    const s = fakeStore();
    save(s, orderAt(1, T0), T0);
    save(s, orderAt(2, T0 + age), T0 + age);
    expect(ids(s)).toEqual(kept ? [idOf(2), idOf(1)] : [idOf(2)]);
  });
  test("[SG-06] the age is measured from now, not from the newest order", () => {
    const s = fakeStore();
    save(s, orderAt(1, T0), T0);
    save(s, orderAt(2, T0 + DAY), T0 + 7 * DAY + 1);
    expect(ids(s)).toEqual([idOf(2)]);
  });
  test("[SG-06] 20 orders stay, the 21st pushes out the oldest", () => {
    const s = fakeStore();
    for (let i = 0; i < 20; i++) save(s, orderAt(i, T0 + i), T0 + 100);
    expect(ids(s).length).toBe(20);
    save(s, orderAt(20, T0 + 20), T0 + 100);
    expect(ids(s)).toEqual([20, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map(idOf));
  });
  test("[SG-06] updating one of 20 pushes nothing out", () => {
    const s = fakeStore();
    for (let i = 0; i < 20; i++) save(s, orderAt(i, T0 + i), T0 + 100);
    save(s, { ...orderAt(0, T0), state: "text_copied" }, T0 + 100);
    expect(ids(s).length).toBe(20);
    expect(value(loadOrders(s))[19]!.state).toBe("text_copied");
  });
  test("[SG-06] an order dated after now is kept", () => {
    const s = fakeStore();
    save(s, orderAt(1, T0 + 30 * DAY), T0 + 30 * DAY);
    save(s, orderAt(2, T0), T0);
    expect(ids(s)).toEqual([idOf(1), idOf(2)]);
  });
  test("[SG-06] loading never purges, even when orders are old", () => {
    const s = fakeStore();
    save(s, orderAt(1, 1_000_000), 1_000_000);
    const before = s.snapshot();
    expect(ids(s)).toEqual([idOf(1)]);
    expect(ids(s)).toEqual([idOf(1)]);
    expect(s.snapshot()).toEqual(before);
  });
  test("[SG-06] saving the cart never purges orders", () => {
    const s = fakeStore();
    save(s, orderAt(1, 1_000_000), 1_000_000);
    saveCart(s, CART_AB);
    expect(ids(s)).toEqual([idOf(1)]);
  });
});

describe("SG-06 the order being written is never purged by its own write (CONTRACTS 0.13 a, 4.7)", () => {
  /** A store that already holds these orders, whatever their age. Nothing is written by saveOrder. */
  const holding = (...os: Order[]): FakeStore => fakeStore({ [ORDERS]: JSON.stringify({ v: 1, data: os }) });
  const later = Array.from({ length: 20 }, (_x, i) => orderAt(i, T0 + DAY + i));
  for (const [how, others] of [["oldest first", later], ["newest first", later.toReversed()]] as const) test(`[SG-06] 20 orders dated later, stored ${how}: the new one is stored, 20 remain, the oldest of the others is gone`, () => {
    const s = holding(...others);
    save(s, orderAt(30, T0), T0);
    const got = ids(s);
    expect(got).toContain(idOf(30));
    expect(got).toEqual([...later.slice(1).map((o) => o.id).toReversed(), idOf(30)]);
  });
  test("[SG-06] 19 orders dated later: the new one is the 20th, and nothing goes", () => {
    const s = holding(...later.slice(1));
    save(s, orderAt(30, T0), T0);
    expect(ids(s)).toEqual([...later.slice(1).map((o) => o.id).toReversed(), idOf(30)]);
  });
  test("[SG-06] 25 orders dated later: the new one stays and the 19 newest of the others", () => {
    const more = Array.from({ length: 25 }, (_x, i) => orderAt(i, T0 + DAY + i)), s = holding(...more);
    save(s, orderAt(30, T0), T0);
    expect(ids(s)).toEqual([...more.slice(6).map((o) => o.id).toReversed(), idOf(30)]);
  });
  for (const [n, age] of [["1 ms over 7 days", 7 * DAY + 1], ["8 days", 8 * DAY], ["1 year", 365 * DAY]] as const) {
    test(`[SG-06] writing an order that is ${n} old keeps it, while other old ones are purged`, () => {
      const others = [orderAt(1, T0 - 9 * DAY), orderAt(2, T0 - 7 * DAY - 1), orderAt(3, T0 - 400 * DAY), orderAt(4, T0 - DAY)], s = holding(...others);
      const old = orderAt(30, T0 - age);
      save(s, old, T0);
      expect(value(loadOrders(s))).toEqual([orderAt(4, T0 - DAY), old]);
    });
    test(`[SG-06] changing the state of a stored order that is ${n} old keeps it, with the new state`, () => {
      const old = orderAt(30, T0 - age), s = holding(orderAt(1, T0 - 400 * DAY), old, orderAt(4, T0 - DAY));
      const sent: Order = { ...old, state: "marked_sent", stateAt: T0 };
      save(s, sent, T0);
      expect(value(loadOrders(s))).toEqual([orderAt(4, T0 - DAY), sent]);
    });
  }
  test("[SG-06] changing the state of an old order among 20 pushes nothing out but the other old ones", () => {
    const old = orderAt(30, T0 - 8 * DAY), recent = Array.from({ length: 19 }, (_x, i) => orderAt(i, T0 - DAY + i)), s = holding(...recent, old);
    save(s, { ...old, state: "text_copied", stateAt: T0 }, T0);
    expect(ids(s)).toEqual([...recent.map((o) => o.id).toReversed(), old.id]);
    expect(value(loadOrders(s)).at(-1)!.state).toBe("text_copied");
  });
  test("[SG-06] an old order that was written once is purged by the next write of another", () => {
    const s = fakeStore();
    save(s, orderAt(30, T0 - 8 * DAY), T0);
    save(s, orderAt(1, T0), T0);
    expect(ids(s)).toEqual([idOf(1)]);
  });
});

describe("SG-07 clear", () => {
  const chumi = ["chumi:cart:test", "chumi:orders:test", "chumi:loyalty:test", "chumi:lang:test", "chumi:cart:final", "chumi:orders:preview", "chumi:loyalty:final", "chumi:something-new:v9", "chumi:"];
  test("[SG-07] every chumi: key goes, whatever version, build or name; nothing else does", () => {
    const keep = { other: "1", "chumi": "2", "chumix:cart:test": "3", "xchumi:cart:test": "4", "CHUMI:cart:test": "5" };
    const s = fakeStore({ ...Object.fromEntries(chumi.map((k) => [k, '{"v":99,"data":{}}'])), ...keep });
    expect(clearDeviceData(s).ok).toBe(true);
    expect(Object.fromEntries(s.data)).toEqual(keep);
  });
  test("[SG-07] an empty store, twice", () => {
    const s = fakeStore();
    expect([clearDeviceData(s).ok, clearDeviceData(s).ok]).toEqual([true, true]);
  });
  test("[SG-07] a store whose key list is live", () => {
    const s = fakeStore(Object.fromEntries(chumi.map((k) => [k, "x"])));
    const live: string[] = [...chumi];
    expect(clearDeviceData({ ...s, keys: () => live, remove: (k) => { s.remove(k); live.splice(live.indexOf(k), 1); } }).ok).toBe(true);
    expect(s.data.size).toBe(0);
  });
  test("[SG-07] null, or throwing on keys or remove: unavailable", () => {
    expect(clearDeviceData(null)).toEqual({ ok: false, error: "unavailable" });
    expect(clearDeviceData(throwing(fakeStore({ "chumi:cart:test": "x" }), ["keys"]))).toEqual({ ok: false, error: "unavailable" });
    expect(clearDeviceData(throwing(fakeStore({ "chumi:cart:test": "x" }), ["remove"]))).toEqual({ ok: false, error: "unavailable" });
  });
});
