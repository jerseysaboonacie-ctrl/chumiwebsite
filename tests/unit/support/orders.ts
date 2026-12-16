import type { BuildInput, Cart, CartLine, CheckoutForm, Content, LineDraft, Order, OrderLine, Quote, Selection } from "../../../src/contracts/index.ts";
import { bkk, contentFx, st } from "./fixtures.ts";

export const sel = (groupId: string, ...optionIds: string[]): Selection => ({ groupId, optionIds });
export const LOW = sel("test-group-level", "test-level-low");
export const draft = (itemId: string, variantId: string | null, selections: readonly Selection[] = [], qty = 1): LineDraft => ({ itemId, variantId, selections, qty });
/** item test-item-single: 45.00 baht, level low */
export const single = (qty = 1): LineDraft => draft("test-item-single", "test-var-only", [LOW], qty);
export const cartLine = (lineId: string, seen: number, d: LineDraft): CartLine =>
  ({ lineId, itemId: d.itemId, variantId: d.variantId!, selections: d.selections, qty: d.qty, seenUnitSatang: st(seen) });
export const cartOf = (...lines: CartLine[]): Cart => ({ lines });

export const bil = (th: string, en: string) => ({ th, en });
/** Written by hand. 2 x 60.25 + 10.00 + 15.50 + 3.00 each, i.e. 88.75 x 2 = 177.50; plus 25.50 x 1. Subtotal 203.00. */
export const LINE_A: OrderLine = {
  itemId: "test-item-sizes", variantId: "test-var-l", itemName: bil("ZZFIX หลายขนาด", "ZZFIX Sizes"), variantLabel: bil("ZZFIX ใหญ่", "ZZFIX L"),
  selections: [
    { groupId: "test-group-level", groupLabel: bil("ZZFIX ระดับ", "ZZFIX Level"), options: [{ id: "test-level-high", label: bil("ZZFIX มาก", "ZZFIX High"), deltaSatang: st(300) }] },
    { groupId: "test-group-extra", groupLabel: bil("ZZFIX เพิ่ม", "ZZFIX Extra"), options: [
      { id: "test-extra-a", label: bil("ZZFIX เพิ่มเอ", "ZZFIX Extra A"), deltaSatang: st(1000) },
      { id: "test-extra-b", label: bil("ZZFIX เพิ่มบี", "ZZFIX Extra B"), deltaSatang: st(1550) }] },
  ],
  unitSatang: st(8875), qty: 2, lineTotalSatang: st(17750),
};
export const LINE_B: OrderLine = {
  itemId: "test-item-plain", variantId: "test-var-only", itemName: bil("ZZFIX ธรรมดา", "ZZFIX Plain"), variantLabel: null, selections: [],
  unitSatang: st(2550), qty: 1, lineTotalSatang: st(2550),
};
export const DRAFT_A: LineDraft = draft("test-item-sizes", "test-var-l", [sel("test-group-level", "test-level-high"), sel("test-group-extra", "test-extra-a", "test-extra-b")], 2);
export const DRAFT_B: LineDraft = draft("test-item-plain", "test-var-only", [], 1);
export const CART_AB: Cart = cartOf(cartLine("l1", 8875, DRAFT_A), cartLine("l2", 2550, DRAFT_B));
export const NOW = bkk("2026-11-28T19:05:30.250");
export const ID = "CM-261128-0A1B2C";
export const PIN = { lat: 1.00636, lng: 1.00636 };
export const QUOTE: Quote = { kind: "ok", pin: PIN, distanceMeters: 1000, feeSatang: st(3000) };
export const OPEN = { kind: "open", changesAt: null } as const;

export const pickupForm: CheckoutForm = { fulfilment: "pickup", payment: "cash", name: "ZZFIX name", phone: null, addressDetail: null, note: null };
export const deliveryForm: CheckoutForm = { fulfilment: "delivery", payment: "promptpay", name: "ZZFIX name", phone: "081-234-5678", addressDetail: "ZZFIX address", note: "ZZFIX note" };
/** 203.00 baht, pickup, cash */
export const pickupInput = (patch: Partial<BuildInput> = {}, content: Content = contentFx()): BuildInput => ({
  content, cart: CART_AB, form: pickupForm, lang: "en", now: NOW, orderId: ID, openState: OPEN, quote: null, rewardSatang: st(0), confirmedTotalSatang: st(20300), ...patch });
/** 203.00 + 30.00 fee = 233.00 baht, delivery, PromptPay */
export const deliveryInput = (patch: Partial<BuildInput> = {}, content: Content = contentFx()): BuildInput => ({
  content, cart: CART_AB, form: deliveryForm, lang: "th", now: NOW, orderId: ID, openState: OPEN, quote: QUOTE, rewardSatang: st(0), confirmedTotalSatang: st(23300), ...patch });

export const ORDER: Order = {
  id: ID, revision: "0123456789ab", createdAt: NOW, lang: "en", lines: [LINE_A, LINE_B],
  totals: { subtotalSatang: st(20300), discountSatang: st(0), feeSatang: st(0), totalSatang: st(20300) },
  fulfilment: "pickup", payment: "cash", customer: { name: "ZZFIX name", phone: null, addressDetail: null, pin: null, note: null },
  rewardUsed: false, state: "prepared", stateAt: NOW, build: "test",
};
export const DELIVERY_ORDER: Order = {
  ...ORDER, lang: "th", totals: { subtotalSatang: st(20300), discountSatang: st(2000), feeSatang: st(3000), totalSatang: st(21300) },
  fulfilment: "delivery", payment: "promptpay", customer: { name: "ZZFIX name", phone: "0812345678", addressDetail: "ZZFIX address", pin: PIN, note: "ZZFIX note" }, rewardUsed: true,
};
