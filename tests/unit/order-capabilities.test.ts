import { describe, expect, test } from "vitest";
import type { BuildKind, Capabilities, Content, OpenState, OrderingOff } from "../../src/contracts/index.ts";
import { getCapabilities, launchReadiness } from "../../src/order/index.ts";
import { contentFx, freeze, type Path, put, withMenu, withShop } from "./support/fixtures.ts";

const BUILDS = ["final", "preview", "test"] as const;
const OPEN: OpenState = { kind: "open", changesAt: null };
const CLOSED: OpenState = { kind: "closed", changesAt: 1_796_000_000_000 };
const UNKNOWN: OpenState = { kind: "unknown" };
const ON = { on: true };
const off = (reason: OrderingOff) => ({ on: false, reason });
const FULL: Capabilities = { ordering: { on: true }, pickup: true, delivery: true, cashPickup: true, cashDelivery: true, promptPay: true, handoff: "line", loyalty: true, map: true, openState: OPEN };
const caps = (c: Content, s: OpenState = OPEN) => getCapabilities(freeze(c), s);
/** Everything is as in FULL except `patch`; keys in `free` are not fixed by the contract in this row. */
const expectCaps = (got: Capabilities, patch: object, free: (keyof Capabilities)[] = []) => {
  const a: Record<string, unknown> = { ...got }, b: Record<string, unknown> = { ...FULL, ...patch };
  for (const k of free) { delete a[k]; delete b[k]; }
  expect(a).toEqual(b);
};
const set = (c: Content, ...pairs: [Path, unknown][]) => pairs.reduce((x, [p, v]) => withShop(x, p, v), c);

describe("K-01 one row of CONTRACTS 3.3 at a time", () => {
  for (const b of BUILDS) {
    const c = contentFx(b);
    test(`[K-01] ${b}: complete`, () => { expectCaps(caps(c), {}); });
    test(`[K-01] ${b}: name null`, () => { expectCaps(caps(set(c, [["name"], null])), { ordering: off("shop_not_ready") }); });
    test(`[K-01] ${b}: address null`, () => {
      expectCaps(caps(set(c, [["address"], null])), b === "preview" ? {} : { pickup: false }, b === "preview" ? [] : ["cashPickup"]);
    });
    test(`[K-01] ${b}: location null`, () => {
      if (b === "preview") expectCaps(caps(set(c, [["location"], null])), { delivery: false }, ["cashDelivery", "map"]);
      else expectCaps(caps(set(c, [["location"], null])), { pickup: false, delivery: false, map: false }, ["cashPickup", "cashDelivery"]);
    });
    test(`[K-01] ${b}: phone null changes nothing`, () => { expectCaps(caps(set(c, [["phone"], null])), {}); });
    test(`[K-01] ${b}: hours null, state unknown: ordering stays on`, () => { expectCaps(caps(set(c, [["hours"], null]), UNKNOWN), { openState: UNKNOWN }); });
    for (const v of ["block", null]) test(`[K-01] ${b}: orderingWhenClosed ${v}: blocked only when closed`, () => {
      const x = set(c, [["orderingWhenClosed"], v]);
      expectCaps(caps(x, CLOSED), { ordering: off("closed"), openState: CLOSED });
      expectCaps(caps(x, OPEN), {});
      expectCaps(caps(x, UNKNOWN), { openState: UNKNOWN });
    });
    test(`[K-01] ${b}: orderingWhenClosed allow`, () => { expectCaps(caps(set(c, [["orderingWhenClosed"], "allow"]), CLOSED), { openState: CLOSED }); });
    test(`[K-01] ${b}: lineAccountId null`, () => { expectCaps(caps(set(c, [["lineAccountId"], null])), { handoff: "copy_only" }); });
    for (const p of [["promptPay"], ["promptPay", "accountName"]]) test(`[K-01] ${b}: ${p.join(".")} null`, () => { expectCaps(caps(set(c, [p, null])), { promptPay: false }); });
    test(`[K-01] ${b}: promptPay.verified null has no runtime effect`, () => { expectCaps(caps(set(c, [["promptPay", "verified"], null])), {}); });
    test(`[K-01] ${b}: pickupEnabled null`, () => {
      expectCaps(caps(set(c, [["pickupEnabled"], null])), b === "preview" ? {} : { pickup: false }, b === "preview" ? [] : ["cashPickup"]);
    });
    test(`[K-01] ${b}: pickupEnabled false`, () => { expectCaps(caps(set(c, [["pickupEnabled"], false])), { pickup: false }, ["cashPickup"]); });
    for (const k of ["radiusMeters", "minimumSatang", "fee"]) test(`[K-01] ${b}: delivery.${k} null: pickup only`, () => {
      expectCaps(caps(set(c, [["delivery", k], null])), { delivery: false }, ["cashDelivery"]);
    });
    for (const v of [null, false]) {
      test(`[K-01] ${b}: cashOnDelivery ${v}`, () => { expectCaps(caps(set(c, [["delivery", "cashOnDelivery"], v])), { cashDelivery: false }); });
      test(`[K-01] ${b}: cashOnDelivery ${v} with QR off: no delivery`, () => {
        expectCaps(caps(set(c, [["delivery", "cashOnDelivery"], v], [["promptPay"], null])), { delivery: false, cashDelivery: false, promptPay: false });
      });
      test(`[K-01] ${b}: loyaltyEnabled ${v}`, () => { expectCaps(caps(set(c, [["loyaltyEnabled"], v])), { loyalty: false }); });
    }
    test(`[K-01] ${b}: delivery minimum 0 and fee 0 are values`, () => {
      expectCaps(caps(set(c, [["delivery", "minimumSatang"], 0], [["delivery", "fee"], { kind: "flat", feeSatang: 0 }])), {});
    });
    for (const k of ["earnBasis", "stampsPerUnit", "minSubtotalSatang", "stampsForReward", "rewardSatang", "expiry"]) {
      test(`[K-01] ${b}: loyalty.${k} null`, () => { expectCaps(caps(set(c, [["loyalty", k], null])), { loyalty: false }); });
    }
    test(`[K-01] ${b}: map null: no tiles, delivery stays`, () => { expectCaps(caps(set(c, [["map"], null])), { map: false }); });
    for (const k of ["contact", "noticeApprovedOn"]) test(`[K-01] ${b}: privacy.${k} null`, () => {
      expectCaps(caps(set(c, [["privacy", k], null])), {});
    });
    test(`[K-01] ${b}: pickup and delivery off: ordering stays on (D-13, ordering is on Grab)`, () => {
      expectCaps(caps(set(c, [["pickupEnabled"], false], [["delivery", "fee"], null])), { pickup: false, delivery: false }, ["cashPickup", "cashDelivery"]);
    });
  }
  test("[K-01] preview with only a name: pickup and cash work", () => {
    const all: [Path, unknown][] = [[["address"], null], [["location"], null], [["phone"], null], [["hours"], null], [["orderingWhenClosed"], null], [["lineAccountId"], null], [["promptPay"], null], [["pickupEnabled"], null],
      [["delivery"], { radiusMeters: null, minimumSatang: null, fee: null, cashOnDelivery: null }], [["loyaltyEnabled"], null], [["map"], null], [["privacy"], { contact: null, noticeApprovedOn: null }]];
    const none = { delivery: false, cashDelivery: false, promptPay: false, handoff: "copy_only", loyalty: false, map: false, openState: UNKNOWN };
    expectCaps(caps(set(contentFx("preview"), ...all), UNKNOWN), none);
    expectCaps(caps(set(contentFx("final"), ...all), UNKNOWN), { ...none, pickup: false }, ["cashPickup"]);
    expectCaps(caps(set(contentFx("test"), ...all), UNKNOWN), { ...none, pickup: false }, ["cashPickup"]);
  });
});

describe("K-03 the first reason that applies", () => {
  const draftMenu = (c: Content) => withMenu(c, ["ownerApprovedOn"], null);
  const emptyMenu = (c: Content): Content => ({ ...c, menu: { schemaVersion: 1, ownerApprovedOn: "2026-01-02", categories: [], optionGroups: [], items: [] } });
  const soldOut = (c: Content): Content => ({ ...c, menu: { ...c.menu, items: c.menu.items.map((i) => ({ ...i, available: false })) } });
  test("[K-03] a draft menu is menu_not_ready in final only", () => {
    expect(caps(draftMenu(contentFx("final"))).ordering).toEqual(off("menu_not_ready"));
    expect(caps(draftMenu(contentFx("preview"))).ordering).toEqual(ON);
    expect(caps(draftMenu(contentFx("test"))).ordering).toEqual(ON);
  });
  for (const b of BUILDS) {
    test(`[K-03] ${b}: an empty menu is menu_not_ready`, () => { expect(caps(emptyMenu(contentFx(b))).ordering).toEqual(off("menu_not_ready")); });
    test(`[K-03] ${b}: nothing orderable`, () => { expect(caps(soldOut(contentFx(b))).ordering).toEqual(off("nothing_orderable")); });
    test(`[K-03] ${b}: one orderable item is enough`, () => {
      expect(caps({ ...contentFx(b), menu: put(soldOut(contentFx(b)).menu, ["items", 8, "available"], true) as Content["menu"] }).ordering).toEqual(ON);
    });
  }
  test("[K-03] final: all four at once, removed one by one", () => {
    const base = contentFx("final");
    const P = { name: [["name"], null] as [Path, unknown], privacy: [["privacy", "contact"], null] as [Path, unknown], pickup: [["pickupEnabled"], false] as [Path, unknown], fee: [["delivery", "fee"], null] as [Path, unknown] };
    const r = (c: Content, s: OpenState) => caps(c, s).ordering;
    expect(r(draftMenu(soldOut(set(base, P.name, P.privacy, P.pickup, P.fee))), CLOSED)).toEqual(off("menu_not_ready"));
    expect(r(soldOut(set(base, P.name, P.privacy, P.pickup, P.fee)), CLOSED)).toEqual(off("shop_not_ready"));
    expect(r(soldOut(set(base, P.privacy, P.pickup, P.fee)), CLOSED)).toEqual(off("nothing_orderable")); // D-13: no privacy gate
    expect(r(soldOut(set(base, P.pickup, P.fee)), CLOSED)).toEqual(off("nothing_orderable"));
    expect(r(soldOut(base), CLOSED)).toEqual(off("nothing_orderable"));
    expect(r(base, CLOSED)).toEqual(off("closed"));
    expect(r(base, OPEN)).toEqual(ON);
  });
});

describe("K-02 (the lead's B-06 covers the rest)", () => {
  // LaunchGap.field has no fixed notation, so only the part of the name that must be in it is asserted.
  const gaps = (c: Content) => launchReadiness(freeze(c));
  const has = (c: Content, field: string, effect: string) => gaps(c).filter((g) => g.field.includes(field) && g.effect === effect);
  const f: BuildKind = "final";
  test("[K-02] complete content has no gap", () => { expect(gaps(contentFx(f))).toEqual([]); });
  test.each<[string, Path, unknown]>([
    ["not verified", ["promptPay", "verified"], null], ["another target", ["promptPay", "target"], "0000000001"], ["another name", ["promptPay", "accountName"], "ZZFIX OTHER"],
  ])("[K-02] PromptPay %s fails the final build", (_n, p, v) => { expect(has(set(contentFx(f), [p, v]), "promptPay", "fails_final_build").length).toBeGreaterThan(0); });
  test("[K-02] no PromptPay is only a feature that is off", () => {
    expect(has(set(contentFx(f), [["promptPay"], null]), "promptPay", "feature_off").length).toBeGreaterThan(0);
    expect(has(set(contentFx(f), [["promptPay"], null]), "", "fails_final_build")).toEqual([]);
  });
  test.each<[string, Path]>([["name", ["name"]], ["privacy", ["privacy", "contact"]], ["privacy", ["privacy", "noticeApprovedOn"]]])("[K-02] %s: %j null turns ordering off", (field, p) => {
    expect(has(set(contentFx(f), [p, null]), field, "ordering_off").length).toBeGreaterThan(0);
  });
  test("[K-02] a draft menu turns ordering off", () => { expect(has(withMenu(contentFx(f), ["ownerApprovedOn"], null), "ownerApprovedOn", "ordering_off").length).toBeGreaterThan(0); });
});
