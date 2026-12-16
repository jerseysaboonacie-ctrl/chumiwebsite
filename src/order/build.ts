import { MAX_LINES } from "../contracts/index.ts";
import type {
  BuildError, BuildInput, Capabilities, EpochMs, Fulfilment, Order, OrderEvent, OrderLine, OrderState, PaymentMethod, Quote, Result, Satang,
} from "../contracts/index.ts";
import { meetsMinimum } from "../core/index.ts";
import { getCapabilities } from "./capabilities.ts";
import { CAP_ADDRESS, CAP_CUSTOMER_NAME, CAP_NOTE, customerText, normalisePhone } from "./customer.ts";
import { computeTotals, repriceCart } from "./pricing.ts";

export { normalisePhone } from "./customer.ts";

const ZERO = 0 as Satang;
const BANGKOK_OFFSET_MS = 7 * 3_600_000; // no daylight saving time
const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const ID_CHARACTERS = 6;

/** CONTRACTS 4.3. A reference, not proof. */
export function makeOrderId(now: EpochMs, randomBytes: (n: number) => Uint8Array): Result<string, "no_random"> {
  let bytes: unknown;
  try { bytes = randomBytes(ID_CHARACTERS); } catch { return { ok: false, error: "no_random" }; }
  if (!(bytes instanceof Uint8Array) || bytes.length < ID_CHARACTERS) return { ok: false, error: "no_random" };
  const bangkok = new Date(now + BANGKOK_OFFSET_MS); // read through its UTC fields only
  if (Number.isNaN(bangkok.getTime())) return { ok: false, error: "no_random" }; // no date, no ID
  const two = (n: number): string => String(n % 100).padStart(2, "0");
  const date = two(bangkok.getUTCFullYear()) + two(bangkok.getUTCMonth() + 1) + two(bangkok.getUTCDate());
  const random = Array.from(bytes.subarray(0, ID_CHARACTERS), (b) => CROCKFORD.charAt(b & 31)).join("");
  return { ok: true, value: `CM-${date}-${random}` };
}

/** The current prices of the cart, or what is wrong with it. */
function orderLines(i: BuildInput): Result<OrderLine[], BuildError[]> {
  if (i.cart.lines.length === 0) return { ok: false, error: ["empty_cart"] };
  const results = repriceCart(i.cart, i.content.menu).map((r) => r.result);
  const errors = new Set<BuildError>();
  if (results.length > MAX_LINES) errors.add("line_invalid");
  for (const r of results) {
    if (r.kind === "price_changed") errors.add("lines_changed");
    if (r.kind === "invalid") errors.add(r.errors.every((e) => e.code === "overflow") ? "overflow" : "line_invalid");
  }
  if (errors.size > 0) return { ok: false, error: [...errors] };
  return { ok: true, value: results.flatMap((r) => (r.kind === "invalid" ? [] : [r.priced])) };
}

const isOffered = (c: Capabilities, f: Fulfilment): boolean => (f === "pickup" ? c.pickup : c.delivery);

/** `none` depends on the total only, and is judged there. */
function takesPayment(c: Capabilities, f: Fulfilment, p: PaymentMethod): boolean {
  if (p === "none") return true;
  if (p === "promptpay") return c.promptPay;
  return f === "pickup" ? c.cashPickup : c.cashDelivery;
}

/** Why there is no pin and fee for this delivery. */
function quoteError(q: Quote | null): BuildError | null {
  if (q === null) return "pin_required";
  switch (q.kind) {
    case "ok": return null;
    case "not_offered": return "fulfilment_unavailable";
    case "outside_radius": return "outside_radius";
    case "pin_required": case "bad_pin": return "pin_required";
  }
}

/** CONTRACTS 4.5. Independent errors are reported together; what depends on a failed part is not judged. */
export function buildOrder(i: BuildInput): Result<Order, BuildError[]> {
  const { content, form, quote } = i;
  const caps = getCapabilities(content, i.openState);
  if (!caps.ordering.on) return { ok: false, error: ["ordering_off"] };
  const errors = new Set<BuildError>();
  const isDelivery = form.fulfilment === "delivery";

  const name = customerText(form.name, CAP_CUSTOMER_NAME);
  if (name === null) errors.add("bad_name");
  const note = form.note === null ? null : customerText(form.note, CAP_NOTE);
  if (form.note !== null && note === null) errors.add("bad_note");
  let phone: string | null = null, addressDetail: string | null = null;
  if (isDelivery) {
    const p = normalisePhone(customerText(form.phone ?? "", Infinity) ?? "");
    if (p.ok) phone = p.value;
    else errors.add("bad_phone");
    addressDetail = customerText(form.addressDetail ?? "", CAP_ADDRESS);
    if (addressDetail === null) errors.add("bad_address");
  } else if (form.phone !== null || form.addressDetail !== null || quote !== null) errors.add("unexpected_field");

  const offered = isOffered(caps, form.fulfilment);
  const noQuote = isDelivery ? quoteError(quote) : null;
  if (!offered) errors.add("fulfilment_unavailable");
  else {
    if (!takesPayment(caps, form.fulfilment, form.payment)) errors.add("payment_unavailable");
    if (noQuote) errors.add(noQuote);
  }
  // Loyalty that is not configured gives no discount (0.3).
  const rewardSatang = caps.loyalty ? i.rewardSatang : ZERO;
  const delivered = isDelivery && quote?.kind === "ok" ? quote : null;
  const feeSatang = delivered ? delivered.feeSatang : ZERO;

  const lines = orderLines(i);
  if (!lines.ok) lines.error.forEach((e) => errors.add(e));
  const goods = lines.ok ? computeTotals(lines.value, ZERO, ZERO) : null;
  const totals = lines.ok ? computeTotals(lines.value, rewardSatang, feeSatang) : null;
  if (goods?.ok === false || totals?.ok === false) errors.add("overflow");
  if (goods?.ok && offered && isDelivery) {
    const minimum = content.shop.delivery.minimumSatang;
    if (minimum === null || !meetsMinimum(goods.value.subtotalSatang, minimum)) errors.add("below_minimum");
  }
  if (totals?.ok && offered && !noQuote) {
    const { totalSatang } = totals.value;
    if ((totalSatang === 0) !== (form.payment === "none")) errors.add("payment_unavailable");
    if (totalSatang !== i.confirmedTotalSatang) errors.add("total_changed");
  }

  if (errors.size > 0 || name === null || !lines.ok || !totals?.ok) return { ok: false, error: [...errors] };
  return {
    ok: true,
    value: {
      id: i.orderId, revision: content.revision, createdAt: i.now, lang: i.lang, lines: lines.value, totals: totals.value,
      fulfilment: form.fulfilment, payment: form.payment,
      customer: { name, phone, addressDetail, pin: delivered && { lat: delivered.pin.lat, lng: delivered.pin.lng }, note },
      rewardUsed: totals.value.discountSatang > 0, state: "prepared", stateAt: i.now, build: content.build,
    },
  };
}

/** CONTRACTS 4.6. An event that is not listed is not allowed. */
const NEXT: Readonly<Record<OrderState, Readonly<Partial<Record<OrderEvent, OrderState>>>>> = {
  prepared: { open_line: "line_open_requested", copy_text: "text_copied", close_on_device: "closed_on_device" },
  line_open_requested: {
    open_line: "line_open_requested", copy_text: "text_copied", customer_says_sent: "marked_sent", close_on_device: "closed_on_device",
  },
  text_copied: {
    open_line: "line_open_requested", copy_text: "text_copied", customer_says_sent: "marked_sent", close_on_device: "closed_on_device",
  },
  marked_sent: { open_line: "marked_sent", copy_text: "marked_sent", close_on_device: "closed_on_device" },
  closed_on_device: {},
};

/** "Same" leaves the order as it is, `stateAt` included. */
export function transition(o: Order, e: OrderEvent, now: EpochMs): Result<Order, "not_allowed"> {
  const state = NEXT[o.state][e];
  if (state === undefined) return { ok: false, error: "not_allowed" };
  return { ok: true, value: state === o.state ? { ...o } : { ...o, state, stateAt: now } };
}
