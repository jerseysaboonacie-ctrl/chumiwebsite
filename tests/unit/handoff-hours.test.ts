import { describe, expect, test } from "vitest";
import type { Hours, Interval, OpenState, SpecialDate, Weekday } from "../../src/contracts/index.ts";
import { getOpenState } from "../../src/handoff/index.ts";
import { bkk, freeze } from "./support/fixtures.ts";
import configs from "./tables/open-state-hours.json";
import table from "./tables/open-states.json";

// Calendar used below (Bangkok): 2026-11-23 Mon .. 2026-11-28 Sat, 2026-11-29 Sun, 2026-11-30 Mon.
const iv = (open: string, close: string): Interval => ({ open, close });
const hours = (week: Partial<Record<Weekday, Interval[]>>, special: SpecialDate[] = []): Hours =>
  freeze({ timezone: "Asia/Bangkok", weekly: { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [], ...week }, special });
const on = (date: string, ...intervals: Interval[]): SpecialDate => ({ date, intervals, note: null });
const open = (until: string | null): OpenState => ({ kind: "open", changesAt: until === null ? null : bkk(until) });
const closed = (until: string | null): OpenState => ({ kind: "closed", changesAt: until === null ? null : bkk(until) });
type Row = [string, OpenState];
const run = (id: string, what: string, h: Hours, rows: Row[]) => {
  for (const [t, want] of rows) test(`[${id}] ${what}: ${t}`, () => { expect(getOpenState(h, bkk(t))).toEqual(want); });
};
const daily = (...x: Interval[]): Partial<Record<Weekday, Interval[]>> => ({ mon: x, tue: x, wed: x, thu: x, fri: x, sat: x, sun: x });
const DAILY = hours(daily(iv("10:00", "20:00")));

// T-02 is merged into T-01 (plan-review, round 2)
run("T-01] [T-02", "opening and closing instants", DAILY, [
  ["2026-11-24T09:59:59.999", closed("2026-11-24T10:00:00.000")],
  ["2026-11-24T10:00:00.000", open("2026-11-24T20:00:00.000")],
  ["2026-11-24T10:00:00.001", open("2026-11-24T20:00:00.000")],
  ["2026-11-24T19:59:59.999", open("2026-11-24T20:00:00.000")],
  ["2026-11-24T20:00:00.000", closed("2026-11-25T10:00:00.000")],
  ["2026-11-24T20:00:00.001", closed("2026-11-25T10:00:00.000")],
]);
run("T-01] [T-02", "one-minute day", hours({ tue: [iv("10:00", "10:01")] }), [
  ["2026-11-24T10:00:00.000", open("2026-11-24T10:01:00.000")],
  ["2026-11-24T10:00:59.999", open("2026-11-24T10:01:00.000")],
  ["2026-11-24T10:01:00.000", closed("2026-12-01T10:00:00.000")],
]);
run("T-03", "midnight crossing", hours({ fri: [iv("18:00", "02:00")] }), [
  ["2026-11-27T17:59:59.999", closed("2026-11-27T18:00:00.000")],
  ["2026-11-27T18:00:00.000", open("2026-11-28T02:00:00.000")],
  ["2026-11-27T23:59:59.999", open("2026-11-28T02:00:00.000")],
  ["2026-11-28T00:00:00.000", open("2026-11-28T02:00:00.000")],
  ["2026-11-28T01:59:59.999", open("2026-11-28T02:00:00.000")],
  ["2026-11-28T02:00:00.000", closed("2026-12-04T18:00:00.000")],
  ["2026-11-27T01:00:00.000", closed("2026-11-27T18:00:00.000")],
]);
run("T-03", "crossing that ends at 00:00", hours({ fri: [iv("18:00", "00:00")] }), [
  ["2026-11-27T23:59:59.999", open("2026-11-28T00:00:00.000")],
  ["2026-11-28T00:00:00.000", closed("2026-12-04T18:00:00.000")],
]);
run("T-03", "every night", hours(daily(iv("18:00", "02:00"))), [
  ["2026-11-25T01:59:59.999", open("2026-11-25T02:00:00.000")],
  ["2026-11-25T02:00:00.000", closed("2026-11-25T18:00:00.000")],
]);
run("T-04", "Saturday into a closed Sunday", hours({ sat: [iv("18:00", "02:00")] }), [
  ["2026-11-28T23:59:59.999", open("2026-11-29T02:00:00.000")],
  ["2026-11-29T00:00:00.000", open("2026-11-29T02:00:00.000")],
  ["2026-11-29T01:59:59.999", open("2026-11-29T02:00:00.000")],
  ["2026-11-29T02:00:00.000", closed("2026-12-05T18:00:00.000")],
  ["2026-11-29T18:00:00.000", closed("2026-12-05T18:00:00.000")],
]);
run("T-04", "Sunday into Monday", hours({ sun: [iv("20:00", "03:00")], mon: [iv("10:00", "12:00")] }), [
  ["2026-11-29T20:00:00.000", open("2026-11-30T03:00:00.000")],
  ["2026-11-30T00:00:00.000", open("2026-11-30T03:00:00.000")],
  ["2026-11-30T02:59:59.999", open("2026-11-30T03:00:00.000")],
  ["2026-11-30T03:00:00.000", closed("2026-11-30T10:00:00.000")],
  ["2026-11-23T02:00:00.000", open("2026-11-23T03:00:00.000")],
]);
const NIGHTLY = daily(iv("18:00", "02:00"));
run("T-05", "special closed date", hours(NIGHTLY, [on("2026-11-25")]), [
  ["2026-11-25T00:00:00.000", open("2026-11-25T02:00:00.000")],
  ["2026-11-25T01:59:59.999", open("2026-11-25T02:00:00.000")],
  ["2026-11-25T02:00:00.000", closed("2026-11-26T18:00:00.000")],
  ["2026-11-25T18:00:00.000", closed("2026-11-26T18:00:00.000")],
  ["2026-11-25T23:59:59.999", closed("2026-11-26T18:00:00.000")],
  ["2026-11-26T01:00:00.000", closed("2026-11-26T18:00:00.000")],
]);
run("T-05", "special closed date, day hours", hours(daily(iv("10:00", "20:00")), [on("2026-11-25")]), [
  ["2026-11-24T20:00:00.000", closed("2026-11-26T10:00:00.000")],
  ["2026-11-25T12:00:00.000", closed("2026-11-26T10:00:00.000")],
]);
run("T-06", "special hours on a closed day", hours({ mon: [iv("10:00", "20:00")] }, [on("2026-11-29", iv("12:00", "15:00"))]), [
  ["2026-11-29T11:59:59.999", closed("2026-11-29T12:00:00.000")],
  ["2026-11-29T12:00:00.000", open("2026-11-29T15:00:00.000")],
  ["2026-11-29T15:00:00.000", closed("2026-11-30T10:00:00.000")],
  ["2026-12-06T12:00:00.000", closed("2026-12-07T10:00:00.000")],
]);
run("T-06", "special hours replace the weekly ones", hours(daily(iv("10:00", "20:00")), [on("2026-11-24", iv("13:00", "14:00"))]), [
  ["2026-11-24T10:00:00.000", closed("2026-11-24T13:00:00.000")],
  ["2026-11-24T13:30:00.000", open("2026-11-24T14:00:00.000")],
  ["2026-11-24T14:00:00.000", closed("2026-11-25T10:00:00.000")],
]);
run("T-06", "a crossing interval that starts on a special date", hours({}, [on("2026-11-24", iv("22:00", "04:00"))]), [
  ["2026-11-24T22:00:00.000", open("2026-11-25T04:00:00.000")],
  ["2026-11-25T03:59:59.999", open("2026-11-25T04:00:00.000")],
  ["2026-11-25T04:00:00.000", closed(null)],
]);
run("T-06", "last night's spill touches the special morning", hours(daily(iv("18:00", "02:00")), [on("2026-11-25", iv("02:00", "05:00"))]), [
  ["2026-11-25T01:00:00.000", open("2026-11-25T05:00:00.000")],
  ["2026-11-25T02:00:00.000", open("2026-11-25T05:00:00.000")],
]);
run("T-06", "last night's spill overlaps the special morning", hours(daily(iv("18:00", "02:00")), [on("2026-11-25", iv("01:00", "05:00"))]), [
  ["2026-11-25T00:30:00.000", open("2026-11-25T05:00:00.000")],
]);
run("T-08", "split shift", hours({ tue: [iv("10:00", "14:00"), iv("16:00", "20:00")] }), [
  ["2026-11-24T13:59:59.999", open("2026-11-24T14:00:00.000")],
  ["2026-11-24T14:00:00.000", closed("2026-11-24T16:00:00.000")],
  ["2026-11-24T15:59:59.999", closed("2026-11-24T16:00:00.000")],
  ["2026-11-24T16:00:00.000", open("2026-11-24T20:00:00.000")],
  ["2026-11-24T20:00:00.000", closed("2026-12-01T10:00:00.000")],
]);
run("T-08", "touching intervals are one", hours({ tue: [iv("10:00", "14:00"), iv("14:00", "20:00")] }), [
  ["2026-11-24T13:59:59.999", open("2026-11-24T20:00:00.000")],
  ["2026-11-24T14:00:00.000", open("2026-11-24T20:00:00.000")],
]);
run("T-08", "24:00 then 00:00 is no change", hours({ tue: [iv("10:00", "24:00")], wed: [iv("00:00", "05:00")] }), [
  ["2026-11-24T23:59:59.999", open("2026-11-25T05:00:00.000")],
  ["2026-11-25T00:00:00.000", open("2026-11-25T05:00:00.000")],
  ["2026-11-25T05:00:00.000", closed("2026-12-01T10:00:00.000")],
]);
run("T-09", "24-hour day", hours({ tue: [iv("00:00", "24:00")] }), [
  ["2026-11-23T23:59:59.999", closed("2026-11-24T00:00:00.000")],
  ["2026-11-24T00:00:00.000", open("2026-11-25T00:00:00.000")],
  ["2026-11-24T23:59:59.999", open("2026-11-25T00:00:00.000")],
  ["2026-11-25T00:00:00.000", closed("2026-12-01T00:00:00.000")],
]);
run("T-09", "closed day between", hours({ mon: [iv("10:00", "20:00")], wed: [iv("10:00", "20:00")] }), [
  ["2026-11-23T20:00:00.000", closed("2026-11-25T10:00:00.000")],
  ["2026-11-24T12:00:00.000", closed("2026-11-25T10:00:00.000")],
]);
run("T-09", "week all closed", hours({}), [["2026-11-24T12:00:00.000", closed(null)], ["2026-11-29T00:00:00.000", closed(null)]]);
run("T-09", "24/7", hours(daily(iv("00:00", "24:00"))), [["2026-11-24T12:00:00.000", open(null)], ["2026-11-29T00:00:00.000", open(null)], ["2026-11-30T23:59:59.999", open(null)]]);
run("T-09", "24/7 written as two shifts", hours(daily(iv("00:00", "12:00"), iv("12:00", "24:00"))), [["2026-11-24T12:00:00.000", open(null)]]);
run("T-09", "24/7 written as crossing shifts", hours(daily(iv("06:00", "05:59"))), [
  ["2026-11-24T12:00:00.000", open("2026-11-25T05:59:00.000")],
  ["2026-11-25T05:59:30.000", closed("2026-11-25T06:00:00.000")],
]);

describe("T-10 unknown", () => {
  test("[T-10] null hours", () => { expect(getOpenState(null, bkk("2026-11-24T12:00:00.000"))).toEqual({ kind: "unknown" }); });
  for (const n of [NaN, Infinity, -Infinity]) test(`[T-10] now = ${n}`, () => { expect(getOpenState(DAILY, n)).toEqual({ kind: "unknown" }); });
});

// now is on 2026-11-29 (Bangkok). Day +59 is 2027-01-27, day +60 is 2027-01-28, day +61 is 2027-01-29.
const N = "2026-11-29T12:00:00.000";
run("T-11", "across the week", hours({ mon: [iv("10:00", "20:00")] }), [["2026-11-30T20:00:00.000", closed("2026-12-07T10:00:00.000")]]);
run("T-11", "past a special closed date", hours({ mon: [iv("10:00", "20:00")] }, [on("2026-12-07"), on("2026-12-14")]), [["2026-11-30T20:00:00.000", closed("2026-12-21T10:00:00.000")]]);
run("T-11", "opens on day +60", hours({}, [on("2027-01-28", iv("10:00", "12:00"))]), [[N, closed("2027-01-28T10:00:00.000")]]);
run("T-11", "opens in the last minute of day +60", hours({}, [on("2027-01-28", iv("23:59", "24:00"))]), [[N, closed("2027-01-28T23:59:00.000")]]);
run("T-11", "opens on day +61: not seen", hours({}, [on("2027-01-29", iv("00:00", "12:00"))]), [
  [N, closed(null)], ["2026-11-29T23:59:59.999", closed(null)], ["2026-11-30T00:00:00.000", closed("2027-01-29T00:00:00.000")]]);
const ALWAYS = daily(iv("00:00", "24:00"));
run("T-11", "open, closes at 23:59 on day +60", hours(ALWAYS, [on("2027-01-28", iv("00:00", "23:59"))]), [[N, open("2027-01-28T23:59:00.000")]]);
run("T-11", "open, interval reaches 00:00 of day +61", hours(ALWAYS, [on("2027-01-29")]), [[N, open(null)]]);
run("T-11", "open, value one day earlier", hours(ALWAYS, [on("2027-01-28")]), [[N, open("2027-01-28T00:00:00.000")]]);
run("T-11", "open, crossing interval on day +60 reaches past the end", hours(ALWAYS, [on("2027-01-28", iv("00:00", "22:00"), iv("22:00", "02:00")), on("2027-01-29")]), [[N, open(null)]]);
run("T-11", "open, crossing interval on day +59 ends inside", hours(ALWAYS, [on("2027-01-27", iv("00:00", "22:00"), iv("22:00", "02:00")), on("2027-01-28")]), [[N, open("2027-01-28T02:00:00.000")]]);
run("T-11", "the range moves at Bangkok midnight", hours(ALWAYS, [on("2027-01-29")]), [["2026-11-29T23:59:59.999", open(null)], ["2026-11-30T00:00:00.000", open("2027-01-29T00:00:00.000")]]);

run("T-12", "year end", hours({ thu: [iv("18:00", "02:00")], fri: [iv("10:00", "12:00")] }, [on("2027-01-01")]), [
  ["2026-12-31T23:59:59.999", open("2027-01-01T02:00:00.000")],
  ["2027-01-01T00:00:00.000", open("2027-01-01T02:00:00.000")],
  ["2027-01-01T02:00:00.000", closed("2027-01-07T18:00:00.000")],
]);
run("T-12", "29 February 2028 is a Tuesday", hours({ tue: [iv("22:00", "01:00")] }, [on("2028-03-07")]), [
  ["2028-02-29T22:00:00.000", open("2028-03-01T01:00:00.000")],
  ["2028-03-01T00:30:00.000", open("2028-03-01T01:00:00.000")],
  ["2028-03-01T01:00:00.000", closed("2028-03-14T22:00:00.000")],
]);
run("T-12", "2027 has no 29 February", hours({ mon: [iv("10:00", "12:00")] }), [["2027-02-28T23:59:59.999", closed("2027-03-01T10:00:00.000")]]);
run("T-12", "special 29 February", hours({}, [on("2028-02-29", iv("10:00", "12:00"))]), [["2028-02-28T12:00:00.000", closed("2028-02-29T10:00:00.000")], ["2028-02-29T11:00:00.000", open("2028-02-29T12:00:00.000")]]);
// In Bangkok it is already the next date and weekday, in UTC and Los Angeles it is not.
run("T-12", "Bangkok date differs from the UTC date", hours({ mon: [iv("00:00", "06:00")] }, [on("2026-12-07")]), [
  ["2026-11-29T23:59:59.999", closed("2026-11-30T00:00:00.000")],
  ["2026-11-30T00:00:00.000", open("2026-11-30T06:00:00.000")],
  ["2026-11-30T05:59:59.999", open("2026-11-30T06:00:00.000")],
  ["2026-12-07T03:00:00.000", closed("2026-12-14T00:00:00.000")],
]);
test("[T-12] the same instants as epoch numbers", () => {
  expect(getOpenState(DAILY, 1_795_575_600_000)).toEqual({ kind: "open", changesAt: 1_795_611_600_000 });
  expect(getOpenState(DAILY, 1_795_575_599_999)).toEqual({ kind: "closed", changesAt: 1_795_575_600_000 });
  expect(getOpenState(DAILY, 1_795_611_600_000)).toEqual({ kind: "closed", changesAt: 1_795_662_000_000 });
});

describe("T-13 (covers E-13 in logic)", () => {
  // The result file was made beforehand by tests/oracle/gen_tables.py (a minute scan), so it is the same for every TZ.
  for (const name of ["fixture", "nights", "late-special", "always"] as const) {
    test(`[T-13] seeded instants, ${name} hours`, () => {
      const rows = (table as unknown as [string, number, string, number | null][]).filter((r) => r[0] === name);
      expect(rows.length).toBe(125);
      const h = configs[name] as unknown as Hours;
      expect(rows.map(([n, t]) => { const s = getOpenState(h, t); return [n, t, s.kind, s.kind === "unknown" ? "" : s.changesAt]; })).toEqual(rows);
    });
  }
});
