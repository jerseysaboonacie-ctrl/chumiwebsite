import { describe, expect, test } from "vitest";
import { accepted, build, buildPreview, built, checkDist, finished, fresh, OUT, pay, PAYEE, refused, said, SAY, setShop, TIME } from "./build.ts";

describe("B-03 fixture content in the output", TIME, () => {
  test("[B-03] final: a file in public/ with ZZFIX stops the whole build", () => { const c = fresh(); c.write("public/note.txt", "a ZZFIX b"); refused(build(c), SAY.fixtureInOutput, "note.txt"); });
  test("[B-03] preview: a file in public/ with a fixture id stops the whole build", () => { const c = fresh(); c.write("public/deep/er/data.json", '{"a":"test-item-single"}'); refused(buildPreview(c), SAY.fixtureInOutput, "data.json"); });
  const PLANT: [string, string | Uint8Array][] = [
    ["a.txt", "ZZFIX"], ["b.json", '["test-extra-a"]'], ["assets/c.js", "let a='test-var-only'"], ["d.map", "xZZFIXx"], ["e", "no extension, test-group-level"], [".hidden", "ZZFIX"],
    ["deep/f.PNG", Uint8Array.from([0x89, 0x50, 0, 255, ...Buffer.from("ZZFIX"), 0, 254])],
  ];
  for (const kind of ["final", "preview"] as const) for (const [f, text] of PLANT) test(`[B-03] ${kind}: ${f} in the output folder`, () => {
    const c = finished(kind), file = `${OUT[kind]}/${f}`;
    c.write(file, text);
    const r = checkDist(c, OUT[kind], kind);
    c.remove(file);
    refused(r, SAY.fixtureInOutput, f.split("/").at(-1)!);
    accepted(checkDist(c, OUT[kind], kind));
  });
});

describe("B-05 a published PromptPay ID as the shop's target", TIME, () => {
  // Every ID of research-summary section 2, and other ways to write the same one.
  const IDS = ["0801234567", "080-123-4567", "+66-89-123-4567", "0891234567", "1111111111111", "0123456789012", "012345678901234", "000-000-0000", "0899999999", "0000000000", "1234567890123", "089-123-4567", "004999000288505", "004000006579718",
    "+66801234567", "66801234567", "66 80 123 4567", "080 123 4567", "+66 89 123 4567", "66891234567", "0-8-9-9-9-9-9-9-9-9", "+66899999999", "1-2345-67890-12-3", "1 1111 11111 11 1", "0049 9900 0288 505", "00400-00065-79718"];
  for (const id of IDS) test(`[B-05] ${id}`, () => {
    const c = finished("final");
    setShop(c, { promptPay: pay(id) });
    const r = checkDist(c);
    setShop(c);
    refused(r, SAY.testTarget);
  });
  test("[B-05] the whole final build stops", () => { refused(build(fresh({ promptPay: pay("0801234567") })), SAY.testTarget); });
  test("[B-05] the whole preview build stops", () => { refused(buildPreview(fresh({ promptPay: pay("089-123-4567", PAYEE, null) })), SAY.testTarget); });
  test("[B-05] the message does not repeat the ID", () => {
    const c = finished("final");
    setShop(c, { promptPay: pay("0899999999") });
    const r = built(checkDist(c));
    setShop(c);
    expect(said(r, SAY.testTarget).length).toBeGreaterThan(0);
    expect(said(r, SAY.testTarget).join()).not.toContain("899999999");
  });
  test("[B-05] (control) another ID is accepted", () => { accepted(build(fresh({ promptPay: pay() }))); });
});
