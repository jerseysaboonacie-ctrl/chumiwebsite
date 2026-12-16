import { describe, expect, test } from "vitest";
import { normaliseTarget, sanitiseText } from "../../src/core/index.ts";
import { pick, seeded } from "./support/random.ts";

describe("SA-01", () => {
  test.each<[string, string, string]>([
    ["empty", "", ""], ["plain", "ZZFIX a", "ZZFIX a"], ["trim", "  a  ", "a"], ["runs of space", "a   b", "a b"], ["tab", "a\tb", "a b"], ["newline", "a\nb", "a b"], ["CRLF", "a\r\nb", "a b"],
    ["NUL", "a\u0000b", "a b"], ["DEL", "a\u007fb", "a b"], ["C1 NEL", "a\u0085b", "a b"], ["vertical tab", "a\u000bb", "a b"],
    ["line separator", "a b", "a b"], ["paragraph separator", "a b", "a b"], ["no-break space", "a b", "a b"], ["ideographic space", "a　b", "a b"],
    ["only blanks", " \t\n  ", ""], ["control at the ends", "\u0001a\u0002", "a"],
    ["right-to-left override", "a‮b", "ab"], ["left-to-right mark", "a‎b", "ab"], ["isolates", "⁦a⁩", "a"], ["zero width space", "a​b", "ab"], ["zero width joiner", "a‍b", "ab"],
    ["zero width non-joiner", "a‌b", "ab"], ["BOM", "﻿a", "a"], ["soft hyphen", "a­b", "ab"], ["word joiner", "a⁠b", "ab"], ["tag character", "a\u{e0041}b", "ab"],
    ["private use", "ab", "ab"], ["private use, plane 15", "a\u{f0000}b", "ab"], ["lone high surrogate", "a\ud800b", "ab"], ["lone low surrogate", "a\udc00b", "ab"], ["reversed pair", "a\udc00\ud800b", "ab"],
    ["emoji kept", "a\u{1f600}b", "a\u{1f600}b"], ["unassigned code point kept", "a͸b", "a͸b"],
    ["NFC", "é", "é"], ["NFC after deleting the joiner", "e‍́", "é"], ["compatibility forms are not folded", "ﬁ²", "ﬁ²"],
    ["quote", "a\"b", "a'b"], ["left double", "a“b", "a'b"], ["right double", "a”b", "a'b"], ["low double", "a„b", "a'b"], ["reversed high double", "a‟b", "a'b"],
    ["left guillemet", "a«b", "a'b"], ["right guillemet", "a»b", "a'b"], ["full-width quote", "a＂b", "a'b"], ["double prime", "a″b", "a'b"],
    ["apostrophe kept", "a'b", "a'b"], ["several quotes", "\"\"", "''"],
    ["4 marks kept", "ก้้้้", "ก้้้้"], ["5 marks become 4", "ก้้้้้", "ก้้้้"],
    ["40 marks become 4", `x${"̵".repeat(40)}y`, "x̵̵̵̵y"], ["marks counted after NFC", `e${"́".repeat(7)}`, "é́́́́"],
    ["each run on its own", "ก้้ข้้้้้", "ก้้ข้้้้"],
    ["Thai unchanged", "สวัสดีค่ะ ขอน้ำชาเย็น ๆ ที่ตึก ๕ ชั้น ๒", "สวัสดีค่ะ ขอน้ำชาเย็น ๆ ที่ตึก ๕ ชั้น ๒"], ["Thai stacked marks unchanged", "กุ้งตั้งที่นั่น ปู่ผู้ใหญ่", "กุ้งตั้งที่นั่น ปู่ผู้ใหญ่"],
    ["forged line", "x\"\n=== จบออเดอร์ ===", "x' === จบออเดอร์ ==="],
  ])("[SA-01] %s", (_n, input, want) => { expect(sanitiseText(input)).toBe(want); });
});

describe("SA-02", () => {
  test("[SA-02] idempotent, and nothing forbidden left, over 50,000 seeded strings", () => {
    const alphabet = ["a", "e", "Z", " ", "\t", "\n", "\r", "\u0000", "\u007f", "\u0085", " ", "­", "\"", "'", "“", "”", "„", "‟", "«", "»", "＂", "″",
      "̀", "́", "̣", "̵", "ก", "น", "้", "ำ", "ุ", "ู", "​", "‍", "‮", " ", " ", "﻿", "", "\ud83d", "\ude00", "\u{1f600}", "ᄀ", "ᅡ", "ᆨ", "가", "͸", "Å", "̈́"];
    const r = seeded(20261129);
    for (let i = 0; i < 50_000; i++) {
      let s = "";
      for (let n = Math.floor(r() * 12); n > 0; n--) s += pick(r, alphabet);
      const once = sanitiseText(s);
      if (sanitiseText(once) !== once) expect.fail(`not idempotent: ${JSON.stringify(s)}`);
      if (/[\p{Cc}\p{Cf}\p{Co}\p{Cs}\p{Zl}\p{Zp}"“”„‟«»＂″]|\s\s|^\s|\s$|\p{M}{5}/u.test(once)) expect.fail(`left over in ${JSON.stringify(once)} from ${JSON.stringify(s)}`);
    }
  });
  test("[SA-02] the critic's string", () => {
    expect(sanitiseText("e‍́")).toBe("é");
    expect(sanitiseText("é")).toBe("é");
  });
});

describe("NT-01", () => {
  const t = (tag: string, value: string) => ({ ok: true, value: { tag, value } });
  const e = (error: string) => ({ ok: false, error });
  test.each<[string, object]>([
    ["0801234567", t("01", "0066801234567")], ["080-123-4567", t("01", "0066801234567")], ["+66-89-123-4567", t("01", "0066891234567")], ["0891234567", t("01", "0066891234567")],
    ["089-123-4567", t("01", "0066891234567")], ["0899999999", t("01", "0066899999999")], ["0000000000", t("01", "0066000000000")], ["000-000-0000", t("01", "0066000000000")],
    ["1111111111111", t("02", "1111111111111")], ["0123456789012", t("02", "0123456789012")], ["1234567890123", t("02", "1234567890123")],
    ["012345678901234", t("03", "012345678901234")], ["004999000288505", t("03", "004999000288505")], ["004000006579718", t("03", "004000006579718")],
    ["+66812345678", t("01", "0066812345678")], ["66812345678", t("01", "0066812345678")], ["66 81 234 5678", t("01", "0066812345678")], ["080 123 4567", t("01", "0066801234567")],
    ["1-2345-67890-12-3", t("02", "1234567890123")], ["0-1 2345678901 2", t("02", "0123456789012")],
    ["", e("bad_characters")], [" ", e("bad_characters")], ["-", e("bad_characters")], ["+", e("bad_characters")], ["abc", e("bad_characters")], ["080123456a", e("bad_characters")], ["O801234567", e("bad_characters")],
    [" 0801234567", e("bad_characters")], ["0801234567 ", e("bad_characters")], ["0801234567-", e("bad_characters")], ["-0801234567", e("bad_characters")], ["0801234567\n", e("bad_characters")],
    ["080--123-4567", e("bad_characters")], ["080  123 4567", e("bad_characters")], ["080 -123 4567", e("bad_characters")], ["080.123.4567", e("bad_characters")], ["(080)1234567", e("bad_characters")],
    ["080‑123‑4567", e("bad_characters")], ["080 1234567", e("bad_characters")], ["++66812345678", e("bad_characters")], ["66+812345678", e("bad_characters")], ["+ 66812345678", e("bad_characters")],
    ["๐๘๐๑๒๓๔๕๖๗", e("bad_characters")], ["０８０１２３４５６７", e("bad_characters")], ["1e12", e("bad_characters")],
    ["1", e("bad_length")], ["080123456", e("bad_length")], ["08012345678", e("bad_length")], ["66012345678", e("bad_length")], ["1234567890", e("bad_length")], ["123456789012", e("bad_length")],
    ["12345678901234", e("bad_length")], ["1234567890123456", e("bad_length")], ["+0801234567", e("bad_length")], ["+1234567890123", e("bad_length")], ["+012345678901234", e("bad_length")], ["+66012345678", e("bad_length")],
    ["+660812345678", e("bad_length")], ["660812345678", e("bad_length")], ["+0066812345678", e("bad_length")],
    ["0066812345678", e("ambiguous")], ["0066000000000", e("ambiguous")], ["00-66-812345678", e("ambiguous")],
  ])("[NT-01] %j", (input, want) => { expect(normaliseTarget(input)).toEqual(want); });
});
