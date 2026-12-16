import { describe, expect, test } from "vitest";
import type { LedgerEntry, LoyaltyConfig, LoyaltyState, OrderState, Result } from "../../src/contracts/index.ts";
import { availableReward, balance, earn, isConfigured, loadLoyalty, parseLoyalty, redeem, refund, saveLoyalty } from "../../src/loyalty/index.ts";
import { freeze, st } from "./support/fixtures.ts";
import { fakeStore, throwing } from "./support/store.ts";

const DAY = 86_400_000;
const T = 1_796_000_000_000;
const C: LoyaltyConfig = freeze({ earnBasis: "order", stampsPerUnit: 1, minSubtotalSatang: st(5000), stampsForReward: 10, rewardSatang: st(2000), expiry: { kind: "never" } });
const cfg = (p: Partial<LoyaltyConfig>): LoyaltyConfig => freeze({ ...C, ...p });
const NONE: LoyaltyState = freeze({ entries: [] });
const E = (orderId: string, stamps: number, at: number): LedgerEntry => ({ kind: "earn", orderId, stamps, at });
const S = (...entries: LedgerEntry[]): LoyaltyState => freeze({ entries });
const sent = (id: string, pieces = 1, subtotal = 10000, state: OrderState = "marked_sent") => ({ id, state, pieces, subtotalSatang: st(subtotal) });
const get = <X,>(r: Result<LoyaltyState, X>): LoyaltyState => {
  expect(r).toMatchObject({ ok: true });
  return r.ok ? freeze(r.value) : NONE;
};
const no = (error: string) => ({ ok: false, error });

describe("L-01 off until every value is set", () => {
  test("[L-01] configured", () => { expect(isConfigured(C, true)).toBe(true); });
  for (const e of [false, null]) test(`[L-01] enabled ${e}`, () => { expect(isConfigured(C, e)).toBe(false); });
  for (const k of ["earnBasis", "stampsPerUnit", "minSubtotalSatang", "stampsForReward", "rewardSatang", "expiry"] as const) test(`[L-01] ${k} null: nothing offered, nothing recorded`, () => {
    const c = cfg({ [k]: null });
    const s = S(E("A", 10, T));
    expect(isConfigured(c, true)).toBe(false);
    expect(availableReward(s, c, T, st(10000))).toBe(0);
    expect(earn(s, c, sent("B"), T)).toEqual(no("not_configured"));
    expect(redeem(s, c, "B", T)).toEqual(no("not_configured"));
  });
  test.each<[string, Partial<LoyaltyConfig>]>([["0 per unit", { stampsPerUnit: 0 }], ["negative per unit", { stampsPerUnit: -1 }], ["fraction per unit", { stampsPerUnit: 1.5 }], ["0 for a reward", { stampsForReward: 0 }], ["fraction for a reward", { stampsForReward: 2.5 }],
    ["reward 0", { rewardSatang: st(0) }], ["minimum negative", { minSubtotalSatang: st(-1) }]])("[L-01] not configured: %s", (_n, p) => { expect(isConfigured(cfg(p), true)).toBe(false); });
  test("[L-01] minimum 0 and days are values", () => { expect(isConfigured(cfg({ minSubtotalSatang: st(0), expiry: { kind: "days", days: 1 } }), true)).toBe(true); });
});

describe("L-02 balance and earning", () => {
  const n = (k: number) => S(...Array.from({ length: k }, (_x, i) => E(`O${i}`, 1, T + i)));
  test.each([[0, 0], [9, 0], [10, 2000], [11, 2000], [20, 2000]])("[L-02] %i stamps for a reward of 10 offers %i", (k, reward) => {
    expect(balance(n(k), C, T + 1000)).toBe(k);
    expect(availableReward(n(k), C, T + 1000, st(10000))).toBe(reward);
  });
  test.each<[string, LoyaltyConfig, number, number]>([
    ["per order, 1 piece", C, 1, 1], ["per order, 7 pieces", C, 7, 1], ["3 per order, 7 pieces", cfg({ stampsPerUnit: 3 }), 7, 3],
    ["per piece, 1", cfg({ earnBasis: "piece" }), 1, 1], ["per piece, 7", cfg({ earnBasis: "piece" }), 7, 7], ["3 per piece, 7", cfg({ earnBasis: "piece", stampsPerUnit: 3 }), 7, 21],
  ])("[L-02] %s", (_n, c, pieces, stamps) => {
    const s = get(earn(NONE, c, sent("A", pieces), T));
    expect(s).toEqual({ entries: [{ kind: "earn", orderId: "A", stamps, at: T }] });
    expect(balance(s, c, T)).toBe(stamps);
  });
  test("[L-02] 9 + 1 reaches the reward through earn", () => {
    const s = get(earn(n(9), C, sent("NEW"), T + 50));
    expect([balance(s, C, T + 50), availableReward(s, C, T + 50, st(10000))]).toEqual([10, 2000]);
  });
});

describe("L-03 when earned", () => {
  for (const state of ["prepared", "line_open_requested", "text_copied", "closed_on_device"] as const) test(`[L-03] ${state}: not_sent`, () => { expect(earn(NONE, C, sent("A", 1, 10000, state), T)).toEqual(no("not_sent")); });
  test("[L-03] marked_sent, once per order id", () => {
    const s = get(earn(NONE, C, sent("A"), T));
    expect(earn(s, C, sent("A"), T + 1)).toEqual(no("already_earned"));
    expect(earn(s, C, sent("A", 9, 99999), T + DAY)).toEqual(no("already_earned"));
    expect(balance(get(earn(s, C, sent("B"), T + 1)), C, T + 1)).toBe(2);
  });
  test("[L-03] an expired earn is still the order's only one", () => {
    const c = cfg({ expiry: { kind: "days", days: 1 } });
    const s = get(earn(NONE, c, sent("A"), T));
    expect(balance(s, c, T + 10 * DAY)).toBe(0);
    expect(earn(s, c, sent("A"), T + 10 * DAY)).toEqual(no("already_earned"));
  });
});

describe("L-04 one redeem and one refund per order", () => {
  const s0 = S(E("A", 25, T));
  test("[L-04] redeem takes stampsForReward", () => { expect(balance(get(redeem(s0, C, "X", T + 1)), C, T + 1)).toBe(15); });
  test("[L-04] second redeem of the same order", () => { expect(redeem(get(redeem(s0, C, "X", T + 1)), C, "X", T + 2)).toEqual(no("already_redeemed")); });
  test("[L-04] other orders may redeem while stamps last", () => {
    const two = get(redeem(get(redeem(s0, C, "X", T + 1)), C, "Y", T + 2));
    expect(balance(two, C, T + 3)).toBe(5);
    expect(redeem(two, C, "Z", T + 3)).toEqual(no("not_enough"));
  });
  test("[L-04] one stamp short", () => { expect(redeem(S(E("A", 9, T)), C, "X", T + 1)).toEqual(no("not_enough")); });
  test("[L-04] refund gives the stamps back", () => { expect(balance(get(refund(get(redeem(s0, C, "X", T + 1)), "X", T + 2)), C, T + 2)).toBe(25); });
  test("[L-04] nothing to refund", () => {
    expect(refund(NONE, "X", T)).toEqual(no("nothing_to_refund"));
    expect(refund(s0, "A", T)).toEqual(no("nothing_to_refund"));
    expect(refund(get(redeem(s0, C, "X", T + 1)), "Y", T + 2)).toEqual(no("nothing_to_refund"));
  });
  test("[L-04] second refund, and redeeming again after a refund", () => {
    const s = get(refund(get(redeem(s0, C, "X", T + 1)), "X", T + 2));
    expect(refund(s, "X", T + 3)).toEqual(no("already_refunded"));
    expect(redeem(s, C, "X", T + 3)).toEqual(no("already_redeemed"));
    expect(balance(get(redeem(s, C, "X2", T + 3)), C, T + 3)).toBe(15);
  });
  test("[L-04] earn and redeem of the same order are separate", () => {
    const s = get(redeem(s0, C, "X", T + 1));
    expect(balance(get(earn(s, C, sent("X"), T + 2)), C, T + 2)).toBe(16);
  });
});

describe("L-05 reward value and minimum", () => {
  const s = S(E("A", 10, T));
  test.each([[0, 0], [1, 1], [1999, 1999], [2000, 2000], [2001, 2000], [999_999_999_999, 2000]])("[L-05] subtotal %i: reward %i", (subtotal, want) => { expect(availableReward(s, C, T, st(subtotal))).toBe(want); });
  test("[L-05] earn minimum, 1 satang under", () => { expect(earn(NONE, C, sent("A", 1, 4999), T)).toEqual(no("below_minimum")); });
  for (const sub of [5000, 5001]) test(`[L-05] earn minimum, ${sub}`, () => { expect(balance(get(earn(NONE, C, sent("A", 1, sub), T)), C, T)).toBe(1); });
  test("[L-05] earn minimum 0", () => { expect(balance(get(earn(NONE, cfg({ minSubtotalSatang: st(0) }), sent("A", 1, 0), T)), C, T)).toBe(1); });
});

describe("L-06 expiry", () => {
  const c = cfg({ expiry: { kind: "days", days: 10 } });
  const s = S(E("A", 10, T), E("B", 10, T + 5 * DAY));
  test.each<[string, number, number]>([
    ["at earning", T, 10], ["1 ms before the first expires", T + 10 * DAY - 1, 20], ["at the expiry of the first", T + 10 * DAY, 10], ["1 ms before the second expires", T + 15 * DAY - 1, 10], ["at the expiry of the second", T + 15 * DAY, 0],
  ])("[L-06] %s", (_n, now, want) => { expect(balance(now === T ? S(E("A", 10, T)) : s, c, now)).toBe(want); });
  test("[L-06] never", () => { expect(balance(s, C, T + 10_000 * DAY)).toBe(20); });
  test("[L-06] the oldest stamps are used first", () => {
    const r = get(redeem(s, c, "X", T + 6 * DAY));
    expect([T + 6 * DAY, T + 10 * DAY, T + 15 * DAY - 1, T + 15 * DAY].map((t) => balance(r, c, t))).toEqual([10, 10, 10, 0]);
  });
  test("[L-06] an expired stamp is not used: the redemption takes the newer ones", () => {
    const r = get(redeem(s, c, "X", T + 11 * DAY));
    expect(balance(r, c, T + 11 * DAY)).toBe(0);
  });
  test("[L-06] at the expiry instant the stamps cannot be redeemed, 1 ms before they can", () => {
    const one = S(E("A", 10, T));
    expect(redeem(one, c, "X", T + 10 * DAY)).toEqual(no("not_enough"));
    expect(redeem(one, c, "X", T + 10 * DAY - 1).ok).toBe(true);
    expect([availableReward(one, c, T + 10 * DAY - 1, st(5000)), availableReward(one, c, T + 10 * DAY, st(5000))]).toEqual([2000, 0]);
  });
  test("[L-06] a redemption at exactly the expiry instant of a stamp does not use it; 1 ms before, it does", () => {
    const at = (now: number) => get(redeem(s, c, "X", now));
    // A is gone at T + 10 days. At that instant only B can pay; before it, A pays.
    expect([T + 10 * DAY, T + 15 * DAY - 1].map((t) => balance(at(T + 10 * DAY), c, t))).toEqual([0, 0]);
    expect([T + 10 * DAY, T + 15 * DAY - 1].map((t) => balance(at(T + 10 * DAY - 1), c, t))).toEqual([10, 10]);
  });
  test("[L-06] redeem, at the expiry instant of a part of the stamps, counts only the rest", () => {
    const q = S(E("A", 4, T), E("B", 10, T + 5 * DAY));
    const r = get(redeem(q, c, "X", T + 10 * DAY));
    expect(balance(r, c, T + 10 * DAY)).toBe(0);
    expect(redeem(r, c, "Y", T + 10 * DAY)).toEqual(no("not_enough"));
  });
  test("[L-06] a redemption across two earns", () => {
    const r = get(redeem(S(E("A", 4, T), E("B", 10, T + 5 * DAY)), c, "X", T + 6 * DAY));
    expect([T + 6 * DAY, T + 10 * DAY, T + 15 * DAY].map((t) => balance(r, c, t))).toEqual([4, 4, 0]);
  });
  test("[L-06] entries are replayed oldest first, whatever their order in the list", () => {
    const r = get(redeem(S(E("B", 10, T + 5 * DAY), E("A", 10, T)), c, "X", T + 6 * DAY));
    expect(balance(r, c, T + 10 * DAY)).toBe(10);
  });
});

describe("L-07 refund", () => {
  const c = cfg({ expiry: { kind: "days", days: 10 } });
  const s = S(E("A", 10, T), E("B", 10, T + 5 * DAY));
  test("[L-07] restores the original dates", () => {
    const r = get(refund(get(redeem(s, c, "X", T + 6 * DAY)), "X", T + 7 * DAY));
    expect([T + 7 * DAY, T + 10 * DAY - 1, T + 10 * DAY, T + 15 * DAY].map((t) => balance(r, c, t))).toEqual([20, 20, 10, 0]);
  });
  test("[L-07] a refund after the stamps expired restores nothing", () => {
    const r = get(refund(get(redeem(s, c, "X", T + 6 * DAY)), "X", T + 12 * DAY));
    expect([T + 12 * DAY, T + 15 * DAY].map((t) => balance(r, c, t))).toEqual([10, 0]);
  });
  test("[L-07] a refund that spans two earns restores each part to its own date", () => {
    const q = S(E("A", 4, T), E("B", 10, T + 5 * DAY));
    const r = get(refund(get(redeem(q, c, "X", T + 6 * DAY)), "X", T + 7 * DAY));
    expect([T + 7 * DAY, T + 10 * DAY].map((t) => balance(r, c, t))).toEqual([14, 10]);
  });
  test("[L-07] only that redemption is restored", () => {
    const r = get(refund(get(redeem(get(redeem(s, c, "X", T + 6 * DAY)), c, "Y", T + 6 * DAY + 1)), "X", T + 7 * DAY));
    expect([T + 7 * DAY, T + 10 * DAY].map((t) => balance(r, c, t))).toEqual([10, 0]);
  });
  test("[L-07] the balance is never below 0", () => {
    expect(balance(S({ kind: "redeem", orderId: "X", stamps: 10, at: T }), C, T + 1)).toBe(0);
    expect(balance(S({ kind: "redeem", orderId: "X", stamps: 10, at: T }, E("A", 3, T + 1)), C, T + 2)).toBeGreaterThanOrEqual(0);
    expect(availableReward(S({ kind: "redeem", orderId: "X", stamps: 10, at: T }), C, T + 1, st(5000))).toBe(0);
    expect(balance(NONE, C, T)).toBe(0);
  });
  test("[L-07] no function mutates the state or prunes entries", () => {
    const r = get(refund(get(redeem(get(earn(s, c, sent("C"), T + 6 * DAY)), c, "X", T + 6 * DAY)), "X", T + 400 * DAY));
    expect(r.entries.length).toBe(5);
    expect(r.entries.slice(0, 2)).toEqual(s.entries);
    expect(s.entries.length).toBe(2);
  });
});

describe("L-08 stored state is untrusted", () => {
  const good: LoyaltyState = S(E("A", 10, T), { kind: "redeem", orderId: "X", stamps: 10, at: T + 1 }, { kind: "refund", orderId: "X", stamps: 10, at: T + 2 });
  const KEY = "chumi:loyalty:test";
  test("[L-08] a good state", () => {
    expect(parseLoyalty(structuredClone(good))).toEqual({ ok: true, value: good });
    expect(parseLoyalty({ entries: [] })).toEqual({ ok: true, value: { entries: [] } });
  });
  test.each<[string, unknown]>([
    ["undefined", undefined], ["null", null], ["number", 1], ["text", "x"], ["array", []], ["empty object", {}], ["entries object", { entries: {} }], ["entries null", { entries: null }], ["null entry", { entries: [null] }], ["text entry", { entries: ["x"] }],
    ["unknown kind", { entries: [{ kind: "gift", orderId: "A", stamps: 1, at: T }] }], ["no kind", { entries: [{ orderId: "A", stamps: 1, at: T }] }], ["no order id", { entries: [{ kind: "earn", stamps: 1, at: T }] }],
    ["order id number", { entries: [{ kind: "earn", orderId: 1, stamps: 1, at: T }] }], ["order id empty", { entries: [{ kind: "earn", orderId: "", stamps: 1, at: T }] }],
    ["stamps negative", { entries: [E("A", -1, T)] }], ["stamps fraction", { entries: [E("A", 1.5, T)] }], ["stamps NaN", { entries: [E("A", NaN, T)] }], ["stamps Infinity", { entries: [E("A", Infinity, T)] }], ["stamps text", { entries: [{ kind: "earn", orderId: "A", stamps: "1", at: T }] }], ["stamps missing", { entries: [{ kind: "earn", orderId: "A", at: T }] }],
    ["date NaN", { entries: [E("A", 1, NaN)] }], ["date Infinity", { entries: [E("A", 1, Infinity)] }], ["date text", { entries: [{ kind: "earn", orderId: "A", stamps: 1, at: "2026" }] }], ["date missing", { entries: [{ kind: "earn", orderId: "A", stamps: 1 }] }],
    ["two earns for one order", { entries: [E("A", 1, T), E("A", 1, T + 1)] }], ["two redeems for one order", { entries: [E("A", 30, T), { kind: "redeem", orderId: "X", stamps: 10, at: T + 1 }, { kind: "redeem", orderId: "X", stamps: 10, at: T + 2 }] }],
    ["one bad among good", { entries: [E("A", 1, T), { kind: "earn" }] }],
  ])("[L-08] %s is corrupt", (_n, x) => { expect(parseLoyalty(x)).toEqual({ ok: false, error: "corrupt" }); });
  test("[L-08] round trip under this build's key", () => {
    const s = fakeStore();
    expect(saveLoyalty(s, good).ok).toBe(true);
    expect([...s.data.keys()]).toEqual([KEY]);
    expect(loadLoyalty(s)).toEqual({ kind: "ok", value: good, dropped: 0 });
  });
  test("[L-08] absent, other build, bad envelope, newer", () => {
    expect(loadLoyalty(fakeStore())).toEqual({ kind: "absent" });
    expect(loadLoyalty(fakeStore({ "chumi:loyalty:final": '{"v":1,"data":{"entries":[]}}' }))).toEqual({ kind: "absent" });
    for (const raw of ["x", "null", "[]", '{"v":1}', '{"v":1,"data":7}']) {
      const s = fakeStore({ [KEY]: raw });
      expect(loadLoyalty(s)).toEqual({ kind: "corrupt" });
      expect(s.snapshot()).toEqual({ [KEY]: raw });
    }
    const n = fakeStore({ [KEY]: '{"v":2,"data":{}}' });
    expect([loadLoyalty(n), saveLoyalty(n, good)]).toEqual([{ kind: "newer" }, { ok: false, error: "newer" }]);
    expect(n.snapshot()).toEqual({ [KEY]: '{"v":2,"data":{}}' });
  });
  test("[L-08] tampered stamps in storage", () => {
    const s = fakeStore();
    saveLoyalty(s, S(E("A", 777, T)));
    s.data.set(KEY, s.data.get(KEY)!.replace("777", "-777"));
    expect(loadLoyalty(s)).toEqual({ kind: "corrupt" });
  });
  test("[L-08] storage unavailable: off", () => {
    for (const s of [null, throwing(fakeStore(), ["get", "set", "remove", "keys"])]) {
      expect(loadLoyalty(s)).toEqual({ kind: "unavailable" });
      expect(saveLoyalty(s, good)).toEqual({ ok: false, error: "unavailable" });
    }
    const inner = fakeStore({ [KEY]: '{"v":1,"data":{"entries":[]}}' });
    expect(saveLoyalty(throwing(inner, ["set"], "QuotaExceededError"), good)).toEqual({ ok: false, error: "quota" });
    expect(inner.snapshot()).toEqual({ [KEY]: '{"v":1,"data":{"entries":[]}}' });
  });
});
