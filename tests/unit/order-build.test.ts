import { describe, expect, test } from "vitest";
import type { BuildError, BuildInput, CheckoutForm, Content, Order, Quote } from "../../src/contracts/index.ts";
import { buildOrder, makeOrderId, normalisePhone, transition } from "../../src/order/index.ts";
import { bkk, contentFx, freeze, menuFx, put, st, withMenu, withShop } from "./support/fixtures.ts";
import { CART_AB, cartLine, cartOf, DELIVERY_ORDER, deliveryForm, deliveryInput, draft, DRAFT_B, ID, LINE_A, LINE_B, NOW, OPEN, ORDER, pickupForm, pickupInput, PIN, QUOTE, single } from "./support/orders.ts";

const built = (i: BuildInput): Order => {
  const r = buildOrder(freeze(i));
  expect(r).toMatchObject({ ok: true });
  return r.ok ? r.value : ORDER;
};
const fails = (i: BuildInput, e: BuildError) => { expect(buildOrder(freeze(i))).toEqual({ ok: false, error: [e] }); };
const pf = (patch: Partial<CheckoutForm>): Partial<BuildInput> => ({ form: { ...pickupForm, ...patch } });
const df = (patch: Partial<CheckoutForm>): Partial<BuildInput> => ({ form: { ...deliveryForm, ...patch } });

describe("BO-01", () => {
  test("[BO-01] pickup, cash", () => { expect(buildOrder(freeze(pickupInput()))).toEqual({ ok: true, value: ORDER }); });
  test("[BO-01] delivery, PromptPay, reward and fee", () => {
    expect(buildOrder(freeze(deliveryInput({ rewardSatang: st(2000), confirmedTotalSatang: st(21300) })))).toEqual({ ok: true, value: DELIVERY_ORDER });
  });
  for (const build of ["final", "preview", "test"] as const) test(`[BO-01] the order keeps the build that made it: ${build}`, () => {
    expect(built(pickupInput({}, contentFx(build))).build).toBe(build);
  });
  const c = contentFx();
  const cases: [string, BuildInput, BuildError][] = [
    ["ordering off: shop not ready", pickupInput({}, withShop(c, ["name"], null)), "ordering_off"],
    ["ordering off: closed", pickupInput({ openState: { kind: "closed", changesAt: null } }), "ordering_off"],
    ["ordering off: draft menu in final", pickupInput({}, withMenu(contentFx("final"), ["ownerApprovedOn"], null)), "ordering_off"],
    ["empty cart", pickupInput({ cart: { lines: [] }, confirmedTotalSatang: st(0) }), "empty_cart"],
    ["price up", pickupInput({ cart: cartOf(cartLine("l1", 2500, DRAFT_B)), confirmedTotalSatang: st(2550) }), "lines_changed"],
    ["price down", pickupInput({ cart: cartOf(cartLine("l1", 2600, DRAFT_B)), confirmedTotalSatang: st(2550) }), "lines_changed"],
    ["unknown item", pickupInput({ cart: cartOf(cartLine("l1", 2550, draft("test-item-none", "test-var-only"))), confirmedTotalSatang: st(2550) }), "line_invalid"],
    ["sold out", pickupInput({ cart: cartOf(cartLine("l1", 2550, DRAFT_B)), confirmedTotalSatang: st(2550) }, withMenu(c, ["items", 2, "available"], false)), "line_invalid"],
    ["quantity 100", pickupInput({ cart: cartOf(cartLine("l1", 2550, { ...DRAFT_B, qty: 100 })), confirmedTotalSatang: st(255000) }), "line_invalid"],
    ["name empty", pickupInput(pf({ name: "" })), "bad_name"], ["name blank", pickupInput(pf({ name: " ​\n" })), "bad_name"], ["name 41", pickupInput(pf({ name: "a".repeat(41) })), "bad_name"],
    ["phone missing", deliveryInput(df({ phone: null })), "bad_phone"], ["phone empty", deliveryInput(df({ phone: "" })), "bad_phone"], ["phone wrong", deliveryInput(df({ phone: "12345" })), "bad_phone"],
    ["address missing", deliveryInput(df({ addressDetail: null })), "bad_address"], ["address blank", deliveryInput(df({ addressDetail: "  " })), "bad_address"], ["address 201", deliveryInput(df({ addressDetail: "a".repeat(201) })), "bad_address"],
    ["note empty", pickupInput(pf({ note: "" })), "bad_note"], ["note blank", pickupInput(pf({ note: " " })), "bad_note"], ["note 201", pickupInput(pf({ note: "a".repeat(201) })), "bad_note"],
    ["pickup off", pickupInput({}, withShop(c, ["pickupEnabled"], false)), "fulfilment_unavailable"],
    ["delivery off", deliveryInput({}, withShop(c, ["delivery", "minimumSatang"], null)), "fulfilment_unavailable"],
    ["PromptPay off", pickupInput(pf({ payment: "promptpay" }), withShop(c, ["promptPay"], null)), "payment_unavailable"],
    ["no quote", deliveryInput({ quote: null }), "pin_required"], ["no pin", deliveryInput({ quote: { kind: "pin_required" } }), "pin_required"],
    ["outside", deliveryInput({ quote: { kind: "outside_radius", distanceMeters: 3001 } }), "outside_radius"],
    ["below minimum", deliveryInput({ cart: cartOf(cartLine("l1", 2550, DRAFT_B)), confirmedTotalSatang: st(5550) }), "below_minimum"],
    ["overflow", pickupInput({ cart: cartOf(cartLine("l1", 999_999_999_999, { ...DRAFT_B, qty: 1 }), cartLine("l2", 4500, single())), confirmedTotalSatang: st(999_999_999_999) },
      withMenu(c, ["items", 2, "variants", 0, "priceSatang"], 999_999_999_999)), "overflow"],
  ];
  for (const [n, i, e] of cases) test(`[BO-01] ${e} is the only error: ${n}`, () => { fails(i, e); });
  // BO-02 is merged here (plan-review, round 2)
  for (const t of [20299, 20301, 0, 40600]) test(`[BO-01] [BO-02] shown total ${t} instead of 20300: total_changed`, () => { fails(pickupInput({ confirmedTotalSatang: st(t) }), "total_changed"); });
  test("[BO-01] [BO-02] shown total without the fee: total_changed", () => { fails(deliveryInput({ confirmedTotalSatang: st(20300) }), "total_changed"); });
  test("[BO-01] [BO-02] shown total without the reward: total_changed", () => { fails(deliveryInput({ rewardSatang: st(2000) }), "total_changed"); });
  test("[BO-01] independent errors are reported together", () => {
    const r = buildOrder(pickupInput(pf({ name: "", note: "a".repeat(201) })));
    expect(r.ok ? [] : [...r.error].sort()).toEqual(["bad_name", "bad_note"]);
  });
});

describe("BO-03", () => {
  test("[BO-03] the order is a snapshot: a later change of the menu, shop or cart objects does not reach it", () => {
    const content = structuredClone(contentFx()) as Content;
    const i = { ...deliveryInput({ rewardSatang: st(2000), confirmedTotalSatang: st(21300) }, content), cart: structuredClone(CART_AB), quote: structuredClone(QUOTE), form: { ...deliveryForm }, openState: structuredClone(OPEN) };
    const r = buildOrder(i);
    expect(r).toEqual({ ok: true, value: DELIVERY_ORDER });
    const wreck = (x: unknown): void => {
      if (x === null || typeof x !== "object") return;
      for (const [k, v] of Object.entries(x)) {
        if (v !== null && typeof v === "object") wreck(v);
        else (x as Record<string, unknown>)[k] = typeof v === "number" ? 777 : "ZZFIX changed";
      }
    };
    wreck(i);
    expect(r).toEqual({ ok: true, value: DELIVERY_ORDER });
  });
});

describe("BO-04 minimum, pin and fee", () => {
  const min = (n: number) => withShop(contentFx(), ["delivery", "minimumSatang"], n);
  test.each<[string, number, boolean]>([["1 satang under", 20301, false], ["at", 20300, true], ["1 satang over", 20299, true], ["0", 0, true]])("[BO-04] %s", (_n, m, ok) => {
    const i = deliveryInput({}, min(m));
    if (ok) expect(built(i).totals.totalSatang).toBe(23300);
    else fails(i, "below_minimum");
  });
  const OFF: [string, (c: Content) => Content][] = [
    ["not enabled", (c) => withShop(c, ["loyaltyEnabled"], false)], ["enabled unknown", (c) => withShop(c, ["loyaltyEnabled"], null)], ["a rule missing", (c) => withShop(c, ["loyalty", "rewardSatang"], null)],
  ];
  for (const [n, off] of OFF) test(`[BO-04] loyalty off (${n}): a reward is ignored, in the totals and in the total the customer must have seen`, () => {
    const p = built(pickupInput({ rewardSatang: st(2000) }, off(contentFx())));
    expect([p.totals, p.rewardUsed]).toEqual([{ subtotalSatang: 20300, discountSatang: 0, feeSatang: 0, totalSatang: 20300 }, false]);
    const d = built(deliveryInput({ rewardSatang: st(2000) }, off(contentFx())));
    expect([d.totals, d.rewardUsed]).toEqual([{ subtotalSatang: 20300, discountSatang: 0, feeSatang: 3000, totalSatang: 23300 }, false]);
    fails(pickupInput({ rewardSatang: st(2000), confirmedTotalSatang: st(18300) }, off(contentFx())), "total_changed");
    // (control) the same reward counts while the card is on
    expect(built(pickupInput({ rewardSatang: st(2000), confirmedTotalSatang: st(18300) })).totals.discountSatang).toBe(2000);
  });
  test("[BO-04] checked before the reward", () => {
    expect(built(deliveryInput({ rewardSatang: st(20300), confirmedTotalSatang: st(3000) }, min(20300))).totals).toEqual({ subtotalSatang: 20300, discountSatang: 20300, feeSatang: 3000, totalSatang: 3000 });
  });
  test("[BO-04] checked before the fee", () => { fails(deliveryInput({}, min(20301)), "below_minimum"); });
  test("[BO-04] not for pickup", () => { expect(built(pickupInput({}, min(999_999))).totals.totalSatang).toBe(20300); });
  test("[BO-04] minimum 0 and a free cart: only the fee", () => {
    const i = deliveryInput({ cart: cartOf(cartLine("l1", 0, draft("test-item-free", "test-var-only"))), confirmedTotalSatang: st(3000) }, min(0));
    expect(built(i).totals).toEqual({ subtotalSatang: 0, discountSatang: 0, feeSatang: 3000, totalSatang: 3000 });
  });
  test("[BO-04] pin and fee come from the quote, not from the shop's tiers", () => {
    const quote: Quote = { kind: "ok", pin: { lat: 1.00001, lng: 1.00002 }, distanceMeters: 2, feeSatang: st(7777) };
    const o = built(deliveryInput({ quote, confirmedTotalSatang: st(28077) }));
    expect([o.customer.pin, o.totals.feeSatang, o.totals.totalSatang]).toEqual([{ lat: 1.00001, lng: 1.00002 }, 7777, 28077]);
  });
  test("[BO-04] a quote with fee 0", () => { expect(built(deliveryInput({ quote: { ...QUOTE, feeSatang: st(0) } as Quote, confirmedTotalSatang: st(20300) })).totals.feeSatang).toBe(0); });
  for (const kind of ["not_offered", "bad_pin"] as const) test(`[BO-04] a ${kind} quote never makes an order`, () => {
    expect(built(deliveryInput()).fulfilment).toBe("delivery");
    expect(buildOrder(deliveryInput({ quote: { kind } })).ok).toBe(false);
  });
});

describe("BO-05 customer fields", () => {
  test.each<[string, string]>([
    ["0812345678", "0812345678"], ["081-234-5678", "0812345678"], ["081 234 5678", "0812345678"], ["(081) 234-5678", "0812345678"], ["+66812345678", "0812345678"], ["+66 81 234 5678", "0812345678"], ["+66-81-234-5678", "0812345678"],
    ["๐๘๑๒๓๔๕๖๗๘", "0812345678"], ["๐๘๑-๒๓๔-๕๖๗๘", "0812345678"], ["021234567", "021234567"], ["02 123 4567", "021234567"], ["(02) 123-4567", "021234567"], ["+6621234567", "021234567"],
    ["+12025550123", "+12025550123"], ["+1 (202) 555-0123", "+12025550123"], ["+12345678", "+12345678"], ["+123456789012345", "+123456789012345"],
  ])("[BO-05] phone %j", (s, want) => { expect(normalisePhone(s)).toEqual({ ok: true, value: want }); });
  test.each<[string]>([[""], [" "], ["-"], ["+"], ["12345678"], ["0"], ["01234567"], ["08123456789"], ["812345678"], ["abc"], ["081234567a"], ["081.234.5678"], ["081/2345678"], ["0812345678 ext 1"], ["++66812345678"], ["66+812345678"], ["081+2345678"],
    ["+1234567"], ["+1234567890123456"], ["０８１２３４５６７８"], ["٠٨١٢٣٤٥٦٧٨"], ["0812345678\n0899999999"], ["tel:0812345678"]])("[BO-05] phone %j is bad_phone", (s) => {
    expect(normalisePhone(s)).toEqual({ ok: false, error: "bad_phone" });
  });
  test("[BO-05] the order stores the normalised phone", () => { expect(built(deliveryInput(df({ phone: "+66 81 234 5678" }))).customer.phone).toBe("0812345678"); });
  test.each<[string, Partial<BuildInput>]>([
    ["phone", pf({ phone: "0812345678" })], ["empty phone", pf({ phone: "" })], ["address", pf({ addressDetail: "ZZFIX address" })], ["pin", { quote: QUOTE }], ["no-pin quote", { quote: { kind: "pin_required" } }],
  ])("[BO-05] pickup with %s is unexpected_field", (_n, patch) => { fails(pickupInput(patch), "unexpected_field"); });
  test("[BO-05] pickup stores no phone, address or pin", () => {
    expect(built(pickupInput(pf({ note: "ZZFIX note" }))).customer).toEqual({ name: "ZZFIX name", phone: null, addressDetail: null, pin: null, note: "ZZFIX note" });
  });
  const e = "\u{1f600}";
  test.each<[string, "name" | "addressDetail" | "note", number, BuildError]>([["name", "name", 40, "bad_name"], ["address", "addressDetail", 200, "bad_address"], ["note", "note", 200, "bad_note"]])(
    "[BO-05] %s cap is in code points, at and one over, never truncated", (_n, field, cap, err) => {
      for (const ch of ["a", "ก", e]) {
        expect(built(deliveryInput(df({ [field]: ch.repeat(cap) }))).customer[field]).toBe(ch.repeat(cap));
        fails(deliveryInput(df({ [field]: ch.repeat(cap + 1) })), err);
      }
    });
  test("[BO-05] caps apply after sanitising; what is stored is sanitised", () => {
    const o = built(deliveryInput(df({ name: `  ${"a".repeat(40)}​\n `, addressDetail: "9/9\n\"ZZFIX\"", note: "a ‮  b" })));
    expect(o.customer).toEqual({ name: "a".repeat(40), phone: "0812345678", addressDetail: "9/9 'ZZFIX'", pin: PIN, note: "a b" });
  });
  test("[BO-05] one character is enough", () => {
    expect(built(deliveryInput(df({ name: "ก", addressDetail: "1", note: "x" }))).customer).toMatchObject({ name: "ก", addressDetail: "1", note: "x" });
  });
});

describe("BO-06 payment", () => {
  const c = contentFx();
  for (const v of [false, null]) {
    test(`[BO-06] cash on delivery ${v}: cash refused, PromptPay accepted, pickup cash accepted`, () => {
      const off = withShop(c, ["delivery", "cashOnDelivery"], v);
      fails(deliveryInput(df({ payment: "cash" }), off), "payment_unavailable");
      expect(built(deliveryInput({}, off)).payment).toBe("promptpay");
      expect(built(pickupInput({}, off)).payment).toBe("cash");
    });
  }
  test("[BO-06] cash on delivery on", () => { expect(built(deliveryInput(df({ payment: "cash" }))).payment).toBe("cash"); });
  test("[BO-06] PromptPay at pickup", () => { expect(built(pickupInput(pf({ payment: "promptpay" }))).payment).toBe("promptpay"); });
  test("[BO-06] QR off without a payee name", () => { fails(pickupInput(pf({ payment: "promptpay" }), withShop(c, ["promptPay", "accountName"], null)), "payment_unavailable"); });
  const freeCart = { cart: cartOf(cartLine("l1", 0, draft("test-item-free", "test-var-only"))), confirmedTotalSatang: st(0) };
  test("[BO-06] total 0: none", () => {
    const o = built(pickupInput({ ...freeCart, ...pf({ payment: "none" }) }));
    expect([o.payment, o.totals.totalSatang, o.rewardUsed]).toEqual(["none", 0, false]);
  });
  test("[BO-06] total 0 through the reward: none", () => {
    const o = built(pickupInput({ ...pf({ payment: "none" }), rewardSatang: st(20300), confirmedTotalSatang: st(0) }));
    expect([o.payment, o.totals, o.rewardUsed]).toEqual(["none", { subtotalSatang: 20300, discountSatang: 20300, feeSatang: 0, totalSatang: 0 }, true]);
  });
  for (const payment of ["cash", "promptpay"] as const) test(`[BO-06] total 0 with ${payment}`, () => { fails(pickupInput({ ...freeCart, ...pf({ payment }) }), "payment_unavailable"); });
  test("[BO-06] total above 0 with none", () => {
    fails(pickupInput(pf({ payment: "none" })), "payment_unavailable");
    fails(deliveryInput({ ...df({ payment: "none" }), rewardSatang: st(20300), confirmedTotalSatang: st(3000) }), "payment_unavailable");
  });
});

describe("O-01 status machine", () => {
  const S = ["prepared", "line_open_requested", "text_copied", "marked_sent", "closed_on_device"] as const;
  const E = ["open_line", "copy_text", "customer_says_sent", "close_on_device"] as const;
  const table: Record<string, (string | null)[]> = {
    prepared: ["line_open_requested", "text_copied", null, "closed_on_device"],
    line_open_requested: ["line_open_requested", "text_copied", "marked_sent", "closed_on_device"],
    text_copied: ["line_open_requested", "text_copied", "marked_sent", "closed_on_device"],
    marked_sent: ["marked_sent", "marked_sent", null, "closed_on_device"],
    closed_on_device: [null, null, null, null],
  };
  for (const s of S) E.forEach((e, i) => {
    const want = table[s]![i]!;
    test(`[O-01] ${s} + ${e} = ${want ?? "not_allowed"}`, () => {
      const o: Order = freeze({ ...DELIVERY_ORDER, state: s });
      const later = NOW + 60_000;
      const r = transition(o, e, later);
      if (want === null) { expect(r).toEqual({ ok: false, error: "not_allowed" }); return; }
      expect(r).toMatchObject({ ok: true });
      // "same" does not say whether stateAt moves, so it is asserted only when the state changes
      if (r.ok) expect({ ...r.value, stateAt: want === s ? 0 : r.value.stateAt }).toEqual({ ...o, state: want, stateAt: want === s ? 0 : later });
    });
  });
  test("[O-01] nothing expires", () => {
    const tenYears = NOW + 10 * 366 * 86_400_000;
    for (const s of ["prepared", "line_open_requested", "text_copied", "marked_sent"] as const) {
      expect(transition({ ...ORDER, state: s }, "open_line", tenYears)).toMatchObject({ ok: true, value: { id: ID, createdAt: NOW } });
    }
  });
  test("[O-01] [O-03] a resend keeps the same id, lines and totals", () => {
    let o: Order = ORDER;
    for (const e of ["open_line", "open_line", "copy_text", "open_line", "customer_says_sent", "open_line", "copy_text"] as const) {
      const r = transition(o, e, NOW + 1000);
      expect(r.ok).toBe(true);
      if (r.ok) o = r.value;
      expect([o.id, o.lines, o.totals, o.createdAt]).toEqual([ID, [LINE_A, LINE_B], ORDER.totals, NOW]);
    }
    expect(o.state).toBe("marked_sent");
  });
});

describe("O-04 order id", () => {
  const bytes = (...b: number[]) => () => Uint8Array.from(b);
  test.each<[string, string]>([
    ["2026-11-28T00:00:00.000", "261128"], ["2026-11-28T23:59:59.999", "261128"], ["2026-11-29T00:00:00.000", "261129"], ["2026-11-29T06:59:59.999", "261129"],
    ["2026-12-31T23:59:59.999", "261231"], ["2027-01-01T00:00:00.000", "270101"], ["2028-02-29T12:00:00.000", "280229"], ["2028-03-01T00:00:00.000", "280301"], ["2026-01-02T03:04:05.000", "260102"],
  ])("[O-04] Bangkok time %s gives date %s", (t, d) => { expect(makeOrderId(bkk(t), bytes(0, 1, 2, 3, 4, 5))).toEqual({ ok: true, value: `CM-${d}-012345` }); });
  test("[O-04] every byte value", () => {
    const alphabet = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "A", "B", "C", "D", "E", "F", "G", "H", "J", "K", "M", "N", "P", "Q", "R", "S", "T", "V", "W", "X", "Y", "Z"];
    for (let b = 0; b < 256; b++) {
      const c = alphabet[b % 32]!;
      expect(makeOrderId(NOW, bytes(b, 0, 0, 0, 0, b))).toEqual({ ok: true, value: `CM-261128-${c}0000${c}` });
    }
  });
  test("[O-04] one byte per character, in order", () => {
    const asked: number[] = [];
    const r = makeOrderId(NOW, (n) => { asked.push(n); return Uint8Array.from([31, 30, 29, 18, 19, 20].slice(0, n)); });
    expect(asked).toEqual([6]);
    expect(r).toEqual({ ok: true, value: "CM-261128-ZYXJKM" });
  });
  test.each<[string, unknown]>([
    ["missing", undefined], ["null", null], ["throws", () => { throw new Error("ZZFIX"); }], ["returns nothing", () => undefined], ["returns too few", () => Uint8Array.from([1, 2, 3])],
  ])("[O-04] randomness %s: no_random", (_n, f) => { expect(makeOrderId(NOW, f as (n: number) => Uint8Array)).toEqual({ ok: false, error: "no_random" }); });
});

describe("BO-03 menu object", () => {
  test("[BO-03] building twice from two menus gives each menu's price", () => {
    const dear = put(menuFx(), ["items", 2, "variants", 0, "priceSatang"], 2600);
    const a = built(pickupInput({ cart: cartOf(cartLine("l1", 2550, DRAFT_B)), confirmedTotalSatang: st(2550) }));
    const b = built(pickupInput({ cart: cartOf(cartLine("l1", 2600, DRAFT_B)), confirmedTotalSatang: st(2600) }, { ...contentFx(), menu: dear as Content["menu"] }));
    expect([a.totals.totalSatang, b.totals.totalSatang]).toEqual([2550, 2600]);
  });
});
