import type { JSX, MouseEvent, ReactNode } from "react";
import { useEffect, useId, useRef } from "react";
import { TEST_IDS } from "../contracts/index.ts";
import { useApp } from "./context.ts";
import { bangkokDateTime } from "./format.ts";
import { MinusIcon, PlusIcon } from "./icons.tsx";
import { pop } from "./motion.ts";
import type { SectionId } from "./route.ts";

// Class names of app.css. Components take their look from these, never from a colour of their own.
export const PRIMARY = "btn btn-primary";
export const ACCENT = "btn btn-accent";
export const SECONDARY = "btn btn-secondary";
export const TEXT_LINK = "link";
export const CARD = "panel";
export const NOTICE = "notice";
export const ERROR = "error";
export const CHOICE = "choice";

interface LinkOptions { readonly section?: SectionId; readonly onGo?: (e: MouseEvent<HTMLAnchorElement>) => void }
/** What makes an `a` a link inside this site. It stays an ordinary link for every other kind of click. */
export function useLink(to: string, o: LinkOptions = {}): { readonly href: string; readonly onClick: (e: MouseEvent<HTMLAnchorElement>) => void } {
  const { navigate } = useApp();
  return {
    href: to,
    onClick: (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      o.onGo?.(e);
      navigate(to, { section: o.section, opener: e.currentTarget });
    },
  };
}
export function Go(p: LinkOptions & { readonly to: string; readonly className?: string; readonly testId?: string; readonly label?: string; readonly children: ReactNode }): JSX.Element {
  const link = useLink(p.to, p);
  return <a {...link} className={p.className ?? TEXT_LINK} data-testid={p.testId} aria-label={p.label}>{p.children}</a>;
}

/**
 * Draws the eye to an amount that has just changed (PLAN-UI 4 row 16). The pop is on this wrapper: the amount inside holds its final text
 * at once and carries no transition or animation itself (CONTRACTS 0.15 b).
 */
export function Pop({ on, children }: { /** The text of the amount. */ readonly on: string; readonly children: ReactNode }): JSX.Element {
  const box = useRef<HTMLSpanElement | null>(null), last = useRef(on);
  useEffect(() => {
    if (last.current === on) return;
    last.current = on;
    pop(box.current, 1.12);
  }, [on]);
  return <span ref={box} className="pop">{children}</span>;
}

/** Why ordering is off; nothing while it is on. */
export function OrderingOffNotice(): JSX.Element | null {
  const { caps, t } = useApp();
  const { ordering, openState } = caps;
  if (ordering.on) return null;
  const opensAt = ordering.reason === "closed" && openState.kind === "closed" ? openState.changesAt : null;
  return (
    <div className={NOTICE} role="status" data-testid={TEST_IDS.orderingOff}>
      <p>{t(`checkout.off.${ordering.reason}`)}</p>
      {opensAt !== null && <p className="t-small">{t("hours.opensAt", { time: bangkokDateTime(opensAt) })}</p>}
    </div>
  );
}

export function MenuComingSoon(): JSX.Element {
  const { t } = useApp();
  return (
    <div className={NOTICE} data-testid={TEST_IDS.menuComingSoon}>
      <p className="notice-strong">{t("menu.comingSoon")}</p>
      <p>{t("menu.comingSoonDetail")}</p>
    </div>
  );
}

/** A quantity as the customer types it. `value` may be something that is not a quantity yet. */
export function QtyInput(p: { readonly label: string; readonly value: string; readonly min: number; readonly max: number; readonly valid: boolean;
  readonly labelHidden?: boolean; readonly onChange: (text: string) => void; readonly onDone?: () => void }): JSX.Element {
  const { t } = useApp();
  const input = useId(), help = useId();
  const n = p.valid ? Number(p.value) : null;
  const step = (to: number): void => { p.onChange(String(to)); };
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={input} className={p.labelHidden ? "sr" : "t-small muted"}>{p.label}</label>
      <div className="qty self-start">
        <button type="button" className="btn-icon" aria-label={t("item.qtyLess")} disabled={n === null || n <= 1} onClick={() => { if (n !== null) step(n - 1); }}><MinusIcon size={20} /></button>
        <input id={input} data-testid={TEST_IDS.qty} type="text" inputMode="numeric" autoComplete="off"
          value={p.value} aria-invalid={!p.valid} aria-describedby={p.valid ? undefined : help}
          onChange={(e) => { p.onChange(e.target.value.trim()); }} onBlur={p.onDone} />
        <button type="button" className="btn-icon" aria-label={t("item.qtyMore")} disabled={n === null || n >= p.max} onClick={() => { if (n !== null) step(n + 1); }}><PlusIcon size={20} /></button>
      </div>
      {!p.valid && <p id={help} role="alert" className={`${ERROR} t-small`}>{t("item.qtyRange", { min: String(p.min), max: String(p.max) })}</p>}
    </div>
  );
}
/** ASCII digits only; anything else is not a quantity. */
export const readQty = (text: string): number => (/^\d{1,3}$/.test(text) ? Number(text) : NaN);
