import { describe, expect, test } from "vitest";
import { validateMenu, validateShop, validateStrings } from "../../src/core/index.ts";
import stringsEn from "../fixtures/strings/strings.en.json";
import stringsTh from "../fixtures/strings/strings.th.json";
import { at, drop, expectIssue, expectIssueExactly, issuesOf, keyPaths, type Path, put, rawMenu, rawProdMenu, rawShop } from "./support/fixtures.ts";

const M = rawMenu();
const SHOP = rawShop();
const bil = (th: string, en: string) => ({ th, en });
const rejects = (doc: unknown, path: Path, ...codes: string[]) => expectIssue(validateMenu(doc, "test"), "menu", path, codes);
const accepts = (doc: unknown) => expect(validateMenu(doc, "test")).toEqual({ ok: true, value: doc });

describe("S-01 fixtures validate", () => {
  test("[S-01] menu.json", () => { accepts(M); });
  test("[S-01] shop.json", () => { expect(validateShop(SHOP, "test")).toEqual({ ok: true, value: SHOP }); });
  test("[S-01] strings", () => { expect(validateStrings(stringsTh, stringsEn)).toEqual({ ok: true, value: { th: stringsTh, en: stringsEn } }); });
  test("[S-01] the menu with test- ids renamed, under the production profile", () => {
    expect(validateMenu(rawProdMenu(), "production")).toEqual({ ok: true, value: rawProdMenu() });
  });
  test("[S-01] an empty draft menu, under the production profile", () => {
    const empty = { schemaVersion: 1, ownerApprovedOn: null, categories: [], optionGroups: [], items: [] };
    expect(validateMenu(empty, "production")).toEqual({ ok: true, value: empty });
  });
  test("[S-01] validators do not mutate and do not throw on junk", () => {
    const before = JSON.stringify(M);
    validateMenu(M, "test");
    expect(JSON.stringify(M)).toBe(before);
    for (const junk of [undefined, null, 0, "", "x", true, [], {}, () => 1]) {
      expect(issuesOf(validateMenu(junk, "test"))[0]!.code).toBe("shape");
      expect(issuesOf(validateShop(junk, "test")).length).toBeGreaterThan(0);
    }
  });
});

describe("S-02 and S-03 shape", () => {
  // S-02 is merged into S-03 (plan-review, round 2): one table, every key of the fixture removed in turn.
  for (const p of keyPaths(M)) {
    test(`[S-03] [S-02] menu key removed: ${p.join(".")}`, () => { expectIssueExactly(validateMenu(drop(M, p), "test"), "menu", p, "shape"); });
  }
  for (const p of keyPaths(SHOP)) {
    test(`[S-03] [S-02] shop key removed: ${p.join(".")}`, () => { expectIssue(validateShop(drop(SHOP, p), "test"), "shop", p, null); });
  }
  const unknownAt: Path[] = [[], ["categories", 0], ["optionGroups", 0], ["optionGroups", 0, "options", 0], ["items", 0], ["items", 0, "variants", 0], ["items", 0, "optionGroups", 0], ["items", 0, "name"]];
  for (const where of unknownAt) for (const key of ["image", "rating", "review", "badge"]) {
    test(`[S-03] unknown menu key ${[...where, key].join(".")}`, () => {
      rejects(put(M, [...where, key], "ZZFIX"), [...where, key], "shape");
    });
  }
  const shopAt: Path[] = [[], ["name"], ["location"], ["hours"], ["hours", "weekly"], ["hours", "weekly", "tue", 0], ["hours", "special", 0], ["promptPay"], ["promptPay", "verified"], ["delivery"], ["delivery", "fee"], ["delivery", "fee", "tiers", 0], ["loyalty"], ["loyalty", "expiry"], ["map"], ["map", "attribution", 0], ["privacy"]];
  for (const where of shopAt) {
    test(`[S-03] unknown shop key ${[...where, "review"].join(".")}`, () => {
      expectIssue(validateShop(put(SHOP, [...where, "review"], "ZZFIX"), "test"), "shop", [...where, "review"], null);
    });
  }
  test.each<[string, Path, unknown]>([
    ["schemaVersion 2", ["schemaVersion"], 2], ["schemaVersion text", ["schemaVersion"], "1"],
    ["categories object", ["categories"], {}], ["items null", ["items"], null], ["optionGroups text", ["optionGroups"], "x"],
    ["id number", ["items", 0, "id"], 1], ["name text", ["items", 0, "name"], "ZZFIX"], ["name.th number", ["items", 0, "name", "th"], 1],
    ["name null", ["items", 0, "name"], null], ["available text", ["items", 0, "available"], "yes"], ["available null", ["items", 0, "variants", 0, "available"], null],
    ["selection other", ["optionGroups", 0, "selection"], "many"], ["option null", ["optionGroups", 0, "options", 0], null],
    ["variantIds text", ["items", 1, "optionGroups", 2, "variantIds"], "test-var-m"], ["ownerApprovedOn number", ["ownerApprovedOn"], 20260102],
    ["description text", ["items", 0, "description"], "ZZFIX"], ["option label null", ["optionGroups", 0, "options", 0, "label"], null],
    ["group label null", ["optionGroups", 0, "label"], null], ["category name null", ["categories", 0, "name"], null],
  ])("[S-03] wrong type: %s", (_n, p, v) => { rejects(put(M, p, v), p, "shape"); });
  test("[S-03] every defect is reported, not only the first", () => {
    const two = put(put(M, ["items", 0, "name", "th"], ""), ["items", 2, "variants", 0, "priceSatang"], -1);
    const r = validateMenu(two, "test");
    expectIssue(r, "menu", ["items", 0, "name"], ["missing_language"]);
    expectIssue(r, "menu", ["items", 2, "variants", 0, "priceSatang"], ["bad_money"]);
  });
});

describe("S-04 money", () => {
  const price: Path = ["items", 2, "variants", 0, "priceSatang"];
  const delta: Path = ["optionGroups", 0, "options", 0, "deltaSatang"];
  for (const [what, p] of [["price", price], ["delta", delta]] as const) {
    for (const v of [null, 0, 1, 999_999_999_999]) test(`[S-04] ${what} ${v} accepted as is`, () => { accepts(put(M, p, v)); });
    for (const v of [-1, -100, 0.5, 4500.01, NaN, Infinity, -Infinity, 1_000_000_000_000]) {
      test(`[S-04] ${what} ${v} is bad_money`, () => { rejects(put(M, p, v), p, "bad_money"); });
    }
    // 2.1 lets a string be "wrong type" (shape) or "fails toSatang" (bad_money): either is accepted.
    for (const v of ["4500", "", true, [], {}]) {
      test(`[S-04] ${what} ${JSON.stringify(v)} rejected`, () => { rejects(put(M, p, v), p, "bad_money", "shape"); });
    }
  }
});

describe("S-05 ids", () => {
  const ids: Path[] = [["categories", 1, "id"], ["optionGroups", 4, "id"], ["optionGroups", 0, "options", 1, "id"], ["items", 2, "id"], ["items", 2, "variants", 0, "id"]];
  const malformed = ["", "test", "test-Upper", "test--double", "-test-x", "test-x-", "test_x", "test x", "test-ก", "test-x\n", `test-${"a".repeat(44)}`];
  for (const p of ids) for (const v of malformed.filter((x) => x !== "test")) {
    test(`[S-05] ${p.join(".")} = ${JSON.stringify(v)} is bad_id`, () => { rejects(put(M, p, v), p, "bad_id"); });
  }
  test("[S-05] an id of 48 characters is accepted", () => {
    accepts(put(M, ["items", 2, "id"], `test-${"a".repeat(43)}`));
  });
  test.each<[string, Path, string]>([
    ["category", ["categories", 1, "id"], "test-cat-main"], ["group", ["optionGroups", 4, "id"], "test-group-level"],
    ["item", ["items", 2, "id"], "test-item-single"], ["variant in an item", ["items", 1, "variants", 1, "id"], "test-var-s"],
    ["option in a group", ["optionGroups", 0, "options", 1, "id"], "test-level-low"],
  ])("[S-05] duplicate %s id", (_n, p, v) => { rejects(put(M, p, v), p.slice(0, -2), "duplicate_id"); });
  test("[S-05] the same option id in two groups is accepted", () => {
    accepts(put(M, ["optionGroups", 1, "options", 0, "id"], "test-level-low"));
  });
  test.each<[string, Path, unknown, string]>([
    ["unknown category", ["items", 2, "categoryId"], "test-cat-none", "unknown_ref"],
    ["unknown group", ["items", 0, "optionGroups", 0, "groupId"], "test-group-none", "unknown_ref"],
    ["unknown variant", ["items", 1, "optionGroups", 2, "variantIds"], ["test-var-m", "test-var-none"], "unknown_ref"],
    ["variant of another item", ["items", 1, "optionGroups", 2, "variantIds"], ["test-var-only"], "unknown_ref"],
    ["group bound twice", ["items", 0, "optionGroups", 1, "groupId"], "test-group-level", "duplicate_ref"],
    ["repeated variantIds", ["items", 1, "optionGroups", 2, "variantIds"], ["test-var-m", "test-var-m"], "duplicate_ref"],
    ["empty variantIds", ["items", 1, "optionGroups", 2, "variantIds"], [], "duplicate_ref"],
  ])("[S-05] %s", (_n, p, v, code) => { rejects(put(M, p, v), p.slice(0, 4), code); });
});

describe("S-06 groups and variants", () => {
  const g = (i: number, patch: object): unknown => put(M, ["optionGroups", i], { ...(at(M, ["optionGroups", i]) as object), ...patch });
  test.each<[string, number, object]>([
    ["min above max", 1, { min: 2, max: 1 }], ["min negative", 1, { min: -1 }], ["min fraction", 1, { min: 0.5 }], ["max fraction", 1, { max: 1.5 }],
    ["max above options", 1, { max: 6 }], ["max 0", 1, { min: 0, max: 0 }], ["single with max 2", 0, { max: 2 }], ["single with min 2", 0, { min: 2 }],
    ["max NaN", 1, { max: NaN }],
  ])("[S-06] %s is bad_min_max", (_n, i, patch) => { rejects(g(i, patch), ["optionGroups", i], "bad_min_max"); });
  test.each<[string, number, object]>([
    ["optional single", 0, { min: 0 }], ["multi max = number of options", 1, { max: 5 }], ["multi min = max = 1", 1, { min: 1, max: 1 }],
  ])("[S-06] %s accepted", (_n, i, patch) => { accepts(g(i, patch)); });
  test("[S-06] a group with no options is empty", () => { rejects(g(4, { options: [] }), ["optionGroups", 4], "empty"); });
  test("[S-06] a category with no items is empty", () => {
    const cats = [...(at(M, ["categories"]) as unknown[]), { id: "test-cat-none", name: bil("ZZFIX ว่าง", "ZZFIX Empty") }];
    rejects(put(M, ["categories"], cats), ["categories", 2], "empty");
  });
  const variants = (n: number) => Array.from({ length: n }, (_x, i) => ({ id: `test-v${i}`, label: bil(`ZZFIX ก${i}`, `ZZFIX V${i}`), priceSatang: 100, available: true }));
  const withVariants = (n: number) => put(M, ["items", 2, "variants"], variants(n));
  for (const n of [0, 13]) test(`[S-06] ${n} variants is shape`, () => { rejects(withVariants(n), ["items", 2, "variants"], "shape"); });
  for (const n of [1, 12]) test(`[S-06] ${n} variants accepted`, () => { accepts(withVariants(n)); });
  test("[S-06] two variants, one unlabelled, is label_required", () => {
    rejects(put(M, ["items", 1, "variants", 0, "label"], null), ["items", 1, "variants"], "label_required");
  });
  test("[S-06] one labelled variant accepted", () => { accepts(put(M, ["items", 2, "variants", 0, "label"], bil("ZZFIX ก", "ZZFIX A"))); });
  test.each<[unknown]>([["2026-02-30"], ["2026-13-01"], ["2026-00-10"], ["2026-01-00"], ["2027-02-29"], ["2026-1-2"], ["26-01-02"], ["2026/01/02"], ["2026-01-02T00:00:00Z"], [""], [" 2026-01-02"]])(
    "[S-06] ownerApprovedOn %j is bad_date", (v) => { rejects(put(M, ["ownerApprovedOn"], v), ["ownerApprovedOn"], "bad_date"); });
  test.each<[unknown]>([[null], ["2028-02-29"], ["2026-12-31"], ["2026-01-01"]])(
    "[S-06] ownerApprovedOn %j accepted", (v) => { accepts(put(M, ["ownerApprovedOn"], v)); });
});

describe("S-07 text", () => {
  const places: [string, Path, number][] = [
    ["category name", ["categories", 0, "name"], 80], ["group label", ["optionGroups", 0, "label"], 80],
    ["option label", ["optionGroups", 0, "options", 0, "label"], 80], ["option description", ["optionGroups", 0, "options", 1, "description"], 300],
    ["item name", ["items", 0, "name"], 80], ["item description", ["items", 0, "description"], 300], ["variant label", ["items", 1, "variants", 0, "label"], 80],
  ];
  for (const [what, p, cap] of places) for (const lang of ["th", "en"] as const) {
    const q: Path = [...p, lang];
    for (const v of ["", " ", "\t\n", " "]) {
      test(`[S-07] ${what}.${lang} = ${JSON.stringify(v)} is missing_language`, () => { rejects(put(M, q, v), q, "missing_language"); });
    }
    test.each<[string, string]>([
      ["leading space", " ZZFIX"], ["trailing space", "ZZFIX "], ["NUL", "ZZ\u0000FIX"], ["newline", "ZZ\nFIX"], ["tab", "ZZ\tFIX"], ["DEL", "ZZ\u007fFIX"], ["C1", "ZZ\u0085FIX"],
      ["bidi override", "ZZ‮FIX"], ["zero width space", "ZZ​FIX"], ["soft hyphen", "ZZ­FIX"], ["BOM", "ZZ﻿FIX"],
      ["line separator", "ZZ FIX"], ["paragraph separator", "ZZ FIX"], ["not NFC", "ZZFIX é"], ["over cap", "a".repeat(cap + 1)],
    ])(`[S-07] ${what}.${lang}: %s is bad_text`, (_n, v) => { rejects(put(M, q, v), q, "bad_text"); });
    test(`[S-07] ${what}.${lang}: exactly ${cap} characters accepted`, () => { accepts(put(M, q, "a".repeat(cap))); });
    test(`[S-07] ${what}.${lang}: composed accent and Thai accepted`, () => { accepts(put(M, q, "ZZFIX é น้ำชา")); });
  }
});

describe("S-11 test- ids", () => {
  const P = rawProdMenu();
  test("[S-11] the fixture is rejected in production at every category, item and group", () => {
    const r = validateMenu(M, "production");
    for (const p of [["categories", 0], ["categories", 1], ["optionGroups", 0], ["optionGroups", 4], ["items", 0], ["items", 8]] as Path[]) {
      expectIssue(r, "menu", p, ["test_data"]);
    }
  });
  test.each<[string, Path]>([["category", ["categories", 0]], ["group", ["optionGroups", 0]], ["item", ["items", 0]]])(
    "[S-11] one test- %s id is rejected in production", (_n, p) => {
      const old = at(P, [...p, "id"]) as string;
      const doc: unknown = JSON.parse(JSON.stringify(P).replaceAll(`"${old}"`, `"test-x"`));
      expectIssue(validateMenu(doc, "production"), "menu", p, ["test_data"]);
      expect(issuesOf(validateMenu(doc, "production")).every((i) => i.code === "test_data")).toBe(true);
    });
  test.each<[string, Path]>([["category", ["categories", 0]], ["group", ["optionGroups", 0]], ["item", ["items", 0]]])(
    "[S-11] one other %s id is rejected in test", (_n, p) => {
      const old = at(M, [...p, "id"]) as string;
      const doc: unknown = JSON.parse(JSON.stringify(M).replaceAll(`"${old}"`, `"real-x"`));
      expectIssue(validateMenu(doc, "test"), "menu", p, ["test_data"]);
    });
  test("[S-11] an id that only contains test- is not test data", () => {
    const doc: unknown = JSON.parse(JSON.stringify(P).replaceAll(`"prod-item-plain"`, `"latest-item"`));
    expect(validateMenu(doc, "production")).toEqual({ ok: true, value: doc });
  });
  test("[S-11] test PromptPay ids are not the validator's business (CONTRACTS 3.2)", () => {
    expect(validateShop(SHOP, "production")).toEqual({ ok: true, value: SHOP });
  });
});

describe("S-07 strings files", () => {
  const th = stringsTh as Record<string, string>, en = stringsEn as Record<string, string>;
  // 2.1's code table does not cover strings, so only the file and the key are asserted.
  test.each<[string, unknown, unknown, string]>([
    ["key missing in en", th, drop(en, ["test-plain"]), "test-plain"], ["key missing in th", drop(th, ["test-plain"]), en, "test-plain"],
    ["empty", th, { ...en, "test-plain": "" }, "test-plain"], ["blank", { ...th, "test-plain": "  " }, en, "test-plain"],
    ["untrimmed", th, { ...en, "test-plain": "ZZFIX " }, "test-plain"], ["two lines", th, { ...en, "test-plain": "ZZ\nFIX" }, "test-plain"],
    ["not NFC", th, { ...en, "test-plain": "é" }, "test-plain"], ["not text", th, { ...en, "test-plain": 1 }, "test-plain"],
    ["placeholder missing", { ...th, "test-one": "ZZFIX หนึ่ง" }, en, "test-one"], ["placeholder extra", th, { ...en, "test-plain": "ZZFIX {x}" }, "test-plain"],
    ["placeholder renamed", th, { ...en, "test-one": "ZZFIX {nam}" }, "test-one"],
  ])("[S-07] strings: %s", (_n, t, e, key) => {
    expect(issuesOf(validateStrings(t, e)).filter((i) => i.file === "strings" && i.path.includes(key))).not.toEqual([]);
  });
  test.each<[unknown]>([[null], [[]], ["x"], [1], [undefined]])("[S-07] strings file %j rejected", (bad) => {
    expect(issuesOf(validateStrings(bad, en))[0]!.file).toBe("strings");
    expect(issuesOf(validateStrings(th, bad))[0]!.file).toBe("strings");
  });
});
