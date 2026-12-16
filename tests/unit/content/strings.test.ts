import { describe, expect, test } from "vitest";
import type { BuildError, Lang, LineError, OrderingOff, OrderState, Strings } from "../../../src/contracts/index.ts";
import { getStrings, makeTranslate } from "../../../src/content/index.ts";
import { validateStrings } from "../../../src/core/index.ts";
import fxEn from "../../fixtures/strings/strings.en.json";
import fxTh from "../../fixtures/strings/strings.th.json";
import { BAHT_ONLY, strings, thaiLeaked, thaiMissing } from "./real.ts";

const LANGS: Lang[] = ["th", "en"];
const filled = () => { for (const l of LANGS) expect(Object.keys(strings[l]).length, `content mismatch: strings.${l}.json is empty`).toBeGreaterThan(0); };
const holes = (s: string) => [...new Set([...s.matchAll(/\{([^{}]*)\}/g)].map((m) => m[1]!))].sort();
// Record types make the compiler reject a list with a missing or unknown member.
const STATES: Record<OrderState, true> = { prepared: true, line_open_requested: true, text_copied: true, marked_sent: true, closed_on_device: true };
const BUILD: Record<BuildError, true> = {
  ordering_off: true, empty_cart: true, lines_changed: true, line_invalid: true, bad_name: true, bad_phone: true, bad_address: true, bad_note: true, unexpected_field: true,
  fulfilment_unavailable: true, payment_unavailable: true, pin_required: true, outside_radius: true, below_minimum: true, total_changed: true, overflow: true };
const OFF: Record<OrderingOff, true> = { menu_not_ready: true, shop_not_ready: true, privacy_not_ready: true, no_fulfilment: true, nothing_orderable: true, closed: true };
const LINE: Record<LineError["code"], true> = {
  unknown_item: true, choose_variant: true, unknown_variant: true, unavailable: true, unknown_group: true, group_not_applicable: true, unknown_option: true, option_unavailable: true,
  duplicate_option: true, too_few: true, too_many: true, bad_qty: true, overflow: true };
const FAMILIES: [string, string[]][] = [["status.state", Object.keys(STATES)], ["checkout.error", Object.keys(BUILD)], ["checkout.off", Object.keys(OFF)], ["item.error", Object.keys(LINE)]];

describe("I-01 parity", () => {
  test("[I-01] the same keys in both files", () => { filled(); expect(Object.keys(strings.th).sort()).toEqual(Object.keys(strings.en).sort()); });
  test("[I-01] the same placeholders in both files, well formed", () => {
    filled();
    for (const k of Object.keys(strings.en)) {
      expect(holes(strings.th[k] ?? ""), k).toEqual(holes(strings.en[k]!));
      for (const l of LANGS) expect((strings[l][k] ?? "").replace(/\{[a-zA-Z][a-zA-Z0-9]*\}/g, ""), `${l} ${k}`).not.toMatch(/[{}]/);
    }
  });
  for (const l of LANGS) test(`[I-01] ${l}: non-empty, trimmed, one line, NFC, no control characters`, () => {
    filled();
    expect(Object.entries(strings[l]).filter(([, v]) => typeof v !== "string" || v === "" || v !== v.trim() || v !== v.normalize("NFC") || /[\p{Cc}\p{Zl}\p{Zp}]/u.test(v)).map(([k]) => k)).toEqual([]);
  });
  for (const [family, members] of FAMILIES) test(`[I-01] ${family}.* is complete, with no other key`, () => {
    filled();
    for (const l of LANGS) expect(Object.keys(strings[l]).filter((k) => k.startsWith(`${family}.`)).sort()).toEqual(members.map((m) => `${family}.${m}`).sort());
  });
  test("[I-01] the core validator accepts the pair", () => { expect(validateStrings(strings.th, strings.en)).toEqual({ ok: true, value: strings }); filled(); });
});

describe("I-02 languages", () => {
  const NAMES = ["ไทย", "ภาษาไทย", "English", "EN", "TH", "Eng"];
  test("[I-02] every Thai value has Thai script, except language names", () => {
    filled();
    expect(Object.entries(strings.th).filter(([, v]) => thaiMissing(v, NAMES))).toEqual([]);
  });
  test("[I-02] no English value has Thai script, except language names", () => {
    filled();
    expect(Object.entries(strings.en).filter(([, v]) => thaiLeaked(v, NAMES))).toEqual([]);
  });
  test("[I-02] (control) a Thai value that is only a price in baht signs has no Thai script; an English one may have it", () => {
    for (const s of BAHT_ONLY) expect([thaiMissing(s, NAMES), thaiLeaked(s, NAMES)], s).toEqual([true, false]);
    for (const s of ["฿45 บาท", "45 บาท", "Total ก", "฿๔๕"]) expect([thaiMissing(s, NAMES), thaiLeaked(s, NAMES)], s).toEqual([false, true]);
  });
  test("[I-02] at most 3 entries use the exception, so it cannot hide untranslated text", () => {
    filled();
    for (const l of LANGS) expect(Object.values(strings[l]).filter((v) => NAMES.includes(v)).length).toBeLessThanOrEqual(3);
  });
});

describe("I-06 Translate (fixture strings)", () => {
  const en = () => makeTranslate(fxEn as Strings), th = () => makeTranslate(fxTh as Strings);
  // The contract names no error code; what matters is that nothing usable comes back.
  const refused = (f: () => unknown) => {
    let got: unknown;
    try { got = f(); } catch (e) { expect((e as Error).name).not.toBe("NotImplementedError"); return; }
    throw new Error(`should have failed, returned ${JSON.stringify(got)}`);
  };
  test("[I-06] plain and parameters, each in its own language", () => {
    expect(en()("test-plain")).toBe("ZZFIX Plain");
    expect(th()("test-plain")).toBe("ZZFIX ธรรมดา");
    expect(en()("test-one", { name: "A" })).toBe("ZZFIX One A");
    expect(en()("test-two", { b: "2", a: "1" })).toBe("ZZFIX 1 then 2");
    expect(th()("test-two", { a: "1", b: "2" })).toBe("ZZFIX 2 แล้ว 1");
  });
  test.each([["<b>x</b>"], ["a & b"], ["$&"], ["$1 $$"], ["{name}"], ["{a}"], ["&amp;"], [""], ["ก\u{1f600}"]])("[I-06] the parameter %j is inserted as it is", (v) => {
    expect(en()("test-one", { name: v })).toBe(`ZZFIX One ${v}`);
  });
  test("[I-06] a value is never substituted again", () => { expect(en()("test-two", { a: "{b}", b: "{a}" })).toBe("ZZFIX {b} then {a}"); });
  test.each<[string, string, Record<string, string> | undefined]>([
    ["a missing parameter", "test-one", undefined], ["an empty parameter set", "test-one", {}], ["one of two missing", "test-two", { a: "1" }],
    ["an extra parameter", "test-one", { name: "A", more: "B" }], ["a parameter on a plain text", "test-plain", { name: "A" }], ["a wrong name", "test-one", { nam: "A" }],
  ])("[I-06] %s fails", (_n, key, p) => { expect(en()("test-plain")).toBe("ZZFIX Plain"); refused(() => en()(key, p)); });
  test.each([["no-such-key"], [""], ["toString"], ["__proto__"], ["constructor"]])("[I-06] the unknown key %j fails: no key and no other language comes back", (k) => {
    expect(th()("test-plain")).toBe("ZZFIX ธรรมดา");
    refused(() => th()(k));
  });
  test("[I-06] a key that only the other language has is not borrowed", () => {
    const only = { ...fxTh } as Record<string, string>;
    delete only["test-plain"];
    expect(makeTranslate(only)("test-one", { name: "A" })).toBe("ZZFIX หนึ่ง A");
    refused(() => makeTranslate(only)("test-plain"));
  });
  for (const l of LANGS) test(`[I-06] getStrings(${l}) is the ${l} file`, () => { expect(getStrings(l)).toEqual(strings[l]); filled(); });
});

describe("LN-13 the page cannot send the order, after a handoff (CONTRACTS 0.13 b)", () => {
  const KEY = "order.notConfiguredAgain";
  // What the site says it does not know may name sending and receiving; nothing else may.
  const UNKNOWN = { en: /\b(does not|doesn't|cannot|can't) (know|tell|see)\b[^.]*/gi, th: /ไม่(สามารถ)?(ทราบ|รู้)[^.]*?(หรือไม่|หรือยัง|หรือเปล่า)/g };
  const CANNOT_SEND = { en: /\b(cannot|can't|is not able to) send\b/i, th: /ส่ง[^.]{0,30}ไม่ได้|ไม่สามารถ[^.]{0,12}ส่ง/ };
  const CLAIM = { en: /\b(sent|received|told|notified|informed|accepted|confirmed|delivered|reached|arrived)\b|\b(has|have|got|gets|saw|seen) (it|this|the order|the text)\b/i, th: /ส่งแล้ว|ส่งไปแล้ว|ถูกส่ง|ยังไม่ได้ส่ง|ได้รับ|รับแจ้ง|แจ้งแล้ว|ทราบแล้ว|รู้แล้ว|รับออเดอร์|ยืนยันแล้ว|ยังไม่ทราบ|ยังไม่รู้/ };
  const claims = (l: Lang, s: string): boolean => CLAIM[l].test(s.replace(UNKNOWN[l], " "));
  for (const l of LANGS) test(`[LN-13] ${l} ${KEY} exists, says that the site cannot send, and claims neither sent nor received nor not received`, () => {
    const v = strings[l][KEY];
    expect(v, `content mismatch: ${KEY} is missing from strings.${l}.json`).toBeTruthy();
    expect(v).not.toBe(strings[l]["order.notConfigured"]);
    expect(v).toMatch(CANNOT_SEND[l]);
    expect(v!.match(UNKNOWN[l]), "it says what the site does not know").not.toBeNull();
    expect(claims(l, v!), v).toBe(false);
  });
  test("[LN-13] (control) the scan finds claims, and lets the statement of 0.13 (b) pass", () => {
    const EN = ["This site cannot send the order and does not know whether the shop has it.", "This site cannot send the order. It cannot tell whether the shop has received it."];
    const TH = ["เว็บไซต์นี้ส่งออเดอร์ให้ร้านไม่ได้ และไม่ทราบว่าร้านได้รับออเดอร์แล้วหรือไม่", "เว็บไซต์นี้ไม่สามารถส่งออเดอร์ได้ และไม่ทราบว่าร้านมีออเดอร์นี้แล้วหรือยัง"];
    expect([...EN.map((s) => claims("en", s)), ...TH.map((s) => claims("th", s))]).toEqual([false, false, false, false]);
    for (const s of [...EN, ...TH]) expect(CANNOT_SEND.en.test(s) || CANNOT_SEND.th.test(s), s).toBe(true);
    for (const l of LANGS) expect(claims(l, strings[l]["order.notConfigured"]!), `${l} order.notConfigured`).toBe(true);
    for (const s of ["The order was sent.", "The shop has received it.", "The shop has not been told.", "The shop has it. This site does not know more."]) expect(claims("en", s), s).toBe(true);
    for (const s of ["ส่งออเดอร์แล้ว ส่งไปแล้ว", "ร้านได้รับออเดอร์", "ร้านยังไม่ได้รับแจ้ง", "ร้านยังไม่ทราบ"]) expect(claims("th", s), s).toBe(true);
  });
});

describe("P-27 the text for a picture that could not be saved (CONTRACTS 0.13 d)", () => {
  const PAID = { en: /\b(paid|received|verified|confirmed|accepted|transferred)\b/i, th: /ชำระแล้ว|จ่ายแล้ว|โอนแล้ว|ได้รับ|ยืนยันแล้ว|ชำระเงินสำเร็จ/ };
  test("[P-27] en qr.saveFailed is the text of CONTRACTS 0.13 (d)", () => { expect(strings.en["qr.saveFailed"], "content mismatch: qr.saveFailed is missing from strings.en.json").toBe("The picture could not be saved. Use a screenshot, or copy the amount and the name into your banking app."); });
  test("[P-27] th qr.saveFailed says that saving failed, and names the screenshot, the amount and the name", () => {
    const v = strings.th["qr.saveFailed"];
    expect(v, "content mismatch: qr.saveFailed is missing from strings.th.json").toBeTruthy();
    for (const re of [/บันทึก.{0,20}ไม่(ได้|สำเร็จ)|ไม่สามารถบันทึก/, /ภาพหน้าจอ|จับภาพ|แคปหน้าจอ|แคปเจอร์/, /ยอด|จำนวนเงิน/, /ชื่อ/, /ธนาคาร/]) expect(v).toMatch(re);
  });
  for (const l of LANGS) test(`[P-27] ${l}: it claims no payment`, () => { expect(strings[l]["qr.saveFailed"] ?? "(missing)", `content mismatch: qr.saveFailed in strings.${l}.json`).not.toBe("(missing)"); expect(strings[l]["qr.saveFailed"]).not.toMatch(PAID[l]); });
});

describe("O-02 status.state.* claims nothing the site cannot know", () => {
  const EN = ["paid", "payment received", "payment verified", "verified", "received", "accepted", "confirmed", "preparing", "ready", "out for delivery", "delivered", "cancelled", "canceled", "eta", "queue", "minutes", "mins"];
  const TH = ["ชำระแล้ว", "จ่ายแล้ว", "ได้รับเงิน", "ได้รับออเดอร์", "รับออเดอร์แล้ว", "ยืนยันแล้ว", "กำลังเตรียม", "กำลังทำ", "พร้อมรับ", "กำลังจัดส่ง", "จัดส่งแล้ว", "ยกเลิกแล้ว", "คิว", "นาที"];
  const hits = (s: string) => [...EN.filter((w) => new RegExp(`\\b${w.replaceAll(" ", "\\s+")}\\b`, "i").test(s)), ...TH.filter((w) => s.includes(w))];
  for (const l of LANGS) for (const s of Object.keys(STATES)) test(`[O-02] ${l} status.state.${s}`, () => {
    const v = strings[l][`status.state.${s}`];
    expect(v, `content mismatch: status.state.${s} is missing from strings.${l}.json`).toBeTruthy();
    expect(hits(v!)).toEqual([]);
    // the scan itself: whole words in English, substrings in Thai
    expect([hits("already sent"), hits("order is Ready"), hits("OUT  FOR delivery"), hits("ร้านได้รับออเดอร์นี้")]).toEqual([[], ["ready"], ["out for delivery"], ["ได้รับออเดอร์"]]);
  });
  test.each<[OrderState, RegExp]>([["prepared", /not (yet )?(been )?sent/i], ["line_open_requested", /tap send/i], ["text_copied", /paste/i], ["marked_sent", /you told us|you said/i], ["closed_on_device", /this device/i]])(
    "[O-02] en %s says what CONTRACTS 4.6.2 says", (s, re) => { expect(strings.en[`status.state.${s}`] ?? "(missing: content mismatch)").toMatch(re); });
});
