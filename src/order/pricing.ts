import { MAX_LINES, MAX_QTY } from "../contracts/index.ts";
import type {
  Bilingual, Cart, CartLine, Id, LineDraft, LineError, LinePrice, Menu, MenuItem, MoneyError, Option, OptionGroup, OrderLine, OrderTotals,
  RepricedLine, Result, Satang, Selection, Variant,
} from "../contracts/index.ts";
import { addSatang, mulSatang, subSatang, toSatang } from "../core/index.ts";

type Binding = MenuItem["optionGroups"][number];
type PricedOption = Option & { readonly deltaSatang: Satang };

const ZERO = 0 as Satang;
const isQty = (n: number): boolean => Number.isInteger(n) && n >= 1 && n <= MAX_QTY;
const isSelectable = (o: Option): o is PricedOption => o.available && o.deltaSatang !== null;
const groupOf = (menu: Menu, id: Id): OptionGroup | undefined => menu.optionGroups.find((g) => g.id === id);
const boundTo = (b: Binding, v: Variant): boolean => b.variantIds === null || b.variantIds.includes(v.id);
/** Text of its own, so that an order shares nothing with the menu object. */
const copy = (b: Bilingual): Bilingual => ({ th: b.th, en: b.en });

/** Any failed step counts as too much money: prices of a valid menu cannot fail in another way. Null = overflow. */
function sum(start: Satang, parts: readonly Satang[]): Satang | null {
  let total = start;
  for (const p of parts) {
    const r = addSatang(total, p);
    if (!r.ok) return null;
    total = r.value;
  }
  return total;
}

/** CONTRACTS 0.8 h: no choice is needed on an item with one variant. */
function variantOf(item: MenuItem, variantId: Id | null): Variant | undefined {
  if (variantId !== null) return item.variants.find((v) => v.id === variantId);
  return item.variants.length === 1 ? item.variants[0] : undefined;
}

/** Every group applying to the variant can still be chosen. A group that is not in the menu cannot. */
function groupsCanBeFilled(menu: Menu, item: MenuItem, v: Variant): boolean {
  return item.optionGroups.every((b) => {
    if (!boundTo(b, v)) return true;
    const g = groupOf(menu, b.groupId);
    return g !== undefined && g.options.filter(isSelectable).length >= g.min;
  });
}

const isOnSale = (item: MenuItem, v: Variant): boolean => item.available && v.available && v.priceSatang !== null;
const isVariantOrderable = (menu: Menu, item: MenuItem, v: Variant): boolean => isOnSale(item, v) && groupsCanBeFilled(menu, item, v);

/** One list per group. An empty list is the same as no choice. */
function chosenByGroup(selections: readonly Selection[]): Map<Id, readonly Id[]> {
  const m = new Map<Id, readonly Id[]>();
  for (const s of selections) if (s.optionIds.length > 0) m.set(s.groupId, [...(m.get(s.groupId) ?? []), ...s.optionIds]);
  return m;
}

/** CONTRACTS 4.4: the only pricing function. Every price comes from `menu`. */
export function priceLine(menu: Menu, d: LineDraft): LinePrice {
  const errors: LineError[] = [];
  const add = (code: LineError["code"], groupId: Id | null = null): void => { errors.push({ groupId, code }); };
  const failed = (unitSatang: Satang | null = null): LinePrice => ({ unitSatang, lineTotalSatang: null, line: null, errors });

  const item = menu.items.find((i) => i.id === d.itemId);
  if (!item) add("unknown_item");
  if (!isQty(d.qty)) add("bad_qty");
  if (!item) return failed();

  const variant = variantOf(item, d.variantId);
  if (!variant) add(d.variantId === null ? "choose_variant" : "unknown_variant");
  if (variant ? !isVariantOrderable(menu, item, variant) : !item.available) add("unavailable");

  const chosen = chosenByGroup(d.selections);
  for (const groupId of chosen.keys()) {
    const binding = item.optionGroups.find((b) => b.groupId === groupId);
    if (!groupOf(menu, groupId)) add("unknown_group", groupId);
    else if (!binding || (variant && !boundTo(binding, variant))) add("group_not_applicable", groupId);
  }

  const selections: OrderLine["selections"][number][] = [];
  const deltas: Satang[] = [];
  for (const b of item.optionGroups) {
    const g = groupOf(menu, b.groupId);
    const applies = variant ? boundTo(b, variant) : b.variantIds === null;
    if (!g || !applies) continue;
    const ids = chosen.get(g.id) ?? [];
    const options = g.options.filter((o) => ids.includes(o.id));
    const selectable = options.filter(isSelectable);
    if (ids.some((id) => !g.options.some((o) => o.id === id))) add("unknown_option", g.id);
    if (selectable.length < options.length) add("option_unavailable", g.id);
    if (new Set(ids).size < ids.length) add("duplicate_option", g.id);
    if (options.length < g.min) add("too_few", g.id);
    if (options.length > g.max) add("too_many", g.id);
    deltas.push(...selectable.map((o) => o.deltaSatang));
    if (selectable.length > 0) {
      selections.push({
        groupId: g.id, groupLabel: copy(g.label),
        options: selectable.map((o) => ({ id: o.id, label: copy(o.label), deltaSatang: o.deltaSatang })),
      });
    }
  }

  if (!variant || variant.priceSatang === null) return failed();
  if (errors.some((e) => e.code !== "too_few" && e.code !== "bad_qty")) return failed();
  const unitSatang = sum(variant.priceSatang, deltas);
  if (unitSatang === null) add("overflow");
  if (unitSatang === null || errors.some((e) => e.code === "bad_qty")) return failed(unitSatang);
  const lineTotal = mulSatang(unitSatang, d.qty);
  if (!lineTotal.ok) {
    add("overflow");
    return failed(unitSatang);
  }
  const line: OrderLine = {
    itemId: item.id, variantId: variant.id, itemName: copy(item.name), variantLabel: variant.label && copy(variant.label),
    selections, unitSatang, qty: d.qty, lineTotalSatang: lineTotal.value,
  };
  return { unitSatang, lineTotalSatang: lineTotal.value, line: errors.length === 0 ? line : null, errors };
}

/** While no variant is chosen, a group that applies to some variant is kept. */
export function pruneSelections(menu: Menu, d: LineDraft): LineDraft {
  const item = menu.items.find((i) => i.id === d.itemId);
  const variant = item && variantOf(item, d.variantId);
  const selections = d.selections.flatMap((s): Selection[] => {
    const binding = item?.optionGroups.find((b) => b.groupId === s.groupId);
    const group = groupOf(menu, s.groupId);
    if (!binding || !group || (variant && !boundTo(binding, variant))) return [];
    const optionIds = s.optionIds.filter((id) => group.options.some((o) => o.id === id && isSelectable(o)));
    return optionIds.length > 0 ? [{ groupId: s.groupId, optionIds }] : [];
  });
  return { itemId: d.itemId, variantId: d.variantId, selections, qty: d.qty };
}

/** CONTRACTS 2.3. */
export function isOrderable(menu: Menu, item: MenuItem): boolean {
  return item.variants.some((v) => isVariantOrderable(menu, item, v));
}

/** The variant's price with the cheapest options it requires. */
function startingPrice(menu: Menu, item: MenuItem, v: Variant): Satang | null {
  const required = item.optionGroups.filter((b) => boundTo(b, v)).flatMap((b) => {
    const g = groupOf(menu, b.groupId);
    if (!g) return [];
    return g.options.filter(isSelectable).map((o) => o.deltaSatang).sort((a, z) => a - z).slice(0, g.min);
  });
  return v.priceSatang === null ? null : sum(v.priceSatang, required);
}

/** CONTRACTS 0.8 k: the lowest price, over the orderable variants, of a variant with its own cheapest required choices. */
export function fromPrice(menu: Menu, item: MenuItem): Satang | null {
  const prices = item.variants.filter((v) => isVariantOrderable(menu, item, v)).map((v) => startingPrice(menu, item, v)).filter((p) => p !== null);
  return prices.reduce<Satang | null>((m, p) => (m === null || p < m ? p : m), null);
}

/** Equal choices give equal text, whatever their order. */
function choiceKey(selections: readonly Selection[]): string {
  const groups = [...chosenByGroup(selections)].map(([g, ids]): [Id, Id[]] => [g, [...ids].sort()]);
  return JSON.stringify(groups.sort(([a], [z]) => (a < z ? -1 : 1)));
}

export function addLine(cart: Cart, menu: Menu, d: LineDraft, newId: string): Result<Cart, LineError[] | "cart_full"> {
  const { line, errors } = priceLine(menu, d);
  if (!line) return { ok: false, error: [...errors] };
  const selections = line.selections.map((s) => ({ groupId: s.groupId, optionIds: s.options.map((o) => o.id) }));
  const key = choiceKey(selections);
  const same = cart.lines.findIndex((l) =>
    l.itemId === line.itemId && l.variantId === line.variantId && l.seenUnitSatang === line.unitSatang && choiceKey(l.selections) === key);
  const old = cart.lines[same];
  if (old) {
    const qty = old.qty + line.qty;
    const merged = priceLine(menu, { ...d, qty });
    if (!merged.line) return { ok: false, error: [...merged.errors] };
    return { ok: true, value: { lines: cart.lines.with(same, { ...old, qty }) } };
  }
  if (cart.lines.length >= MAX_LINES) return { ok: false, error: "cart_full" };
  const added: CartLine = {
    lineId: newId, itemId: line.itemId, variantId: line.variantId, selections, qty: line.qty, seenUnitSatang: line.unitSatang,
  };
  return { ok: true, value: { lines: [...cart.lines, added] } };
}

export function setQty(cart: Cart, lineId: string, qty: number): Result<Cart, "bad_qty" | "unknown_line"> {
  if (qty !== 0 && !isQty(qty)) return { ok: false, error: "bad_qty" };
  if (!cart.lines.some((l) => l.lineId === lineId)) return { ok: false, error: "unknown_line" };
  const lines = qty === 0 ? cart.lines.filter((l) => l.lineId !== lineId) : cart.lines.map((l) => (l.lineId === lineId ? { ...l, qty } : l));
  return { ok: true, value: { lines } };
}

export function repriceCart(cart: Cart, menu: Menu): RepricedLine[] {
  return cart.lines.map((line): RepricedLine => {
    const { line: priced, errors } = priceLine(menu, line);
    if (!priced) return { line, result: { kind: "invalid", errors } };
    if (priced.unitSatang === line.seenUnitSatang) return { line, result: { kind: "ok", priced } };
    return { line, result: { kind: "price_changed", priced, was: line.seenUnitSatang } };
  });
}

export function acceptPrices(cart: Cart, menu: Menu): Cart {
  return {
    lines: repriceCart(cart, menu).flatMap(({ line, result }) =>
      (result.kind === "invalid" ? [] : [{ ...line, seenUnitSatang: result.priced.unitSatang }])),
  };
}

/** CONTRACTS 1.4, steps 3 and 5 to 8. */
export function computeTotals(lines: readonly OrderLine[], rewardSatang: Satang, feeSatang: Satang): Result<OrderTotals, MoneyError> {
  let subtotal = ZERO;
  for (const l of lines) {
    const r = addSatang(subtotal, l.lineTotalSatang);
    if (!r.ok) return r;
    subtotal = r.value;
  }
  const reward = toSatang(rewardSatang);
  if (!reward.ok) return reward;
  const fee = toSatang(feeSatang);
  if (!fee.ok) return fee;
  const discount = reward.value < subtotal ? reward.value : subtotal;
  const goods = subSatang(subtotal, discount);
  if (!goods.ok) return goods;
  const total = addSatang(goods.value, fee.value);
  if (!total.ok) return total;
  return { ok: true, value: { subtotalSatang: subtotal, discountSatang: discount, feeSatang: fee.value, totalSatang: total.value } };
}
