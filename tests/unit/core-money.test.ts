import { describe, expect, test } from "vitest";
import { MAX_QTY, MAX_SATANG } from "../../src/contracts/index.ts";
import { addSatang, formatBaht, formatPlain, meetsMinimum, mulSatang, subSatang, toSatang } from "../../src/core/index.ts";
import { st } from "./support/fixtures.ts";

const ok = (value: number) => ({ ok: true, value });
const bad = (error: string) => ({ ok: false, error });

describe("MO-01 arithmetic", () => {
  test.each<[unknown, object]>([
    [0, ok(0)], [1, ok(1)], [4500, ok(4500)], [999_999_999_999, ok(999_999_999_999)],
    [1_000_000_000_000, bad("overflow")], [Number.MAX_SAFE_INTEGER, bad("overflow")], [1e300, bad("overflow")],
    [-1, bad("negative")], [-999_999_999_999, bad("negative")],
    [0.5, bad("not_integer")], [-0.5, bad("not_integer")], [4500.01, bad("not_integer")],
    [NaN, bad("not_integer")], [Infinity, bad("not_integer")], [-Infinity, bad("not_integer")],
    ["1", bad("not_integer")], ["", bad("not_integer")], [null, bad("not_integer")], [undefined, bad("not_integer")],
    [true, bad("not_integer")], [[], bad("not_integer")], [{}, bad("not_integer")], [1n, bad("not_integer")],
  ])("[MO-01] toSatang(%o)", (input, want) => { expect(toSatang(input)).toEqual(want); });

  test("[MO-01] toSatang(-0) is 0, not -0", () => {
    const r = toSatang(-0);
    expect(r.ok && Object.is(r.value, 0)).toBe(true);
  });
  test.each<[number, number, object]>([
    [0, 0, ok(0)], [1, 2, ok(3)], [4500, 1550, ok(6050)], [999_999_999_998, 1, ok(999_999_999_999)], [999_999_999_999, 0, ok(999_999_999_999)],
    [999_999_999_999, 1, bad("overflow")], [1, 999_999_999_999, bad("overflow")], [999_999_999_999, 999_999_999_999, bad("overflow")],
  ])("[MO-01] addSatang(%i, %i)", (a, b, want) => { expect(addSatang(st(a), st(b))).toEqual(want); });
  test.each<[number, number, object]>([
    [0, 0, ok(0)], [4500, 4500, ok(0)], [4500, 2000, ok(2500)], [999_999_999_999, 1, ok(999_999_999_998)],
    [0, 1, bad("negative")], [1999, 2000, bad("negative")],
  ])("[MO-01] subSatang(%i, %i)", (a, b, want) => { expect(subSatang(st(a), st(b))).toEqual(want); });
  test.each<[number, number, object]>([
    [4500, 1, ok(4500)], [4500, 2, ok(9000)], [2550, 99, ok(252_450)], [0, 99, ok(0)],
    [999_999_999_999, 1, ok(999_999_999_999)], [999_999_999_999, 2, bad("overflow")],
    [10_101_010_101, 99, ok(999_999_999_999)], [10_101_010_102, 99, bad("overflow")],
    [4500, 0, bad("bad_qty")], [4500, 100, bad("bad_qty")], [4500, -1, bad("bad_qty")], [4500, 1.5, bad("bad_qty")],
    [4500, NaN, bad("bad_qty")], [4500, Infinity, bad("bad_qty")], [0, 100, bad("bad_qty")],
  ])("[MO-01] mulSatang(%i, %d)", (a, q, want) => { expect(mulSatang(st(a), q)).toEqual(want); });

  test.each<[string, number, number, boolean]>([
    ["one under", 9999, 10000, false], ["at", 10000, 10000, true], ["one over", 10001, 10000, true],
    ["minimum 0, subtotal 0", 0, 0, true], ["maximum", 999_999_999_999, 999_999_999_999, true],
  ])("[MO-01] meetsMinimum %s", (_n, s, m, want) => { expect(meetsMinimum(st(s), st(m))).toBe(want); });

  test("[MO-01] the limits are the contract's, and the functions honour them", () => {
    expect([MAX_SATANG, MAX_QTY]).toEqual([999999999999, 99]);
    expect(toSatang(MAX_SATANG).ok && mulSatang(st(1), MAX_QTY).ok).toBe(true);
  });
});

describe("MO-02 formatting", () => {
  test.each<[number, string, string, string]>([
    [0, "0.00", "0 บาท", "฿0"],
    [1, "0.01", "0.01 บาท", "฿0.01"],
    [10, "0.10", "0.10 บาท", "฿0.10"],
    [99, "0.99", "0.99 บาท", "฿0.99"],
    [100, "1.00", "1 บาท", "฿1"],
    [422, "4.22", "4.22 บาท", "฿4.22"],
    [42000, "420.00", "420 บาท", "฿420"],
    [99999, "999.99", "999.99 บาท", "฿999.99"],
    [100000, "1000.00", "1,000 บาท", "฿1,000"],
    [123400, "1234.00", "1,234 บาท", "฿1,234"],
    [123450, "1234.50", "1,234.50 บาท", "฿1,234.50"],
    [99999950, "999999.50", "999,999.50 บาท", "฿999,999.50"],
    [100000000, "1000000.00", "1,000,000 บาท", "฿1,000,000"],
    [1337133775, "13371337.75", "13,371,337.75 บาท", "฿13,371,337.75"],
    [999_999_999_999, "9999999999.99", "9,999,999,999.99 บาท", "฿9,999,999,999.99"],
  ])("[MO-02] %i satang", (n, plain, th, en) => {
    expect(formatPlain(st(n))).toBe(plain);
    expect(formatBaht(st(n), "th")).toBe(th);
    expect(formatBaht(st(n), "en")).toBe(en);
  });
});
