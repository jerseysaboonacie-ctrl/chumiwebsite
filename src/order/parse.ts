import { MAX_LINES, MAX_QTY } from "../contracts/index.ts";
import type { Bilingual, BuildKind, Cart, CartLine, EpochMs, LatLng, Order, OrderLine, OrderTotals, Satang } from "../contracts/index.ts";
import { mulSatang, toSatang } from "../core/index.ts";
import { CAP_ADDRESS, CAP_CUSTOMER_NAME, CAP_NOTE, customerText, normalisePhone } from "./customer.ts";
import { computeTotals } from "./pricing.ts";

// Readers of stored data, which anyone with the device can edit. Each copies what it accepts and gives undefined for anything else.
type Read<T> = T | undefined;
type Reader<T> = (x: unknown) => Read<T>;
type Fields = Readonly<Record<string, unknown>>;

const MAX_TIME = 8_640_000_000_000_000; // the last instant a Date can hold
const CAP_MENU_TEXT = 80;
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ORDER_ID = /^CM-[0-9]{6}-[0-9A-HJKMNP-TV-Z]{6}$/;
const REVISION = /^[0-9a-f]{12}$/;

/** An object with exactly these keys. */
function record(x: unknown, keys: readonly string[]): Read<Fields> {
  if (x === null || typeof x !== "object" || Array.isArray(x)) return undefined;
  const own = Object.keys(x);
  return own.length === keys.length && keys.every((k) => Object.hasOwn(x, k)) ? (x as Fields) : undefined;
}

function list<T>(x: unknown, min: number, max: number, read: Reader<T>): Read<T[]> {
  if (!Array.isArray(x) || x.length < min || x.length > max) return undefined;
  const out: T[] = [];
  for (const v of x as unknown[]) {
    const r = read(v);
    if (r === undefined) return undefined;
    out.push(r);
  }
  return out;
}

const matching = (test: (s: string) => boolean): Reader<string> => (x) => (typeof x === "string" && test(x) ? x : undefined);
const oneOf = <T extends string>(...allowed: readonly T[]): Reader<T> => (x) => allowed.find((a) => a === x);
const orNull = <T>(read: Reader<T>): Reader<T | null> => (x) => (x === null ? null : read(x));
const within = (limit: number, integer: boolean): Reader<number> => (x) =>
  (typeof x === "number" && Math.abs(x) <= limit && (!integer || Number.isInteger(x)) ? x : undefined); // NaN fails
const isUnique = (xs: readonly string[]): boolean => new Set(xs).size === xs.length;

const money: Reader<Satang> = (x) => {
  const r = toSatang(x);
  return r.ok ? r.value : undefined;
};
const qty: Reader<number> = (x) => (typeof x === "number" && Number.isInteger(x) && x >= 1 && x <= MAX_QTY ? x : undefined);
const id = matching((s) => s.length <= 48 && ID.test(s));
const time: Reader<EpochMs> = within(MAX_TIME, true);
const menuText = matching((s) =>
  s !== "" && s === s.trim() && s === s.normalize("NFC") && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(s) && Array.from(s).length <= CAP_MENU_TEXT);
const bilingual: Reader<Bilingual> = (x) => {
  const o = record(x, ["th", "en"]);
  const th = menuText(o?.["th"]), en = menuText(o?.["en"]);
  return th === undefined || en === undefined ? undefined : { th, en };
};

const cartLine: Reader<CartLine> = (x) => {
  const o = record(x, ["lineId", "itemId", "variantId", "selections", "qty", "seenUnitSatang"]);
  if (!o) return undefined;
  const lineId = matching((s) => s !== "")(o["lineId"]), itemId = id(o["itemId"]), variantId = id(o["variantId"]);
  const selections = list(o["selections"], 0, Infinity, (s) => {
    const f = record(s, ["groupId", "optionIds"]);
    const groupId = id(f?.["groupId"]), optionIds = list(f?.["optionIds"], 0, Infinity, id);
    return groupId === undefined || !optionIds ? undefined : { groupId, optionIds };
  });
  const n = qty(o["qty"]), seenUnitSatang = money(o["seenUnitSatang"]);
  if (lineId === undefined || itemId === undefined || variantId === undefined || !selections || n === undefined || seenUnitSatang === undefined) return undefined;
  return { lineId, itemId, variantId, selections, qty: n, seenUnitSatang };
};

export const readCart: Reader<Cart> = (x) => {
  const lines = list(record(x, ["lines"])?.["lines"], 0, MAX_LINES, cartLine);
  return lines && isUnique(lines.map((l) => l.lineId)) ? { lines } : undefined;
};

const option: Reader<OrderLine["selections"][number]["options"][number]> = (x) => {
  const o = record(x, ["id", "label", "deltaSatang"]);
  const i = id(o?.["id"]), label = bilingual(o?.["label"]), deltaSatang = money(o?.["deltaSatang"]);
  return i === undefined || !label || deltaSatang === undefined ? undefined : { id: i, label, deltaSatang };
};
const selection: Reader<OrderLine["selections"][number]> = (x) => {
  const o = record(x, ["groupId", "groupLabel", "options"]);
  const groupId = id(o?.["groupId"]), groupLabel = bilingual(o?.["groupLabel"]), options = list(o?.["options"], 1, Infinity, option);
  if (groupId === undefined || !groupLabel || !options || !isUnique(options.map((p) => p.id))) return undefined;
  return { groupId, groupLabel, options };
};
const orderLine: Reader<OrderLine> = (x) => {
  const o = record(x, ["itemId", "variantId", "itemName", "variantLabel", "selections", "unitSatang", "qty", "lineTotalSatang"]);
  if (!o) return undefined;
  const itemId = id(o["itemId"]), variantId = id(o["variantId"]), itemName = bilingual(o["itemName"]);
  const variantLabel = orNull(bilingual)(o["variantLabel"]), selections = list(o["selections"], 0, Infinity, selection);
  const unitSatang = money(o["unitSatang"]), n = qty(o["qty"]), lineTotalSatang = money(o["lineTotalSatang"]);
  if (itemId === undefined || variantId === undefined || !itemName || variantLabel === undefined || !selections
    || unitSatang === undefined || n === undefined || lineTotalSatang === undefined) return undefined;
  if (!isUnique(selections.map((s) => s.groupId))) return undefined;
  const line: OrderLine = { itemId, variantId, itemName, variantLabel, selections, unitSatang, qty: n, lineTotalSatang };
  return lineAddsUp(line) ? line : undefined;
};
function lineAddsUp(l: OrderLine): boolean {
  const total = mulSatang(l.unitSatang, l.qty);
  const deltas = l.selections.flatMap((s) => s.options).reduce((sum, o) => sum + o.deltaSatang, 0);
  return total.ok && total.value === l.lineTotalSatang && deltas <= l.unitSatang;
}

const totalsOf = (x: unknown, lines: readonly OrderLine[]): Read<OrderTotals> => {
  const o = record(x, ["subtotalSatang", "discountSatang", "feeSatang", "totalSatang"]);
  const discount = money(o?.["discountSatang"]), fee = money(o?.["feeSatang"]);
  if (!o || discount === undefined || fee === undefined) return undefined;
  const r = computeTotals(lines, discount, fee);
  return r.ok && Object.entries(r.value).every(([k, v]) => o[k] === v) ? r.value : undefined;
};

/** Text as buildOrder stores it. */
const stored = (cap: number): Reader<string> => matching((s) => customerText(s, cap) === s);
const phone = matching((s) => {
  const r = normalisePhone(s);
  return r.ok && r.value === s;
});
const point: Reader<LatLng> = (x) => {
  const o = record(x, ["lat", "lng"]);
  const lat = within(90, false)(o?.["lat"]), lng = within(180, false)(o?.["lng"]);
  return lat === undefined || lng === undefined ? undefined : { lat, lng };
};
const customerOf = (x: unknown, fulfilment: Order["fulfilment"]): Read<Order["customer"]> => {
  const o = record(x, ["name", "phone", "addressDetail", "pin", "note"]);
  if (!o) return undefined;
  const name = stored(CAP_CUSTOMER_NAME)(o["name"]), note = orNull(stored(CAP_NOTE))(o["note"]);
  if (name === undefined || note === undefined) return undefined;
  if (fulfilment === "pickup") {
    return o["phone"] === null && o["addressDetail"] === null && o["pin"] === null ? { name, phone: null, addressDetail: null, pin: null, note } : undefined;
  }
  const tel = phone(o["phone"]), addressDetail = stored(CAP_ADDRESS)(o["addressDetail"]), pin = point(o["pin"]);
  return tel === undefined || addressDetail === undefined || !pin ? undefined : { name, phone: tel, addressDetail, pin, note };
};

/** A whole order of this build, with sums that hold. */
export function readOrder(x: unknown, build: BuildKind): Read<Order> {
  const o = record(x, ["id", "revision", "createdAt", "lang", "lines", "totals", "fulfilment", "payment", "customer", "rewardUsed", "state", "stateAt", "build"]);
  if (!o || o["build"] !== build) return undefined;
  const orderId = matching((s) => ORDER_ID.test(s))(o["id"]), revision = matching((s) => REVISION.test(s))(o["revision"]);
  const createdAt = time(o["createdAt"]), stateAt = time(o["stateAt"]), lang = oneOf("th", "en")(o["lang"]);
  const state = oneOf("prepared", "line_open_requested", "text_copied", "marked_sent", "closed_on_device")(o["state"]);
  const fulfilment = oneOf("pickup", "delivery")(o["fulfilment"]), payment = oneOf("promptpay", "cash", "none")(o["payment"]);
  const lines = list(o["lines"], 1, MAX_LINES, orderLine);
  if (orderId === undefined || revision === undefined || createdAt === undefined || stateAt === undefined || !lang || !state
    || !fulfilment || !payment || !lines) return undefined;
  const totals = totalsOf(o["totals"], lines), customer = customerOf(o["customer"], fulfilment);
  if (!totals || !customer) return undefined;
  const rewardUsed = totals.discountSatang > 0;
  if (o["rewardUsed"] !== rewardUsed) return undefined;
  if (fulfilment === "pickup" && totals.feeSatang !== 0) return undefined;
  if ((payment === "none") !== (totals.totalSatang === 0)) return undefined;
  return { id: orderId, revision, createdAt, lang, lines, totals, fulfilment, payment, customer, rewardUsed, state, stateAt, build };
}
