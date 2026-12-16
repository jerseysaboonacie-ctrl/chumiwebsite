import { AnimatePresence, m } from "motion/react";
import { useMemo, useRef, useState } from "react";
import type { CSSProperties, JSX } from "react";
import { images } from "../../content/index.ts";
import { MAX_LINES, MAX_QTY, TEST_IDS } from "../../contracts/index.ts";
import type { Cart, Id, LineDraft, MenuItem, OptionGroup, Selection, Variant } from "../../contracts/index.ts";
import { addLine, isOrderable, priceLine, pruneSelections } from "../../order/index.ts";
import { useApp } from "../context.ts";
import { boxOf } from "../fx.ts";
import { click } from "../sound.ts";
import { CheckIcon, Sparkle } from "../icons.tsx";
import { LayerFrame } from "../Layer.tsx";
import { isStill, OWN_CLOCK, SPRING, useStill } from "../motion.ts";
import { cupOf } from "../boba/recipes.ts";
import { notesFor } from "../notes.ts";
import { Picture } from "../Picture.tsx";
import { CupStage } from "./CupStage.tsx";
import { ACCENT, CHOICE, ERROR, Go, MenuComingSoon, OrderingOffNotice, Pop, QtyInput, readQty } from "../ui.tsx";

const only = <X,>(all: readonly X[]): X | undefined => (all.length === 1 ? all[0] : undefined);
function newLineId(cart: Cart): string {
  let n = 1;
  while (cart.lines.some((l) => l.lineId === `line-${n}`)) n++;
  return `line-${n}`;
}
const SHORT = 5;

/** The head of one step: its number when it must be answered, as on the printed menu ("1. Choose your tea"). */
function StepHead({ n, title, rule }: { readonly n: number | null; readonly title: string; readonly rule: JSX.Element | string | null }): JSX.Element {
  return (
    <span className="group-head">
      {n !== null && <span className="group-n" aria-hidden="true">{n}</span>}
      <span>
        <span className="group-title">{title}</span>
        {rule !== null && <span className="group-rule">{rule}</span>}
      </span>
    </span>
  );
}

function Group({ group, chosen, missing, n, onChoose }: { readonly group: OptionGroup; readonly chosen: readonly Id[]; readonly missing: boolean; readonly n: number | null; readonly onChoose: (ids: readonly Id[]) => void }): JSX.Element {
  const { t, say, money } = useApp();
  const { min, max, options } = group;
  const single = group.selection === "single", full = !single && chosen.length >= max;
  const rule = min === 0 ? t("item.chooseUpTo", { max: String(max) }) : min === max ? t("item.chooseExactly", { count: String(min) }) : t("item.chooseBetween", { min: String(min), max: String(max) });
  const pick = (id: Id): void => {
    if (chosen.includes(id)) onChoose(chosen.filter((x) => x !== id));
    else onChoose(single ? [id] : [...chosen, id]);
  };
  // One of several at no extra price reads best as a row of chips or as tiles; anything with a price is a list with the price at the right.
  const free = single && options.every((o) => o.deltaSatang === 0 && o.available);
  const kind = !free ? "rows" : options.length <= SHORT && options.every((o) => o.description === null && say(o.label).length <= SHORT) ? "segments" : "tiles";
  return (
    <fieldset className="group" aria-describedby={missing ? `missing-${group.id}` : undefined}>
      <legend className="mb-2.5">
        <StepHead n={n} title={say(group.label)} rule={<>{min > 0 ? t("item.required") : t("item.optional")}<span aria-hidden="true">{" · "}</span><span className="sr">{", "}</span>{rule}</>} />
      </legend>
      <div className="opts" data-kind={kind} style={kind === "segments" ? ({ "--n": options.length } as CSSProperties) : undefined}>
        {options.map((o) => {
          const on = chosen.includes(o.id), selectable = o.available && o.deltaSatang !== null;
          const price = o.deltaSatang === null ? t("item.optionAskShop") : o.deltaSatang === 0 ? t("item.noExtraCharge") : t("item.delta", { amount: money(o.deltaSatang) });
          return (
            <label key={o.id} data-testid={`${TEST_IDS.optionPrefix}${group.id}-${o.id}`} className={CHOICE}>
              {/* An optional single choice can be taken back, which a radio button cannot. */}
              <input type={single && min > 0 ? "radio" : "checkbox"} name={`group-${group.id}`} checked={on}
                disabled={!selectable || (full && !on)} onChange={() => { pick(o.id); }} />
              {kind === "rows" && <span className="tick" data-square={single && min > 0 ? undefined : ""}><CheckIcon size={16} /></span>}
              <Picture file={images[`${group.id}/${o.id}`]} className="opt-thumb" />
              <span className="choice-main">
                <span>{say(o.label)}</span>
                {o.description && <span className="choice-sub">{say(o.description)}</span>}
                {!selectable && <span className="choice-sub">{t("item.optionUnavailable")}</span>}
              </span>
              {kind === "rows" && <span className={o.deltaSatang !== null && o.deltaSatang > 0 ? "choice-extra" : "choice-sub"}>{price}</span>}
            </label>
          );
        })}
      </div>
      {missing && <p id={`missing-${group.id}`} className="hint">{t("item.error.too_few")}</p>}
    </fieldset>
  );
}

function Builder({ item }: { readonly item: MenuItem }): JSX.Element {
  const { content, caps, device, closeLayer, fx, t, say, money } = useApp();
  const { menu } = content;
  const [variantId, setVariantId] = useState<Id | null>(only(item.variants)?.id ?? null);
  const [selections, setSelections] = useState<readonly Selection[]>([]);
  const [qtyText, setQtyText] = useState("1");
  const [message, setMessage] = useState<"none" | "full" | "badQty">("none");
  const [live3d, setLive3d] = useState(false);
  const cup = useRef<HTMLImageElement | null>(null);
  const still = useStill();

  const qty = readQty(qtyText);
  const draft: LineDraft = { itemId: item.id, variantId, selections, qty };
  const price = priceLine(menu, draft);
  const variant = item.variants.find((v) => v.id === variantId);
  const orderable = isOrderable(menu, item);
  const groups = item.optionGroups.flatMap((b) => {
    const applies = b.variantIds === null || (variantId !== null && b.variantIds.includes(variantId));
    const g = menu.optionGroups.find((x) => x.id === b.groupId);
    return applies && g ? [g] : [];
  });
  const missing = (g: OptionGroup): boolean => price.errors.some((e) => e.code === "too_few" && e.groupId === g.id);
  // The 3D cup follows the answers: the variant is one required step when there are several.
  const total = groups.filter((g) => g.min > 0).length + (item.variants.length > 1 ? 1 : 0);
  const done = total - groups.filter((g) => g.min > 0 && missing(g)).length - (item.variants.length > 1 && variantId === null ? 1 : 0);
  const recipe = useMemo(() => cupOf(item.id, variantId, selections, { done, total }), [item.id, variantId, selections, done, total]);

  const change = (next: { variantId?: Id; selections?: readonly Selection[] }): void => {
    const pruned = pruneSelections(menu, { ...draft, ...next });
    setVariantId(pruned.variantId);
    setSelections(pruned.selections);
    setMessage("none");
  };
  const choose = (groupId: Id, optionIds: readonly Id[]): void => { change({ selections: [...selections.filter((s) => s.groupId !== groupId), { groupId, optionIds }] }); };
  const canChoose = (v: Variant): boolean => !priceLine(menu, { itemId: item.id, variantId: v.id, selections: [], qty: 1 }).errors.some((e) => e.code === "unavailable");
  const file = images[`${item.id}/${variantId ?? ""}`] ?? images[item.id];
  const add = (): void => {
    const r = device.changeCart((cart) => addLine(cart, menu, draft, newLineId(cart)));
    if (!r.ok) { setMessage(r.error === "cart_full" ? "full" : "badQty"); return; }
    // The drink has gone into the cart: the builder gives way to the page, and the toast says so (PLAN-UI 4, rows 17 and 19).
    click("add");
    fx.added(file !== undefined && cup.current && !isStill() ? { file, from: boxOf(cup.current) } : null);
    closeLayer();
  };
  const askShop = item.variants.every((v) => v.priceSatang === null);
  const many = item.variants.length > 1, pictured = many && item.variants.every((v) => images[`${item.id}/${v.id}`] !== undefined);
  // Steps that must be answered are numbered in the order they come.
  const numbers = new Map<Id, number>();
  for (const g of groups) if (g.min > 0) numbers.set(g.id, numbers.size + (many ? 2 : 1));

  const bar = orderable && (
    <>
      <div className="bar-notes">
        {/* One line at a time: each step says its own in its place, and this names the next one that is still open. */}
        {price.errors.some((e) => e.code === "choose_variant") ? <p className="hint">{t("item.error.choose_variant")}</p>
          : groups.filter(missing).slice(0, 1).map((g) => <p key={g.id} className="hint">{t("item.missingChoice", { group: say(g.label) })}</p>)}
        {price.errors.some((e) => e.code === "overflow") && <p className={`${ERROR} t-small`}>{t("item.error.overflow")}</p>}
        <div role="status">
          {message === "full" && <p className={`${ERROR} t-small`}>{t("item.cartFull", { max: String(MAX_LINES) })}</p>}
          {message === "badQty" && <p className={`${ERROR} t-small`}>{t("item.error.bad_qty")}</p>}
        </div>
      </div>
      <div className="bar-row">
        <QtyInput label={t("item.qty")} labelHidden value={qtyText} min={1} max={MAX_QTY} valid={qty >= 1 && qty <= MAX_QTY} onChange={(text) => { setQtyText(text); setMessage("none"); }} />
        <p className="bar-price">
          <span className="bar-label">{price.line || price.lineTotalSatang === null ? t("item.price") : t("item.priceSoFar")}</span>
          <Pop on={price.lineTotalSatang === null ? "" : money(price.lineTotalSatang)}><output aria-live="polite" data-testid={TEST_IDS.itemPrice} className="price price-lg">{price.lineTotalSatang === null ? "–" : money(price.lineTotalSatang)}</output></Pop>
        </p>
      </div>
      <button type="button" data-testid={TEST_IDS.addToCart} className={ACCENT} disabled={!caps.ordering.on || price.line === null} onClick={add}>{t("item.addToCart")}</button>
    </>
  );
  return (
    <LayerFrame title={say(item.name)} bar={bar}>
      <div className="builder-side">
        <div className="stage" data-live={live3d ? "" : undefined}>
          {recipe && <CupStage recipe={recipe} done={total > 0 && done === total} live={setLive3d} />}
          {file === undefined ? <span className="stage-none" aria-hidden="true"><Sparkle size={56} /><Sparkle size={18} /></span> : (
            // The drink being made is the picture shown: another kind, another cup (PLAN-UI 4 row 14).
            <AnimatePresence initial={false}>
              <m.span key={file} className="stage-cup" data-flight-stage="" initial={still ? false : { opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1, transition: SPRING.pop }} exit={{ opacity: 0, transition: { duration: still ? 0 : 0.16 } }} {...OWN_CLOCK}>
                <span className="stage-cup-shadow" /><Picture ref={cup} file={file} testId={TEST_IDS.itemPicture} eager />
              </m.span>
            </AnimatePresence>
          )}
        </div>
        <div className="builder-intro">
          {item.description && <p>{say(item.description)}</p>}
          {notesFor(item.id, variantId).map((k) => <p key={k} className="t-small muted">{t(k)}</p>)}
          {!many && variant?.label && <p>{say(variant.label)}</p>}
          {askShop && <p className="font-semibold">{t("menu.askShop")}</p>}
          {!orderable && <p data-testid={TEST_IDS.itemUnavailable} className="font-semibold">{t("menu.unavailable")}</p>}
          <OrderingOffNotice />
          {!caps.ordering.on && orderable && <p className="t-small muted">{t("item.priceOnly")}</p>}
        </div>
      </div>
      <div className="builder">
        {many && (
          <fieldset className="group">
            <legend className="mb-2.5"><StepHead n={1} title={t("item.chooseVariant")} rule={null} /></legend>
            <div className="opts" data-kind={pictured ? "pics" : "rows"}>
              {item.variants.map((v) => (
                <label key={v.id} data-testid={`${TEST_IDS.variantPrefix}${v.id}`} className={CHOICE}>
                  <input type="radio" name="variant" checked={v.id === variantId} disabled={!canChoose(v)} onChange={() => { change({ variantId: v.id }); }} />
                  {pictured ? <Picture file={images[`${item.id}/${v.id}`]} className="opt-pic" /> : <span className="tick"><CheckIcon size={16} /></span>}
                  <span className="choice-main">
                    <span>{v.label && say(v.label)}</span>
                    {!canChoose(v) && <span className="choice-sub">{t("item.optionUnavailable")}</span>}
                  </span>
                  <span className={v.priceSatang === null ? "choice-sub" : "choice-extra"}>{v.priceSatang === null ? t("menu.askShop") : money(v.priceSatang)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {groups.map((g) => <Group key={g.id} group={g} n={numbers.get(g.id) ?? null} chosen={selections.find((s) => s.groupId === g.id)?.optionIds ?? []} missing={missing(g)} onChoose={(ids) => { choose(g.id, ids); }} />)}
      </div>
    </LayerFrame>
  );
}

export function ItemLayer({ itemId }: { readonly itemId: string }): JSX.Element {
  const { content, menuShown, t } = useApp();
  if (!menuShown) return <LayerFrame title={t("menu.heading")}><MenuComingSoon /></LayerFrame>;
  const item = content.menu.items.find((i) => i.id === itemId);
  if (!item) return <LayerFrame title={t("item.notFound")}><p><Go to="/" section="menu">{t("nav.backToMenu")}</Go></p></LayerFrame>;
  return <Builder item={item} />;
}
