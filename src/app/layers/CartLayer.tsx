import { AnimatePresence, m } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { JSX, RefObject } from "react";
import { images } from "../../content/index.ts";
import { MAX_QTY, TEST_IDS } from "../../contracts/index.ts";
import type { OrderLine, RepricedLine, Satang } from "../../contracts/index.ts";
import { acceptPrices, computeTotals, repriceCart, setQty } from "../../order/index.ts";
import { useApp } from "../context.ts";
import { ArrowRightIcon, Sparkle, TrashIcon } from "../icons.tsx";
import { LayerFrame } from "../Layer.tsx";
import { CLUB_ON } from "../club/types.ts";
import { Lines } from "../Lines.tsx";
import { CSS_EASE, isStill, OWN_CLOCK } from "../motion.ts";
import { Picture } from "../Picture.tsx";
import { ReorderUsual } from "../sections/Club.tsx";
import { ERROR, Go, MenuComingSoon, NOTICE, OrderingOffNotice, Pop, PRIMARY, QtyInput, readQty } from "../ui.tsx";

function Line({ n, repriced }: { readonly n: number; readonly repriced: RepricedLine }): JSX.Element {
  const { content, device, t, say, money } = useApp();
  const { line, result } = repriced;
  // What the customer is typing. A 0 removes the line only when they leave the field.
  const [typed, setTyped] = useState<string | null>(null);
  const item = content.menu.items.find((i) => i.id === line.itemId);
  const name = item ? say(item.name) : t("item.notFound");
  const text = typed ?? String(line.qty), qty = readQty(text);
  const set = (to: number): void => { device.changeCart((c) => setQty(c, line.lineId, to)); };
  const file = images[`${line.itemId}/${line.variantId}`] ?? images[line.itemId];
  return (
    <m.li data-testid={`${TEST_IDS.cartLinePrefix}${n}`} data-line={line.lineId} className="line" exit={{ opacity: 0, transition: { duration: 0.16 } }} {...OWN_CLOCK}>
      <span className="line-pic" aria-hidden="true">{file === undefined ? <span><Sparkle size={20} /></span> : <Picture file={file} />}</span>
      <div className="line-main">
        <h3 className="h3">{name}</h3>
        {result.kind !== "invalid" && (
          <>
            <Lines line={result.priced} />
            {result.kind === "price_changed" && <p data-testid={TEST_IDS.priceChanged} className={`${ERROR} t-small`}>{t("cart.priceChanged", { old: money(result.was), now: money(result.priced.unitSatang) })}</p>}
            <p className="t-small muted">{t("cart.unitPrice", { amount: money(result.priced.unitSatang) })}</p>
          </>
        )}
        {result.kind === "invalid" && (
          <div className={`${ERROR} t-small`}>
            <p>{t("cart.lineInvalid")}</p>
            {[...new Set(result.errors.map((e) => e.code))].map((code) => <p key={code}>{t(`item.error.${code}`)}</p>)}
          </div>
        )}
      </div>
      <button type="button" className="btn-icon" aria-label={t("cart.remove", { item: name })} onClick={() => { set(0); }}><TrashIcon size={20} /></button>
      {result.kind !== "invalid" && (
        <div className="line-foot">
          <QtyInput label={t("cart.qtyOf", { item: name })} labelHidden value={text} min={0} max={MAX_QTY} valid={qty <= MAX_QTY}
            onChange={(s) => { setTyped(s); const to = readQty(s); if (to >= 1 && to <= MAX_QTY) set(to); }}
            onDone={() => { setTyped(null); if (qty === 0) set(0); }} />
          <p className="line-total">{t("cart.lineTotal", { amount: money(result.priced.lineTotalSatang) })}</p>
        </div>
      )}
    </m.li>
  );
}

/** When a row has gone, those below it slide up into its place instead of jumping (PLAN-UI 4 row 20). Transforms only. */
function useCloseUp(): RefObject<HTMLUListElement | null> {
  const list = useRef<HTMLUListElement | null>(null), tops = useRef(new Map<string, number>());
  const read = (): Map<string, number> => {
    const now = new Map<string, number>();
    for (const row of list.current?.querySelectorAll<HTMLElement>("[data-line]") ?? []) now.set(row.getAttribute("data-line") ?? "", row.offsetTop);
    return now;
  };
  // Where every row is after each render, so that a later removal knows where the others were.
  useLayoutEffect(() => { tops.current = read(); });
  useEffect(() => {
    const ul = list.current;
    if (!ul) return;
    // The row leaves the page when its fade is over, which is not a render of this component: the list itself says when.
    const watch = new MutationObserver(() => {
      const before = tops.current, now = read();
      tops.current = now;
      if (isStill()) return;
      for (const row of ul.querySelectorAll<HTMLElement>("[data-line]")) {
        const id = row.getAttribute("data-line") ?? "", was = before.get(id), top = now.get(id);
        if (was !== undefined && top !== undefined && was !== top) row.animate([{ transform: `translateY(${was - top}px)` }, { transform: "none" }], { duration: 350, easing: CSS_EASE.out });
      }
    });
    watch.observe(ul, { childList: true });
    return () => { watch.disconnect(); };
  }, []);
  return list;
}

export function CartLayer(): JSX.Element {
  const { content, caps, data, device, menuShown, t, money } = useApp();
  const rows = useCloseUp();
  const title = t("cart.heading");
  if (!menuShown) return <LayerFrame title={title}><MenuComingSoon /></LayerFrame>;
  const lines = repriceCart(data.cart, content.menu);
  if (lines.length === 0) {
    return (
      <LayerFrame title={title}>
        <OrderingOffNotice />
        <div className="empty">
          <span className="empty-art" aria-hidden="true"><Sparkle size={36} /><Sparkle size={14} /></span>
          <p className="h3">{t("cart.empty")}</p>
          {CLUB_ON && <ReorderUsual />}
          <Go to="/" section="menu" className={PRIMARY}>{t("nav.backToMenu")}</Go>
        </div>
      </LayerFrame>
    );
  }
  const zero = 0 as Satang;
  const totals = computeTotals(lines.flatMap((l): OrderLine[] => (l.result.kind === "invalid" ? [] : [l.result.priced])), zero, zero);
  const mustAccept = lines.some((l) => l.result.kind !== "ok");
  const bar = (
    <>
      <p className="bar-row">
        <span>{t("cart.subtotal")}</span>
        <Pop on={totals.ok ? money(totals.value.subtotalSatang) : ""}><output data-testid={TEST_IDS.cartSubtotal} aria-live="polite" className="price price-lg">{totals.ok ? money(totals.value.subtotalSatang) : t("checkout.error.overflow")}</output></Pop>
      </p>
      {!mustAccept && caps.ordering.on && <Go to="/checkout" className={PRIMARY}>{t("cart.checkout")}<ArrowRightIcon size={20} /></Go>}
    </>
  );
  return (
    <LayerFrame title={title} bar={bar}>
      <OrderingOffNotice />
      <ul ref={rows} className="lines"><AnimatePresence initial={false}>{lines.map((l, n) => <Line key={l.line.lineId} n={n} repriced={l} />)}</AnimatePresence></ul>
      {mustAccept && (
        <div role="alert" className={`${NOTICE} gap-3`}>
          <p>{t("cart.mustAccept")}</p>
          <button type="button" data-testid={TEST_IDS.acceptPrices} className={PRIMARY} onClick={() => { device.changeCart((c) => ({ ok: true, value: acceptPrices(c, content.menu) })); }}>{t("cart.acceptPrices")}</button>
        </div>
      )}
      <p><Go to="/" section="menu">{t("cart.addMore")}</Go></p>
    </LayerFrame>
  );
}
