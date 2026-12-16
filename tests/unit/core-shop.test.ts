import { describe, expect, test } from "vitest";
import { validateShop } from "../../src/core/index.ts";
import { expectIssue, type Path, put, rawShop } from "./support/fixtures.ts";

// CONTRACTS 3.1 gives no code table for shop.json. Codes are asserted only where 2.1 defines them
// (text, dates, money); otherwise the file and the path are.
const S = rawShop();
const rejects = (doc: unknown, path: Path, codes: readonly string[] | null = null) => expectIssue(validateShop(doc, "test"), "shop", path, codes);
const accepts = (doc: unknown) => expect(validateShop(doc, "test")).toEqual({ ok: true, value: doc });

describe("S-08 hours", () => {
  const week = (patch: object) => put(S, ["hours", "weekly"], { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [], ...patch });
  const iv = (open: string, close: string) => ({ open, close });
  const days = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

  test.each<[string, object]>([
    ["25:00", iv("10:00", "25:00")], ["24:01", iv("10:00", "24:01")], ["open 24:00", iv("24:00", "02:00")], ["open 25:00", iv("25:00", "02:00")],
    ["minutes 60", iv("10:60", "12:00")], ["one digit", iv("9:00", "12:00")], ["no colon", iv("1000", "1200")], ["seconds", iv("10:00:00", "12:00")],
    ["empty", iv("", "12:00")], ["spaces", iv(" 10:00", "12:00")], ["Thai digits", iv("๑๐:๐๐", "12:00")], ["12 hour", iv("10:00", "8:00 PM")],
    ["open = close", iv("10:00", "10:00")], ["00:00 to 00:00", iv("00:00", "00:00")], ["number", { open: 1000, close: 1200 }], ["extra key", { ...iv("10:00", "12:00"), zzfix: 1 }],
  ])("[S-08] weekly interval rejected: %s", (_n, x) => { rejects(week({ tue: [x] }), ["hours", "weekly", "tue"]); });
  test.each<[string, object]>([
    ["25:00", iv("10:00", "25:00")], ["24:01", iv("10:00", "24:01")], ["open = close", iv("10:00", "10:00")],
  ])("[S-08] special interval rejected: %s", (_n, x) => {
    rejects(put(S, ["hours", "special"], [{ date: "2026-12-31", intervals: [x], note: null }]), ["hours", "special", 0]);
  });
  test.each<[string, object[]]>([
    ["overlap by a minute", [iv("10:00", "14:01"), iv("14:00", "20:00")]], ["same twice", [iv("10:00", "14:00"), iv("10:00", "14:00")]],
    ["contained", [iv("10:00", "20:00"), iv("11:00", "12:00")]], ["unsorted", [iv("16:00", "20:00"), iv("10:00", "14:00")]],
    ["two crossing", [iv("18:00", "02:00"), iv("22:00", "03:00")]], ["crossing not last", [iv("18:00", "02:00"), iv("20:00", "22:00")]],
    ["after a full day", [iv("00:00", "24:00"), iv("10:00", "11:00")]],
  ])("[S-08] intervals of one day rejected: %s", (_n, xs) => {
    rejects(week({ tue: xs }), ["hours", "weekly", "tue"]);
    rejects(put(S, ["hours", "special"], [{ date: "2026-12-31", intervals: xs, note: null }]), ["hours", "special", 0]);
  });
  for (let i = 0; i < 7; i++) {
    const day = days[i]!, next = days[(i + 1) % 7]!;
    test(`[S-08] ${day} to 02:00 overlaps ${next} from 01:59`, () => {
      rejects(week({ [day]: [iv("18:00", "02:00")], [next]: [iv("01:59", "03:00")] }), ["hours", "weekly"]);
    });
    test(`[S-08] ${day} to 02:00 may touch ${next} from 02:00`, () => {
      accepts(week({ [day]: [iv("18:00", "02:00")], [next]: [iv("02:00", "03:00")] }));
    });
    test(`[S-08] weekday ${day} missing`, () => {
      const w: Record<string, unknown> = { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] };
      delete w[day];
      rejects(put(S, ["hours", "weekly"], w), ["hours", "weekly", day]);
    });
  }
  test.each<[string, object]>([
    ["all closed", {}], ["touching", { tue: [iv("10:00", "14:00"), iv("14:00", "20:00")] }], ["full day", { tue: [iv("00:00", "24:00")] }],
    ["23:59", { tue: [iv("00:00", "23:59")] }], ["one minute", { tue: [iv("10:00", "10:01")] }],
    ["crossing last of two", { tue: [iv("10:00", "14:00"), iv("18:00", "02:00")] }], ["crossing to 00:00", { tue: [iv("18:00", "00:00")], wed: [iv("00:00", "02:00")] }],
    ["24/7", Object.fromEntries(days.map((d) => [d, [iv("00:00", "24:00")]]))],
  ])("[S-08] week accepted: %s", (_n, w) => { accepts(week(w)); });
  test.each<[unknown]>([["2026-02-30"], ["2027-02-29"], ["2026-13-01"], ["2026-1-1"], [""], ["2026-01-01T00:00"]])("[S-08] special date %j is bad_date", (d) => {
    rejects(put(S, ["hours", "special", 0, "date"], d), ["hours", "special", 0, "date"], ["bad_date"]);
  });
  test("[S-08] special date 29 February of a leap year accepted", () => { accepts(put(S, ["hours", "special", 0, "date"], "2028-02-29")); });
  test("[S-08] special date repeated", () => {
    const d = { date: "2026-12-31", intervals: [], note: null };
    rejects(put(S, ["hours", "special"], [d, { ...d, intervals: [iv("10:00", "12:00")] }]), ["hours", "special"]);
  });
  test("[S-08] special note: missing language", () => {
    rejects(put(S, ["hours", "special", 0, "note", "th"], " "), ["hours", "special", 0, "note"], ["missing_language"]);
  });
  test.each<[unknown]>([["UTC"], ["asia/bangkok"], [""], [null]])("[S-08] timezone %j rejected", (z) => { rejects(put(S, ["hours", "timezone"], z), ["hours", "timezone"]); });
});

describe("S-09 every owner fact may be null", () => {
  const facts: Path[] = [
    ["name"], ["address"], ["location"], ["phone"], ["hours"], ["orderingWhenClosed"], ["lineAccountId"], ["promptPay"], ["promptPay", "accountName"], ["promptPay", "verified"],
    ["pickupEnabled"], ["delivery", "minimumSatang"], ["delivery", "fee"], ["delivery", "cashOnDelivery"], ["loyaltyEnabled"], ["loyalty", "earnBasis"], ["loyalty", "stampsPerUnit"],
    ["loyalty", "minSubtotalSatang"], ["loyalty", "stampsForReward"], ["loyalty", "rewardSatang"], ["loyalty", "expiry"], ["map"], ["privacy", "contact"], ["privacy", "noticeApprovedOn"],
    ["hours", "special", 0, "note"],
  ];
  for (const p of facts) test(`[S-09] ${p.join(".")} null stays null`, () => { accepts(put(S, p, null)); });
  test("[S-09] delivery.radiusMeters null with a flat fee stays null", () => {
    accepts(put(put(S, ["delivery", "fee"], { kind: "flat", feeSatang: 0 }), ["delivery", "radiusMeters"], null));
  });
  test.each<[string, "production" | "test"]>([["production", "production"], ["test", "test"]])("[S-09] all facts null together, %s profile", (_n, profile) => {
    const all = {
      schemaVersion: 1, name: null, address: null, location: null, phone: null, hours: null, orderingWhenClosed: null, lineAccountId: null, promptPay: null, pickupEnabled: null,
      delivery: { radiusMeters: null, minimumSatang: null, fee: null, cashOnDelivery: null }, loyaltyEnabled: null,
      loyalty: { earnBasis: null, stampsPerUnit: null, minSubtotalSatang: null, stampsForReward: null, rewardSatang: null, expiry: null },
      map: null, privacy: { contact: null, noticeApprovedOn: null },
    };
    expect(validateShop(all, profile)).toEqual({ ok: true, value: all });
  });
});

describe("S-10 shop rules", () => {
  const tier = (...t: [number, number][]) => ({ kind: "tiered", tiers: t.map(([upToMeters, feeSatang]) => ({ upToMeters, feeSatang })) });
  test.each<[string, unknown]>([
    ["descending", tier([2000, 1], [1000, 1], [3000, 1])], ["equal", tier([1000, 1], [1000, 2], [3000, 1])], ["last below radius", tier([1000, 1], [2999, 1])],
    ["last above radius", tier([1000, 1], [3001, 1])], ["none", tier()], ["0 m", tier([0, 1], [3000, 1])], ["negative m", tier([-1, 1], [3000, 1])],
    ["fraction m", tier([0.5, 1], [3000, 1])], ["fee negative", tier([3000, -1])], ["fee fraction", tier([3000, 0.5])], ["fee null", { kind: "tiered", tiers: [{ upToMeters: 3000, feeSatang: null }] }],
    ["flat negative", { kind: "flat", feeSatang: -1 }], ["flat null", { kind: "flat", feeSatang: null }], ["flat with tiers", { kind: "flat", feeSatang: 1, tiers: [] }], ["other kind", { kind: "free" }],
  ])("[S-10] fee rejected: %s", (_n, f) => { rejects(put(S, ["delivery", "fee"], f), ["delivery", "fee"]); });
  test.each<[string, unknown]>([
    ["one tier", tier([3000, 0])], ["two", tier([1, 0], [3000, 4000])], ["flat 0", { kind: "flat", feeSatang: 0 }], ["flat", { kind: "flat", feeSatang: 2550 }],
  ])("[S-10] fee accepted: %s", (_n, f) => { accepts(put(S, ["delivery", "fee"], f)); });

  test.each<[Path, unknown]>([
    [["schemaVersion"], 2],
    [["location"], { lat: 0, lng: 0 }], [["location"], { lat: 90.1, lng: 1 }], [["location"], { lat: -90.1, lng: 1 }], [["location"], { lat: 1, lng: 180.1 }], [["location"], { lat: 1, lng: -180.1 }],
    [["location"], { lat: NaN, lng: 1 }], [["location"], { lat: 1, lng: Infinity }], [["location"], { lat: "1", lng: 1 }], [["location"], { lat: 1 }], [["location"], "1,1"],
    [["phone"], "0812345678"], [["phone"], "+0812345678"], [["phone"], "+1234567"], [["phone"], "+1234567890123456"], [["phone"], "+66 812345678"], [["phone"], ""], [["phone"], "+๖๖๘๑๒๓๔๕๖๗"],
    [["orderingWhenClosed"], "maybe"], [["orderingWhenClosed"], true],
    [["lineAccountId"], "zzfix"], [["lineAccountId"], "@"], [["lineAccountId"], "@ZZFIX"], [["lineAccountId"], `@${"a".repeat(31)}`], [["lineAccountId"], "@zz fix"], [["lineAccountId"], "@zz/fix"], [["lineAccountId"], ""],
    [["promptPay", "target"], ""], [["promptPay", "target"], "123"], [["promptPay", "target"], "0066812345678"], [["promptPay", "target"], "abc"], [["promptPay", "target"], null],
    [["promptPay", "verified", "on"], "2026-02-30"], [["promptPay", "verified", "target"], null], [["promptPay", "verified", "accountName"], null],
    [["pickupEnabled"], "yes"], [["pickupEnabled"], 1], [["loyaltyEnabled"], "yes"],
    [["delivery", "radiusMeters"], 0], [["delivery", "radiusMeters"], -1], [["delivery", "radiusMeters"], 2999.5], [["delivery", "minimumSatang"], -1], [["delivery", "minimumSatang"], 0.5], [["delivery", "cashOnDelivery"], "yes"],
    [["loyalty", "earnBasis"], "baht"], [["loyalty", "stampsPerUnit"], 0], [["loyalty", "stampsPerUnit"], -1], [["loyalty", "stampsPerUnit"], 1.5], [["loyalty", "minSubtotalSatang"], -1],
    [["loyalty", "stampsForReward"], 0], [["loyalty", "stampsForReward"], 2.5], [["loyalty", "rewardSatang"], 0], [["loyalty", "rewardSatang"], -1], [["loyalty", "rewardSatang"], 0.5],
    [["loyalty", "expiry"], { kind: "days", days: 0 }], [["loyalty", "expiry"], { kind: "days", days: -1 }], [["loyalty", "expiry"], { kind: "days", days: 1.5 }], [["loyalty", "expiry"], { kind: "days" }],
    [["loyalty", "expiry"], { kind: "never", days: 1 }], [["loyalty", "expiry"], { kind: "weeks" }],
    [["map", "urlTemplate"], "http://zzfix.invalid/{z}/{x}/{y}.png"], [["map", "urlTemplate"], "https://zzfix.invalid/{z}/{x}.png"], [["map", "urlTemplate"], "https://zzfix.invalid/{x}/{y}.png"],
    [["map", "urlTemplate"], "https://zzfix.invalid/{z}/{y}.png"], [["map", "urlTemplate"], "https://u:p@zzfix.invalid/{z}/{x}/{y}.png"], [["map", "urlTemplate"], "javascript:{z}{x}{y}"], [["map", "urlTemplate"], "//zzfix.invalid/{z}/{x}/{y}.png"],
    [["map", "attribution"], []], [["map", "attribution", 0, "url"], "http://zzfix.invalid/"], [["map", "attribution", 0, "url"], "javascript:alert(1)"], [["map", "attribution", 0, "label"], ""],
    [["map", "minZoom"], -1], [["map", "minZoom"], 1.5], [["map", "minZoom"], 20], [["map", "maxZoom"], 23], [["map", "maxZoom"], 18.5], [["map", "maxZoom"], null],
    [["privacy", "contact"], ""], [["privacy", "contact"], "a".repeat(121)],
  ])("[S-10] %j = %j rejected", (p, v) => {
    // zoom bounds concern two fields, so either may carry the issue
    rejects(put(S, p, v), String(p[1]).endsWith("Zoom") ? ["map"] : p);
  });
  test("[S-10] a bad approval date is bad_date", () => { rejects(put(S, ["privacy", "noticeApprovedOn"], "2026-02-30"), ["privacy", "noticeApprovedOn"], ["bad_date"]); });
  test.each<[Path, unknown, string]>([
    [["name", "th"], " ", "missing_language"], [["address", "en"], "", "missing_language"], [["name", "en"], "ZZFIX ", "bad_text"], [["address", "th"], "ZZ‮FIX", "bad_text"],
  ])("[S-10] %j = %j is %s", (p, v, code) => { rejects(put(S, p, v), p, [code]); });

  test.each<[Path, unknown]>([
    [["location"], { lat: 0, lng: 1 }], [["location"], { lat: 1, lng: 0 }], [["location"], { lat: 90, lng: 180 }], [["location"], { lat: -90, lng: -180 }],
    [["phone"], "+12345678"], [["phone"], "+123456789012345"], [["orderingWhenClosed"], "allow"],
    [["lineAccountId"], `@${"a".repeat(30)}`], [["lineAccountId"], "@a"], [["lineAccountId"], "@123-zz_fix.a"],
    [["promptPay", "target"], "012345678901234"], [["promptPay", "target"], "+66-89-123-4567"], [["promptPay", "verified", "target"], "1234567890123"],
    [["pickupEnabled"], false], [["delivery", "minimumSatang"], 0], [["delivery", "cashOnDelivery"], false], [["loyaltyEnabled"], false],
    [["loyalty", "earnBasis"], "piece"], [["loyalty", "minSubtotalSatang"], 0], [["loyalty", "rewardSatang"], 1], [["loyalty", "expiry"], { kind: "never" }], [["loyalty", "expiry"], { kind: "days", days: 1 }],
    [["map", "minZoom"], 0], [["map", "minZoom"], 19], [["map", "maxZoom"], 22], [["map", "maxZoom"], 3], [["privacy", "contact"], "a".repeat(120)], [["privacy", "contact"], "a"],
  ])("[S-10] %j = %j accepted", (p, v) => { accepts(put(S, p, v)); });
});
