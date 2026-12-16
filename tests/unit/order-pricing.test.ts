import { describe, expect, test } from "vitest";
import type { Cart, LineDraft, LinePrice, Menu, OrderLine, Selection } from "../../src/contracts/index.ts";
import { MAX_LINES } from "../../src/contracts/index.ts";
import { acceptPrices, addLine, computeTotals, fromPrice, isOrderable, priceLine, pruneSelections, repriceCart, setQty } from "../../src/order/index.ts";
import { freeze, itemOf, menuFx, type Path, put, st } from "./support/fixtures.ts";
import { naiveTotals } from "./support/oracle.ts";
import { CART_AB, cartLine, cartOf, draft, DRAFT_A, DRAFT_B, LINE_A, LINE_B, LOW, sel, single } from "./support/orders.ts";
import { pick, seeded } from "./support/random.ts";
import combos from "./tables/price-combos.json";

const M: Menu = freeze(menuFx());
const menuWith = (p: Path, v: unknown): Menu => put(M, p, v) as Menu;
const level = (id: string) => sel("test-group-level", `test-level-${id}`);
const extra = (...ids: string[]) => sel("test-group-extra", ...ids.map((i) => `test-extra-${i}`));
const swap = (id: string) => sel("test-group-swap", `test-swap-${id}`);
const two = (...ids: string[]) => sel("test-group-two", ...ids.map((i) => `test-two-${i}`));
const sizes = (v: string | null, selections: readonly Selection[], qty = 1) => draft("test-item-sizes", v === null ? null : `test-var-${v}`, selections, qty);
const good = (p: LinePrice): OrderLine => {
  expect(p.errors).toEqual([]);
  expect(p.line).not.toBeNull();
  return p.line!;
};
const codes = (p: LinePrice) => [...p.errors].map((e) => `${e.groupId ?? "-"}:${e.code}`).sort();
const refused = (p: LinePrice, ...want: string[]) => {
  expect(codes(p)).toEqual([...want].sort());
  expect(p.line).toBeNull();
};

describe("PR-03 prices", () => {
  // Every row written by hand from the fixture: variant + options = unit; unit x qty = line total.
  test.each<[string, LineDraft, number, number]>([
    ["single, low", single(1), 4500, 4500],
    ["single, mid", draft("test-item-single", "test-var-only", [level("mid")], 2), 4500, 9000],
    ["single, high", draft("test-item-single", "test-var-only", [level("high")], 3), 4800, 14400],
    ["single, low, a", draft("test-item-single", "test-var-only", [LOW, extra("a")]), 5500, 5500],
    ["single, low, b", draft("test-item-single", "test-var-only", [LOW, extra("b")]), 6050, 6050],
    ["single, low, zero", draft("test-item-single", "test-var-only", [LOW, extra("zero")]), 4500, 4500],
    ["single, high, a and b", draft("test-item-single", "test-var-only", [level("high"), extra("a", "b")], 4), 7350, 29400],
    ["single, high, b and zero", draft("test-item-single", "test-var-only", [level("high"), extra("b", "zero")], 99), 6350, 628650],
    ["sizes, s", sizes("s", [LOW]), 4000, 4000],
    ["sizes, m", sizes("m", [LOW]), 5000, 5000],
    ["sizes, l", sizes("l", [LOW]), 6025, 6025],
    ["sizes, l, high", sizes("l", [level("high")], 2), 6325, 12650],
    ["sizes, s, a", sizes("s", [LOW, extra("a")]), 5000, 5000],
    ["sizes, m, b", sizes("m", [LOW, extra("b")], 2), 6550, 13100],
    ["sizes, m, swap one", sizes("m", [LOW, swap("one")]), 7000, 7000],
    ["sizes, m, swap two", sizes("m", [LOW, swap("two")]), 5000, 5000],
    ["sizes, l, swap one", sizes("l", [LOW, swap("one")]), 8025, 8025],
    ["sizes, l, everything", sizes("l", [level("high"), extra("a", "b"), swap("one")], 2), 10875, 21750],
    ["plain", draft("test-item-plain", "test-var-only", [], 7), 2550, 17850],
    ["two, a b", draft("test-item-two", "test-var-only", [LOW, two("a", "b")]), 4200, 4200],
    ["two, a c", draft("test-item-two", "test-var-only", [LOW, two("a", "c")]), 3500, 3500],
    ["two, b c, high", draft("test-item-two", "test-var-only", [level("high"), two("b", "c")], 2), 4000, 8000],
    ["free", draft("test-item-free", "test-var-only", [], 99), 0, 0],
    ["half, live", draft("test-item-half", "test-var-live", []), 4800, 4800],
  ])("[PR-03] %s", (_n, d, unit, total) => {
    const p = priceLine(M, freeze(d));
    const l = good(p);
    expect([p.unitSatang, p.lineTotalSatang, l.unitSatang, l.lineTotalSatang, l.qty]).toEqual([unit, total, unit, total, d.qty]);
  });
  test("[PR-03] the priced line carries the printed names, in menu order, without empty groups", () => {
    const shuffled = sizes("l", [swapEmpty, extra("b", "a"), level("high")], 2);
    expect(good(priceLine(M, shuffled))).toEqual(LINE_A);
    expect(good(priceLine(M, DRAFT_A))).toEqual(LINE_A);
    expect(good(priceLine(M, DRAFT_B))).toEqual(LINE_B);
  });
  const swapEmpty = sel("test-group-swap");
  const letters: Record<string, string[]> = { "": [], a: ["a"], b: ["b"], ab: ["a", "b"] };
  const table = combos as unknown as [string, string, string, number, number, number, number, number, number, number][];
  for (const size of ["s", "m", "l"]) for (const lvl of ["low", "high"]) for (const ex of ["", "a", "b", "ab"]) {
    const rows = table.filter((r) => r[0] === size && r[1] === lvl && r[2] === ex);
    test(`[PR-03] every combination: ${size} / ${lvl} / extra ${ex || "none"}: qty x reward x fee`, () => {
      expect(rows.length).toBe(18);
      for (const [, , , qty, reward, fee, unit, lineTotal, discount, total] of rows) {
        const l = good(priceLine(M, sizes(size, [level(lvl), extra(...letters[ex]!)], qty)));
        expect([l.unitSatang, l.lineTotalSatang]).toEqual([unit, lineTotal]);
        expect(computeTotals([l], st(reward), st(fee))).toEqual({ ok: true, value: { subtotalSatang: lineTotal, discountSatang: discount, feeSatang: fee, totalSatang: total } });
      }
    });
  }
  test("[PR-03] the table has all 432 combinations once", () => {
    expect(new Set(table.map((r) => r.slice(0, 6).join("|"))).size).toBe(432);
    expect(good(priceLine(M, sizes("l", [level("high"), extra("a", "b")], 99))).lineTotalSatang).toBe(878625);
    expect(table).toContainEqual(["l", "high", "ab", 99, 2000, 2550, 8875, 878625, 2000, 879175]);
  });
  test("[PR-03] [PR-16] a tampered seen price never affects the price", () => {
    for (const seen of [0, 1, 8876, 999_999_999_999]) {
      const r = repriceCart(cartOf(cartLine("l1", seen, DRAFT_A)), M)[0]!.result;
      expect(r).toEqual({ kind: "price_changed", priced: LINE_A, was: seen });
    }
  });
});

describe("PR-04 group limits", () => {
  const t = (...ids: string[]) => priceLine(M, draft("test-item-two", "test-var-only", [LOW, two(...ids)]));
  test("[PR-04] min 2 max 2: none, one under", () => { refused(t(), "test-group-two:too_few"); refused(t("a"), "test-group-two:too_few"); });
  test("[PR-04] min 2 max 2: at", () => { good(t("a", "b")); });
  test("[PR-04] min 2 max 2: one over", () => { refused(t("a", "b", "c"), "test-group-two:too_many"); });
  const e = (...ids: string[]) => priceLine(M, draft("test-item-single", "test-var-only", [LOW, extra(...ids)]));
  test("[PR-04] min 0 max 2: 0, 1, 2 allowed, 3 refused", () => {
    good(e()); good(e("a")); good(e("a", "zero"));
    refused(e("a", "b", "zero"), "test-group-extra:too_many");
  });
  test("[PR-04] required single: 0 and 2", () => {
    refused(priceLine(M, draft("test-item-single", "test-var-only", [])), "test-group-level:too_few");
    refused(priceLine(M, draft("test-item-single", "test-var-only", [sel("test-group-level")])), "test-group-level:too_few");
    refused(priceLine(M, draft("test-item-single", "test-var-only", [sel("test-group-level", "test-level-low", "test-level-mid")])), "test-group-level:too_many");
  });
  test("[PR-04] optional single: 2 refused", () => {
    refused(priceLine(M, sizes("m", [LOW, sel("test-group-swap", "test-swap-one", "test-swap-two")])), "test-group-swap:too_many");
  });
  test("[PR-04] a missing group is named, in an item with two required groups", () => {
    refused(priceLine(M, draft("test-item-two", "test-var-only", [])), "test-group-level:too_few", "test-group-two:too_few");
  });
});

describe("PR-05 quantity", () => {
  for (const q of [0, 100, -1, 1.5, NaN, Infinity]) test(`[PR-05] ${q} is bad_qty`, () => {
    const p = priceLine(M, single(q));
    refused(p, "-:bad_qty");
    expect(p.lineTotalSatang).toBeNull();
  });
  test.each([[1, 4500], [2, 9000], [98, 441000], [99, 445500]])("[PR-05] %i", (q, total) => { expect(good(priceLine(M, single(q))).lineTotalSatang).toBe(total); });
});

describe("PR-06 unknown things", () => {
  test.each<[string, LineDraft, string]>([
    ["item", draft("test-item-none", "test-var-only", []), "-:unknown_item"],
    ["item named like a property", draft("constructor", "test-var-only", []), "-:unknown_item"],
    ["no variant chosen", sizes(null, [LOW]), "-:choose_variant"],
    ["variant", draft("test-item-plain", "test-var-none", []), "-:unknown_variant"],
    ["variant of another item", draft("test-item-plain", "test-var-l", []), "-:unknown_variant"],
    ["group", draft("test-item-plain", "test-var-only", [sel("test-group-none", "test-x")]), "test-group-none:unknown_group"],
    ["group of another item", draft("test-item-plain", "test-var-only", [LOW]), "test-group-level:group_not_applicable"],
    ["group of another variant", sizes("s", [LOW, swap("one")]), "test-group-swap:group_not_applicable"],
    ["option", draft("test-item-single", "test-var-only", [LOW, extra("none")]), "test-group-extra:unknown_option"],
    ["option of another group", draft("test-item-single", "test-var-only", [LOW, sel("test-group-extra", "test-swap-one")]), "test-group-extra:unknown_option"],
    ["option twice", draft("test-item-single", "test-var-only", [LOW, extra("a", "a")]), "test-group-extra:duplicate_option"],
  ])("[PR-06] %s", (_n, d, want) => {
    const p = priceLine(M, d);
    refused(p, want);
    expect(p.lineTotalSatang).toBeNull();
  });
});

describe("PR-07 zero and null", () => {
  test("[PR-07] a 0 delta is selectable and adds nothing", () => {
    const l = good(priceLine(M, draft("test-item-single", "test-var-only", [LOW, extra("zero")])));
    expect([l.unitSatang, l.selections.length, l.selections[1]!.options[0]!.deltaSatang]).toEqual([4500, 2, 0]);
  });
  test("[PR-07] a null price is not orderable", () => {
    const p = priceLine(M, sizes("null", [LOW]));
    refused(p, "-:unavailable");
    expect([p.unitSatang, p.lineTotalSatang]).toEqual([null, null]);
    expect(isOrderable(M, itemOf(M, "test-item-null"))).toBe(false);
  });
  test("[PR-07] a null delta is not selectable", () => {
    const p = priceLine(M, draft("test-item-single", "test-var-only", [LOW, extra("null")]));
    refused(p, "test-group-extra:option_unavailable");
    expect(p.lineTotalSatang).toBeNull();
  });
  test("[PR-07] price 0 is a price", () => { expect(isOrderable(M, itemOf(M, "test-item-free"))).toBe(true); });
});

describe("PR-08 unavailable", () => {
  test("[PR-08] item", () => { refused(priceLine(M, draft("test-item-off", "test-var-only", [])), "-:unavailable"); });
  test("[PR-08] variant", () => { refused(priceLine(M, sizes("off", [LOW])), "-:unavailable"); });
  test("[PR-08] option", () => { refused(priceLine(M, draft("test-item-single", "test-var-only", [LOW, extra("off")])), "test-group-extra:option_unavailable"); });
  test("[PR-08] required group with too few selectable options", () => {
    for (const s of [[], [sel("test-group-dead", "test-dead-off")], [sel("test-group-dead", "test-dead-null")]]) {
      const p = priceLine(M, draft("test-item-dead", "test-var-only", s));
      expect(p.line).toBeNull();
      expect(p.errors.length).toBeGreaterThan(0);
    }
  });
  test.each([["single", true], ["sizes", true], ["plain", true], ["two", true], ["free", true], ["off", false], ["null", false], ["dead", false], ["half", true]])(
    "[PR-08] isOrderable(test-item-%s) is %s", (id, want) => { expect(isOrderable(M, itemOf(M, `test-item-${id}`))).toBe(want); });
  test("[PR-08] a required group is short only below min: one of three left, min 2", () => {
    const one = menuWith(["optionGroups", 3, "options", 0, "available"], false);
    expect(isOrderable(one, itemOf(one, "test-item-two"))).toBe(true);
    const none = put(one, ["optionGroups", 3, "options", 1, "deltaSatang"], null) as Menu;
    expect(isOrderable(none, itemOf(none, "test-item-two"))).toBe(false);
  });
});

describe("PR-10 live price", () => {
  test("[PR-10] price so far with a required choice missing", () => {
    const p = priceLine(M, draft("test-item-two", "test-var-only", [two("a")], 3));
    refused(p, "test-group-level:too_few", "test-group-two:too_few");
    expect([p.unitSatang, p.lineTotalSatang]).toEqual([3500, 10500]);
  });
  test("[PR-10] price so far, then complete", () => {
    const p = priceLine(M, sizes("l", [extra("b")], 2));
    expect([p.lineTotalSatang, p.line]).toEqual([15150, null]);
    expect(priceLine(M, sizes("l", [extra("b"), LOW], 2)).line?.lineTotalSatang).toBe(15150);
  });
  test.each<[string, LineDraft]>([
    ["too_few and too_many", draft("test-item-two", "test-var-only", [two("a", "b", "c")])], ["too_few and bad_qty", draft("test-item-single", "test-var-only", [], 100)],
    ["too_few and option_unavailable", draft("test-item-single", "test-var-only", [extra("off")])], ["no variant", sizes(null, [])], ["null price", sizes("null", [])],
    ["unavailable item", draft("test-item-off", "test-var-only", [])],
  ])("[PR-10] no price: %s", (_n, d) => {
    const p = priceLine(M, d);
    expect(p.errors.length).toBeGreaterThan(0);
    expect([p.lineTotalSatang, p.line]).toEqual([null, null]);
  });
  test("[PR-10] several errors are all reported", () => {
    refused(priceLine(M, draft("test-item-two", "test-var-only", [sel("test-group-none", "x"), two("a", "b", "c"), extra("a")], 0)),
      "-:bad_qty", "test-group-none:unknown_group", "test-group-extra:group_not_applicable", "test-group-two:too_many", "test-group-level:too_few");
  });
});

describe("PR-11 order of operations", () => {
  const A = LINE_A, B = LINE_B;                                            // 177.50 + 25.50 = 203.00
  test.each<[string, number, number, number, number]>([
    ["no reward, no fee", 0, 0, 0, 20300], ["reward", 2000, 0, 2000, 18300], ["fee", 0, 3000, 0, 23300], ["reward and fee", 2000, 3000, 2000, 21300],
    ["reward = subtotal", 20300, 0, 20300, 0], ["reward = subtotal, fee stays", 20300, 3000, 20300, 3000], ["reward above subtotal", 99999, 0, 20300, 0],
    ["reward above subtotal never reduces the fee", 99999, 3000, 20300, 3000], ["reward 1 under subtotal", 20299, 0, 20299, 1], ["fee 1 satang", 2000, 1, 2000, 18301],
  ])("[PR-11] %s", (_n, reward, fee, discount, total) => {
    expect(computeTotals([A, B], st(reward), st(fee))).toEqual({ ok: true, value: { subtotalSatang: 20300, discountSatang: discount, feeSatang: fee, totalSatang: total } });
  });
  test("[PR-11] total 0 from a free line", () => {
    const free = good(priceLine(M, draft("test-item-free", "test-var-only", [], 2)));
    expect(computeTotals([free], st(0), st(0))).toEqual({ ok: true, value: { subtotalSatang: 0, discountSatang: 0, feeSatang: 0, totalSatang: 0 } });
  });
});

describe("PR-12 overflow", () => {
  const MAX = 999_999_999_999;
  test("[PR-12] unit", () => {
    const m = menuWith(["items", 0, "variants", 0, "priceSatang"], MAX);
    expect(good(priceLine(m, single(1))).lineTotalSatang).toBe(MAX);
    const p = priceLine(m, draft("test-item-single", "test-var-only", [level("high")]));
    expect(p.errors.map((e) => e.code)).toEqual(["overflow"]);
    expect([p.line, p.lineTotalSatang]).toEqual([null, null]);
  });
  test("[PR-12] line total", () => {
    const m = menuWith(["items", 0, "variants", 0, "priceSatang"], MAX);
    const p = priceLine(m, single(2));
    expect(p.errors.map((e) => e.code)).toEqual(["overflow"]);
    expect([p.line, p.lineTotalSatang]).toEqual([null, null]);
  });
  const big = (n: number): OrderLine => ({ ...LINE_B, unitSatang: st(n), lineTotalSatang: st(n) });
  test("[PR-12] subtotal", () => {
    expect(computeTotals([big(MAX - 1), big(1)], st(0), st(0)).ok).toBe(true);
    expect(computeTotals([big(MAX), big(1)], st(0), st(0))).toEqual({ ok: false, error: "overflow" });
    expect(computeTotals([big(MAX), big(1)], st(MAX), st(0))).toEqual({ ok: false, error: "overflow" });
  });
  test("[PR-12] total", () => {
    expect(computeTotals([big(MAX)], st(0), st(1))).toEqual({ ok: false, error: "overflow" });
    expect(computeTotals([big(MAX)], st(1), st(1))).toEqual({ ok: true, value: { subtotalSatang: MAX, discountSatang: 1, feeSatang: 1, totalSatang: MAX } });
  });
});

describe("PR-13 seeded carts", () => {
  test("[PR-13] 1,000 carts equal a naive BigInt implementation", () => {
    const r = seeded(13);
    const subset = (xs: string[], min: number, max: number) => {
      const out = new Set<string>();
      const n = min + Math.floor(r() * (max - min + 1));
      while (out.size < n) out.add(pick(r, xs));
      return [...out];
    };
    for (let n = 0; n < 1000; n++) {
      const drafts: LineDraft[] = [];
      for (let k = 1 + Math.floor(r() * 6); k > 0; k--) {
        const lv = level(pick(r, ["low", "mid", "high"]));
        const ex = extra(...subset(["a", "b", "zero"], 0, 2));
        const q = 1 + Math.floor(r() * 99);
        const v = pick(r, ["s", "m", "l"]);
        drafts.push(pick(r, [
          draft("test-item-single", "test-var-only", [ex, lv], q),
          sizes(v, v === "s" ? [lv, ex] : [lv, ex, swap(pick(r, ["one", "two"]))], q),
          draft("test-item-plain", "test-var-only", [], q),
          draft("test-item-two", "test-var-only", [two(...subset(["a", "b", "c"], 2, 2)), lv], q),
          draft("test-item-free", "test-var-only", [], q),
        ]));
      }
      const reward = pick(r, [0, 0, 1, 2000, 123456, 99_999_999]);
      const fee = pick(r, [0, 0, 1, 2550, 4000]);
      const want = naiveTotals(M, drafts, reward, fee);
      const lines = drafts.map((d) => good(priceLine(M, d)));
      expect(lines.map((l) => l.lineTotalSatang)).toEqual(want.lines);
      expect(computeTotals(lines, st(reward), st(fee))).toEqual({ ok: true, value: { subtotalSatang: want.subtotal, discountSatang: want.discount, feeSatang: want.fee, totalSatang: want.total } });
    }
  });
});

describe("PR-14 pruneSelections and fromPrice", () => {
  test("[PR-14] changing to a variant without the group drops it, and reprices", () => {
    const pruned = pruneSelections(M, sizes("s", [LOW, extra("a"), swap("one")], 2));
    expect(pruned).toEqual(sizes("s", [LOW, extra("a")], 2));
    expect(good(priceLine(M, pruned)).lineTotalSatang).toBe(10000);
  });
  test("[PR-14] what still applies is kept", () => {
    const d = sizes("m", [LOW, extra("a", "b"), swap("one")], 2);
    expect(pruneSelections(M, d)).toEqual(d);
  });
  test("[PR-14] unknown groups and options are dropped, others stay", () => {
    expect(pruneSelections(M, sizes("m", [LOW, sel("test-group-none", "x"), extra("a", "none")]))).toEqual(sizes("m", [LOW, extra("a")]));
  });
  test("[PR-14] the input is not mutated", () => {
    const d = freeze(sizes("s", [LOW, swap("one")]));
    expect(pruneSelections(M, d)).not.toBe(d);
  });
  test.each<[string, number | null]>([["single", 4500], ["sizes", 4000], ["plain", 2550], ["two", 3500], ["free", 0], ["off", null], ["null", null], ["dead", null], ["half", 4800]])(
    "[PR-14] fromPrice(test-item-%s) is %s", (id, want) => { expect(fromPrice(M, itemOf(M, `test-item-${id}`))).toBe(want); });
  test("[PR-14] fromPrice adds the cheapest selectable required options", () => {
    let m = menuWith(["optionGroups", 0, "options", 0, "available"], false);         // low gone
    m = put(m, ["optionGroups", 0, "options", 1, "deltaSatang"], null) as Menu;        // mid unknown: only high (+3.00)
    expect(fromPrice(m, itemOf(m, "test-item-single"))).toBe(4800);
    expect(fromPrice(m, itemOf(m, "test-item-two"))).toBe(3800);
  });
  // CONTRACTS 0.8 k and 0.13 e. Each variant has its own required group. Deltas: dear 30, 20, (10 unavailable), (unknown); cheap 15, 5; dead: nothing to choose.
  const O = (id: string, deltaSatang: number | null, available = true) => ({ id, label: { th: "ZZFIX ก", en: "ZZFIX O" }, description: null, deltaSatang, available });
  const G = (id: string, min: number, ...options: ReturnType<typeof O>[]) => ({ id, label: { th: "ZZFIX ก", en: "ZZFIX G" }, selection: min > 1 ? "multi" : "single", min, max: Math.max(min, 1), options });
  type V = [id: string, priceSatang: number | null, available: boolean, ...groups: string[]];
  const menuOf = (variants: readonly V[], available = true): Menu => freeze({
    ...M,
    optionGroups: [G("test-dear", 1, O("test-o1", 3000), O("test-o2", 2000), O("test-o3", 1000, false), O("test-o4", null)), G("test-cheap", 1, O("test-o1", 1500), O("test-o2", 500)), G("test-pair", 2, O("test-o1", 900), O("test-o2", 100), O("test-o3", 400)),
      G("test-extra", 0, O("test-o1", 0)), G("test-dead", 1, O("test-o1", 0, false), O("test-o2", null))],
    items: [{ id: "test-item-from", categoryId: "test-cat-main", name: { th: "ZZFIX ก", en: "ZZFIX From" }, description: null, available,
      variants: variants.map(([id, priceSatang, on]) => ({ id, label: { th: `ZZFIX ก ${id}`, en: `ZZFIX ${id}` }, priceSatang, available: on })),
      optionGroups: ["test-dear", "test-cheap", "test-pair", "test-extra", "test-dead"].map((groupId) => ({ groupId, variantIds: variants.filter((v) => v.slice(3).includes(groupId)).map((v) => v[0]) })).filter((b) => b.variantIds.length > 0) }],
  } as unknown as Menu);
  const SMALL: V = ["test-v-small", 4000, true, "test-dear"], LARGE: V = ["test-v-large", 5000, true, "test-cheap"];
  const OFF_V: V = ["test-v-off", 100, false], NULL_V: V = ["test-v-null", null, true], DEAD_V: V = ["test-v-dead", 200, true, "test-dead"];
  /** Every order the menu allows, priced by priceLine: the lowest price a customer can really get. */
  const cheapest = (m: Menu): number | null => {
    let low: number | null = null;
    for (const v of m.items[0]!.variants) {
      let picks: Selection[][] = [[]];
      for (const b of m.items[0]!.optionGroups) {
        const options = m.optionGroups.find((g) => g.id === b.groupId)!.options.map((o) => o.id);
        const sets = options.reduce<string[][]>((all, o) => [...all, ...all.map((x) => [...x, o])], [[]]);
        picks = picks.flatMap((p) => sets.map((x) => [...p, sel(b.groupId, ...x)]));
      }
      for (const p of picks) { const { line } = priceLine(m, draft("test-item-from", v.id, p)); if (line && (low === null || line.unitSatang < low)) low = line.unitSatang; }
    }
    return low;
  };
  test.each<[string, V[], number | null]>([
    ["a dearer variant with a cheap required group beats the cheapest one with a dear group", [SMALL, LARGE], 5500], ["the same, dearer variant first", [LARGE, SMALL], 5500],
    ["the cheapest variant alone", [SMALL], 6000], ["the dearer variant alone", [LARGE], 5500],
    ["unavailable and null-price variants are ignored", [OFF_V, NULL_V, SMALL, LARGE], 5500], ["a variant whose group cannot be filled is ignored", [DEAD_V, SMALL, LARGE], 5500], ["all three ignored, last in the list", [LARGE, SMALL, DEAD_V, NULL_V, OFF_V], 5500],
    ["the dearer variant unavailable", [SMALL, ["test-v-large", 5000, false, "test-cheap"]], 6000], ["the dearer variant without a price", [SMALL, ["test-v-large", null, true, "test-cheap"]], 6000],
    ["the cheapest still wins when its choices are cheap enough", [["test-v-small", 3400, true, "test-dear"], LARGE], 5400], ["two required options: the two cheapest", [SMALL, ["test-v-pair", 4900, true, "test-pair"]], 5400],
    ["two groups on one variant", [["test-v-small", 1000, true, "test-dear", "test-cheap", "test-pair"], LARGE], 4000], ["an optional group adds nothing", [SMALL, ["test-v-large", 5000, true, "test-cheap", "test-extra"]], 5500],
    ["the dearest variant wins among three", [SMALL, ["test-v-mid", 4500, true, "test-cheap", "test-pair"], ["test-v-top", 4900, true]], 4900], ["equal totals", [SMALL, ["test-v-large", 5500, true, "test-cheap"]], 6000],
    ["only variants that cannot be ordered", [OFF_V, NULL_V, DEAD_V], null],
  ])("[PR-14] fromPrice: %s", (_n, variants, want) => {
    const m = menuOf(variants);
    expect(cheapest(m), "the row itself, by brute force through priceLine").toBe(want);
    expect(fromPrice(m, m.items[0]!)).toBe(want);
  });
  test("[PR-14] fromPrice: an unavailable item has no price, whatever its variants", () => { const m = menuOf([SMALL, LARGE], false); expect(fromPrice(m, m.items[0]!)).toBeNull(); });
});

describe("PR-15 price changes", () => {
  const up = menuWith(["items", 1, "variants", 2, "priceSatang"], 6525);               // L: +5.00 each
  const down = menuWith(["items", 1, "variants", 2, "priceSatang"], 6000);             // L: -0.25 each
  const gone = { ...M, items: M.items.filter((i) => i.id !== "test-item-sizes") };
  const A = (unit: number, total: number): OrderLine => ({ ...LINE_A, unitSatang: st(unit), lineTotalSatang: st(total) });
  const cart: Cart = freeze(CART_AB);
  test("[PR-15] unchanged", () => {
    expect(repriceCart(cart, M)).toEqual([{ line: cart.lines[0], result: { kind: "ok", priced: LINE_A } }, { line: cart.lines[1], result: { kind: "ok", priced: LINE_B } }]);
  });
  test.each<[string, Menu, number, number]>([["up", up, 9375, 18750], ["down", down, 8850, 17700]])("[PR-15] %s: reported with old and new, nothing changes until accepted", (_n, m, unit, total) => {
    expect(repriceCart(cart, m)[0]).toEqual({ line: cart.lines[0], result: { kind: "price_changed", priced: A(unit, total), was: 8875 } });
    expect(repriceCart(cart, m)[1]!.result.kind).toBe("ok");
    expect(repriceCart(cart, m)[0]!.line.seenUnitSatang).toBe(8875);
    const accepted = acceptPrices(cart, m);
    expect(accepted).toEqual({ lines: [{ ...cart.lines[0], seenUnitSatang: unit }, cart.lines[1]] });
    expect(repriceCart(accepted, m).map((l) => l.result.kind)).toEqual(["ok", "ok"]);
  });
  test("[PR-15] item removed: invalid, kept until accepted, then dropped", () => {
    expect(repriceCart(cart, gone)[0]).toEqual({ line: cart.lines[0], result: { kind: "invalid", errors: [{ groupId: null, code: "unknown_item" }] } });
    expect(acceptPrices(cart, gone)).toEqual({ lines: [cart.lines[1]] });
  });
  test("[PR-15] option sold out, variant unpriced", () => {
    const o = menuWith(["optionGroups", 1, "options", 0, "available"], false);
    expect(repriceCart(cart, o)[0]!.result).toEqual({ kind: "invalid", errors: [{ groupId: "test-group-extra", code: "option_unavailable" }] });
    const v = menuWith(["items", 1, "variants", 2, "priceSatang"], null);
    expect(repriceCart(cart, v)[0]!.result).toEqual({ kind: "invalid", errors: [{ groupId: null, code: "unavailable" }] });
  });
  test("[PR-15] empty cart", () => {
    expect(repriceCart({ lines: [] }, M)).toEqual([]);
    expect(acceptPrices({ lines: [] }, M)).toEqual({ lines: [] });
  });
});

describe("PR-17 cart", () => {
  const add = (c: Cart, d: LineDraft, id: string) => addLine(c, M, d, id);
  const value = (r: ReturnType<typeof addLine>): Cart => { expect(r.ok).toBe(true); return r.ok ? r.value : { lines: [] }; };
  const empty: Cart = freeze({ lines: [] });
  test("[PR-17] the first line", () => {
    expect(add(empty, single(2), "l1")).toEqual({ ok: true, value: { lines: [{ lineId: "l1", itemId: "test-item-single", variantId: "test-var-only", selections: [LOW], qty: 2, seenUnitSatang: 4500 }] } });
  });
  test("[PR-17] identical lines merge and keep the first id, whatever order the choices came in", () => {
    const c = freeze(value(add(empty, sizes("l", [level("high"), extra("a", "b")], 2), "l1")));
    expect(add(c, sizes("l", [sel("test-group-swap"), extra("b", "a"), level("high")], 3), "l2")).toEqual({ ok: true, value: { lines: [cartLine("l1", 8875, { ...DRAFT_A, qty: 5 })] } });
  });
  test.each<[string, LineDraft]>([
    ["other variant", sizes("m", [LOW])], ["other option", sizes("l", [level("mid")])], ["more options", sizes("l", [LOW, extra("zero")])], ["other item", single()],
  ])("[PR-17] not merged: %s", (_n, d) => {
    const c = value(add(empty, sizes("l", [LOW]), "l1"));
    expect(value(add(c, d, "l2")).lines.map((l) => [l.lineId, l.qty])).toEqual([["l1", 1], ["l2", 1]]);
  });
  test("[PR-17] not merged with a line seen at another price", () => {
    const c = cartOf(cartLine("l1", 4400, single()));
    expect(value(add(c, single(), "l2")).lines.map((l) => [l.lineId, l.seenUnitSatang])).toEqual([["l1", 4400], ["l2", 4500]]);
  });
  test("[PR-17] merge to 99, and to 100", () => {
    const c = freeze(value(add(empty, single(98), "l1")));
    expect(value(add(c, single(1), "l2")).lines[0]!.qty).toBe(99);
    expect(add(c, single(2), "l2")).toEqual({ ok: false, error: [{ groupId: null, code: "bad_qty" }] });
    expect(c.lines[0]!.qty).toBe(98);
  });
  const many = (n: number): Cart => freeze({ lines: Array.from({ length: n }, (_x, i) => cartLine(`l${i}`, 100 + i, single())) });
  test("[PR-17] 30 lines, the 31st is cart_full, a merge still works", () => {
    expect(MAX_LINES).toBe(30);
    expect(value(add(many(29), single(), "new")).lines.length).toBe(30);
    expect(add(many(30), single(), "new")).toEqual({ ok: false, error: "cart_full" });
    const full: Cart = { lines: [...many(29).lines, cartLine("same", 4500, single(4))] };
    expect(value(add(full, single(1), "new")).lines[29]!.qty).toBe(5);
  });
  test.each<[string, LineDraft, object[]]>([
    ["incomplete", draft("test-item-single", "test-var-only", []), [{ groupId: "test-group-level", code: "too_few" }]], ["bad qty", single(100), [{ groupId: null, code: "bad_qty" }]],
    ["no variant", sizes(null, [LOW]), [{ groupId: null, code: "choose_variant" }]], ["unknown", draft("test-item-none", "x", []), [{ groupId: null, code: "unknown_item" }]],
  ])("[PR-17] refused with priceLine's errors: %s", (_n, d, errors) => { expect(add(empty, d, "l1")).toEqual({ ok: false, error: errors }); });
  test("[PR-17] addLine does not mutate or freeze the cart", () => {
    const c: Cart = { lines: [cartLine("l1", 4500, single())] };
    const before = JSON.stringify(c);
    value(add(c, single(), "l2")); value(add(c, sizes("m", [LOW]), "l3"));
    expect(JSON.stringify(c)).toBe(before);
    value(add(freeze(structuredClone(c)), single(), "l2"));
  });
  test("[PR-17] setQty", () => {
    const c = freeze(CART_AB);
    expect(setQty(c, "l1", 99)).toEqual({ ok: true, value: { lines: [{ ...c.lines[0], qty: 99 }, c.lines[1]] } });
    expect(setQty(c, "l1", 1)).toEqual({ ok: true, value: { lines: [{ ...c.lines[0], qty: 1 }, c.lines[1]] } });
    expect(setQty(c, "l1", 0)).toEqual({ ok: true, value: { lines: [c.lines[1]] } });
    expect(setQty(c, "l9", 1)).toEqual({ ok: false, error: "unknown_line" });
    for (const q of [100, -1, 1.5, NaN, Infinity]) expect(setQty(c, "l1", q)).toEqual({ ok: false, error: "bad_qty" });
  });
});
