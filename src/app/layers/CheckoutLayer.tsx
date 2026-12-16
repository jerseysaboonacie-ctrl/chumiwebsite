import { useState } from "react";
import type { JSX } from "react";
import { TEST_IDS } from "../../contracts/index.ts";
import type { OrderLine, Satang } from "../../contracts/index.ts";
import { computeTotals, repriceCart } from "../../order/index.ts";
import { GRAB_URL } from "../brand.ts";
import { useApp } from "../context.ts";
import { grabText } from "../grabText.ts";
import { Sparkle } from "../icons.tsx";
import { LayerFrame } from "../Layer.tsx";
import { Lines } from "../Lines.tsx";
import { Go, MenuComingSoon, NOTICE, OrderingOffNotice, PRIMARY } from "../ui.tsx";

function Summary({ lines }: { readonly lines: readonly OrderLine[] }): JSX.Element {
  const { t, say, money } = useApp();
  return (
    <section className="panel part" aria-labelledby="summary-heading">
      <h3 id="summary-heading" className="h3">{t("checkout.summary")}</h3>
      <ul className="sum">
        {lines.map((l, n) => (
          <li key={n}>
            <p className="sum-row"><span>{say(l.itemName)} <span aria-hidden="true">×</span> {l.qty}</span><span>{money(l.lineTotalSatang)}</span></p>
            <Lines line={l} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** D-13: the tap copies the list inside the tap itself (iOS needs that), and the link opens Grab in a new tab. Nothing is sent, nothing is emptied. */
function GrabCheckout({ lines, title }: { readonly lines: readonly OrderLine[]; readonly title: string }): JSX.Element {
  const { lang, t, money } = useApp();
  const [failed, setFailed] = useState(false);
  const text = grabText(lines, lang, t("grab.textHeading"));
  const fail = (): void => { setFailed(true); };
  const copy = (): void => {
    try { navigator.clipboard.writeText(text).catch(fail); } catch { fail(); }
  };
  const totals = computeTotals(lines, 0 as Satang, 0 as Satang);
  const bar = (
    <>
      <a data-testid={TEST_IDS.grabOrder} className={PRIMARY} href={GRAB_URL} target="_blank" rel="noopener noreferrer" onClick={copy}>{t("grab.order")}</a>
      <p className="t-caption muted text-center">{t("grab.after")}</p>
      <p className="t-caption muted text-center">{t("grab.hint")}</p>
    </>
  );
  return (
    <LayerFrame title={title} bar={bar}>
      <Summary lines={lines} />
      {totals.ok && <p className="sum-row"><span>{t("checkout.subtotal")}</span><span>{money(totals.value.subtotalSatang)}</span></p>}
      {failed && (
        <div role="alert" className={NOTICE}>
          <p id="grab-copy-failed">{t("grab.copyFailed")}</p>
          <textarea data-testid={TEST_IDS.copyFallback} className="input" aria-labelledby="grab-copy-failed" readOnly rows={Math.min(8, text.split("\n").length + 1)} value={text} ref={(e) => { e?.select(); }} onFocus={(e) => { e.currentTarget.select(); }} />
        </div>
      )}
    </LayerFrame>
  );
}

export function CheckoutLayer(): JSX.Element {
  const { content, caps, data, menuShown, t } = useApp();
  const title = t("checkout.heading");
  if (!menuShown) return <LayerFrame title={title}><MenuComingSoon /><OrderingOffNotice /></LayerFrame>;
  const lines = repriceCart(data.cart, content.menu);
  const ok = lines.flatMap((l): OrderLine[] => (l.result.kind === "ok" ? [l.result.priced] : []));
  const changed = ok.length < lines.length;
  if (lines.length > 0 && !changed && caps.ordering.on) return <GrabCheckout lines={ok} title={title} />;
  return (
    <LayerFrame title={title}>
      <OrderingOffNotice />
      {lines.length === 0 && (
        <div className="empty">
          <span className="empty-art" aria-hidden="true"><Sparkle size={36} /><Sparkle size={14} /></span>
          <p className="h3">{t("cart.empty")}</p>
          <Go to="/" section="menu" className={PRIMARY}>{t("nav.backToMenu")}</Go>
        </div>
      )}
      {changed && <div role="alert" className={NOTICE}><p>{t("cart.mustAccept")}</p><p><Go to="/cart">{t("nav.cart", { count: String(data.cart.lines.reduce((n, l) => n + l.qty, 0)) })}</Go></p></div>}
    </LayerFrame>
  );
}
