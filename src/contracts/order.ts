import type { Bilingual, BuildKind, EpochMs, Lang, LatLng } from "./base.ts";
import type { Content } from "./capabilities.ts";
import type { Quote } from "./delivery.ts";
import type { OpenState } from "./hours.ts";
import type { Id } from "./menu.ts";
import type { Satang } from "./money.ts";

export const MAX_LINES = 30;

export interface Selection { readonly groupId: Id; readonly optionIds: readonly Id[] }
export interface LineDraft { readonly itemId: Id; readonly variantId: Id | null; readonly selections: readonly Selection[]; readonly qty: number }
export interface CartLine {
  readonly lineId: string; readonly itemId: Id; readonly variantId: Id; readonly selections: readonly Selection[];
  readonly qty: number; readonly seenUnitSatang: Satang;
}
export interface Cart { readonly lines: readonly CartLine[] }
export type Fulfilment = "pickup" | "delivery";
/** none iff total = 0 */
export type PaymentMethod = "promptpay" | "cash" | "none";
export interface CheckoutForm {
  readonly fulfilment: Fulfilment; readonly payment: PaymentMethod;
  readonly name: string; readonly phone: string | null; readonly addressDetail: string | null; readonly note: string | null;
}
export interface OrderLine {
  readonly itemId: Id; readonly variantId: Id; readonly itemName: Bilingual; readonly variantLabel: Bilingual | null;
  readonly selections: readonly {
    readonly groupId: Id; readonly groupLabel: Bilingual;
    readonly options: readonly { readonly id: Id; readonly label: Bilingual; readonly deltaSatang: Satang }[];
  }[];
  readonly unitSatang: Satang; readonly qty: number; readonly lineTotalSatang: Satang;
}
export interface OrderTotals {
  readonly subtotalSatang: Satang; readonly discountSatang: Satang; readonly feeSatang: Satang; readonly totalSatang: Satang;
}
export type OrderState = "prepared" | "line_open_requested" | "text_copied" | "marked_sent" | "closed_on_device";
export interface Order {
  readonly id: string; readonly revision: string; readonly createdAt: EpochMs; readonly lang: Lang;
  readonly lines: readonly OrderLine[]; readonly totals: OrderTotals; readonly fulfilment: Fulfilment; readonly payment: PaymentMethod;
  readonly customer: {
    readonly name: string; readonly phone: string | null; readonly addressDetail: string | null;
    readonly pin: LatLng | null; readonly note: string | null;
  };
  readonly rewardUsed: boolean; readonly state: OrderState; readonly stateAt: EpochMs;
  readonly build: BuildKind;
}

export interface LineError {
  readonly groupId: Id | null;
  readonly code: "unknown_item" | "choose_variant" | "unknown_variant" | "unavailable"
    | "unknown_group" | "group_not_applicable" | "unknown_option" | "option_unavailable" | "duplicate_option"
    | "too_few" | "too_many" | "bad_qty" | "overflow";
}
export interface LinePrice {
  readonly unitSatang: Satang | null; readonly lineTotalSatang: Satang | null;
  readonly line: OrderLine | null; readonly errors: readonly LineError[];
}
export interface RepricedLine {
  readonly line: CartLine;
  readonly result:
    | { readonly kind: "ok"; readonly priced: OrderLine }
    | { readonly kind: "price_changed"; readonly priced: OrderLine; readonly was: Satang }
    | { readonly kind: "invalid"; readonly errors: readonly LineError[] };
}
export type BuildError = "ordering_off" | "empty_cart" | "lines_changed" | "line_invalid" | "bad_name" | "bad_phone" | "bad_address"
  | "bad_note" | "unexpected_field" | "fulfilment_unavailable" | "payment_unavailable" | "pin_required" | "outside_radius"
  | "below_minimum" | "total_changed" | "overflow";
export interface BuildInput {
  readonly content: Content; readonly cart: Cart; readonly form: CheckoutForm; readonly lang: Lang; readonly now: EpochMs; readonly orderId: string;
  readonly openState: OpenState;
  /** from quoteDelivery; null for pickup */
  readonly quote: Quote | null;
  readonly rewardSatang: Satang; readonly confirmedTotalSatang: Satang;
}
export type OrderEvent = "open_line" | "copy_text" | "customer_says_sent" | "close_on_device";
