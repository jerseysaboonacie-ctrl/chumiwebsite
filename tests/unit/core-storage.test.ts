import { describe, expect, test } from "vitest";
import type { Result } from "../../src/contracts/index.ts";
import { readVersioned, writeVersioned } from "../../src/core/index.ts";
import { fakeStore, throwing } from "./support/store.ts";

const KEY = "chumi:cart:test";
interface Box { n: number }
const parse = (x: unknown): Result<{ value: Box; dropped: number }, unknown> =>
  x !== null && typeof x === "object" && "n" in x && typeof x.n === "number" ? { ok: true, value: { value: { n: x.n }, dropped: 2 } } : { ok: false, error: "bad" };
const never = (): never => { throw new Error("parse must not be called"); };

describe("SG-01", () => {
  test("[SG-01] a good envelope is read, with the parser's dropped count", () => {
    expect(readVersioned(fakeStore({ [KEY]: '{"v":1,"data":{"n":7}}' }), KEY, 1, parse)).toEqual({ kind: "ok", value: { n: 7 }, dropped: 2 });
  });
  test("[SG-01] nothing stored is absent", () => { expect(readVersioned(fakeStore({ "chumi:cart:final": "x" }), KEY, 1, never)).toEqual({ kind: "absent" }); });
  test.each<[string]>([[""], ["x"], ["null"], ["1"], ["true"], ['"x"'], ["[]"], ["{}"], ['{"v":1}'], ['{"data":{"n":7}}'], ['{"v":"1","data":{"n":7}}'], ['{"v":1.5,"data":{"n":7}}'], ['{"v":null,"data":{"n":7}}'],
    ['{"v":0,"data":{"n":7}}'], ['{"v":-1,"data":{"n":7}}'], ['{"v":1,"data":{"n":7}'], ['{"v":1,"data":null}'], ['{"v":1,"data":{"n":"7"}}']])("[SG-01] %s is corrupt and stays as it was", (raw) => {
    const s = fakeStore({ [KEY]: raw, "chumi:lang:test": "keep" });
    expect(readVersioned(s, KEY, 1, parse)).toEqual({ kind: "corrupt" });
    expect(s.snapshot()).toEqual({ [KEY]: raw, "chumi:lang:test": "keep" });
  });
  test("[SG-01] no read writes or removes anything", () => {
    for (const raw of ['{"v":1,"data":{"n":7}}', "x", '{"v":2,"data":{}}']) {
      const s = fakeStore({ [KEY]: raw });
      expect(readVersioned(throwing(s, ["set", "remove"]), KEY, 1, parse).kind).not.toBe("unavailable");
      expect(s.snapshot()).toEqual({ [KEY]: raw });
    }
  });
  test("[SG-01] write stores exactly the version and the data, and replaces a corrupt value", () => {
    for (const init of [{}, { [KEY]: "x" }, { [KEY]: '{"v":1,"data":{"n":1}}' }] as Record<string, string>[]) {
      const s = fakeStore({ ...init, other: "keep" });
      expect(writeVersioned(s, KEY, 1, { n: 7 }).ok).toBe(true);
      expect(JSON.parse(s.data.get(KEY)!)).toEqual({ v: 1, data: { n: 7 } });
      expect([...s.data.keys()].sort()).toEqual([KEY, "other"]);
      expect(s.data.get("other")).toBe("keep");
    }
  });
});

describe("SG-02", () => {
  for (const raw of ['{"v":2,"data":{"n":7}}', '{"v":99,"data":"anything"}']) {
    test(`[SG-02] ${raw} is newer: not parsed, not overwritten, not deleted`, () => {
      const s = fakeStore({ [KEY]: raw });
      expect(readVersioned(s, KEY, 1, never)).toEqual({ kind: "newer" });
      expect(writeVersioned(s, KEY, 1, { n: 1 })).toEqual({ ok: false, error: "newer" });
      expect(s.snapshot()).toEqual({ [KEY]: raw });
    });
  }
  test("[SG-02] another key's newer version does not matter", () => {
    const s = fakeStore({ "chumi:orders:test": '{"v":2,"data":[]}' });
    expect(writeVersioned(s, KEY, 1, { n: 1 }).ok).toBe(true);
  });
});

describe("SG-03", () => {
  test("[SG-03] null store", () => {
    expect(readVersioned(null, KEY, 1, never)).toEqual({ kind: "unavailable" });
    expect(writeVersioned(null, KEY, 1, {})).toEqual({ ok: false, error: "unavailable" });
  });
  test("[SG-03] get throws on read", () => { expect(readVersioned(throwing(fakeStore(), ["get"]), KEY, 1, never)).toEqual({ kind: "unavailable" }); });
  test("[SG-03] every operation throws", () => {
    const s = throwing(fakeStore(), ["get", "set", "remove", "keys"]);
    expect(readVersioned(s, KEY, 1, never)).toEqual({ kind: "unavailable" });
    expect(writeVersioned(s, KEY, 1, {})).toEqual({ ok: false, error: "unavailable" });
  });
  test("[SG-03] set throws on write: unavailable, old value intact", () => {
    const s = fakeStore({ [KEY]: '{"v":1,"data":{"n":1}}' });
    expect(writeVersioned(throwing(s, ["set"]), KEY, 1, { n: 2 })).toEqual({ ok: false, error: "unavailable" });
    expect(s.snapshot()).toEqual({ [KEY]: '{"v":1,"data":{"n":1}}' });
  });
  test("[SG-03] quota on write: quota, old value intact", () => {
    const s = fakeStore({ [KEY]: '{"v":1,"data":{"n":1}}' });
    expect(writeVersioned(throwing(s, ["set"], "QuotaExceededError"), KEY, 1, { n: 2 })).toEqual({ ok: false, error: "quota" });
    expect(s.snapshot()).toEqual({ [KEY]: '{"v":1,"data":{"n":1}}' });
  });
  test("[SG-03] keys throws: read and write do not need it", () => {
    const s = throwing(fakeStore(), ["keys"]);
    expect(writeVersioned(s, KEY, 1, { n: 2 }).ok).toBe(true);
    expect(readVersioned(s, KEY, 1, parse).kind).toBe("ok");
  });
});
