import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { JSX } from "react";
import { getStrings, makeTranslate } from "../content/index.ts";
import { TEST_IDS } from "../contracts/index.ts";
import { useApp } from "./context.ts";
import { stampsOf } from "./club/store.ts";
import { CLUB_ON } from "./club/types.ts";
import { useClub } from "./club/useClub.ts";
import { Logo } from "./Logo.tsx";
import { GRAB_URL } from "./brand.ts";
import { CupIcon, GlobeIcon, HomeIcon, MoreIcon, OutIcon, PinIcon, ShieldIcon, StampIcon } from "./icons.tsx";
import { pop } from "./motion.ts";
import { Go } from "./ui.tsx";

/** The preview only (CONTRACTS 2.8). The build removes this whole function, with its test id, from the final site. */
export const PreviewBanner = __BUILD__ === "preview" ? function PreviewBanner(): JSX.Element {
  return (
    <div data-testid="preview-banner" className="banner">
      {(["th", "en"] as const).map((lang) => <p key={lang} lang={lang}>{makeTranslate(getStrings(lang))("preview.banner")}</p>)}
    </div>
  );
} : null;

function StorageNotice(): JSX.Element | null {
  const { data, t } = useApp();
  if (data.notes.length === 0 && data.dropped === 0) return null;
  return (
    <div role="status" data-testid={TEST_IDS.storageNotice} className="hdr-notice">
      <div className="wrap">
        {data.notes.map((n) => <p key={n}>{t(`storage.${n}`)}</p>)}
        {data.dropped > 0 && <p>{t("storage.dropped", { count: String(data.dropped) })}</p>}
        {data.notes.includes("newer") && <button type="button" className="btn" onClick={() => { window.location.reload(); }}>{t("storage.reload")}</button>}
      </div>
    </div>
  );
}

const SCROLLED_PX = 8;

/** Stays in sight and in reach above every layer (CONTRACTS 0.15 a). */
/** The stamp card button, with the stamps in hand once signed in. On the narrowest screens it is in the "more" list instead. */
function Account(): JSX.Element {
  const { t } = useApp();
  const d = useClub(), me = d.me === null ? undefined : d.members[d.me];
  return (
    <Go to="/" section="club" className="btn-icon hdr-account" label={t("nav.club")}>
      <StampIcon size={22} />
      {me && <span className="hdr-stamps" aria-hidden="true">{Math.min(stampsOf(me), 9)}</span>}
    </Go>
  );
}

export function Header({ onSwitchLang }: { readonly onSwitchLang: () => void }): JSX.Element {
  const { t, lang, data, menuShown, fx } = useApp();
  const { landed } = useSyncExternalStore(fx.subscribe, fx.state);
  const pieces = menuShown ? data.cart.lines.reduce((n, l) => n + l.qty, 0) : 0;
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const bar = useRef<HTMLElement | null>(null), nav = useRef<HTMLElement | null>(null), more = useRef<HTMLButtonElement | null>(null);
  const list = useId();
  const badge = useRef<HTMLSpanElement | null>(null), counted = useRef({ pieces, landed });
  // The count has changed, or a cup has landed: the badge says so (PLAN-UI 4 row 18).
  useEffect(() => {
    const was = counted.current;
    counted.current = { pieces, landed };
    if (was.pieces !== pieces || was.landed !== landed) pop(badge.current, 1.3);
  }, [pieces, landed]);

  // What sticks under the header, and what scrolls to a section, needs its real height: the storage notice can make it taller.
  useLayoutEffect(() => {
    const e = bar.current;
    if (!e) return;
    const measure = (): void => { document.documentElement.style.setProperty("--header-h", `${e.offsetHeight}px`); };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(e);
    return () => { watch.disconnect(); document.documentElement.style.removeProperty("--header-h"); };
  }, []);
  useEffect(() => {
    const read = (): void => { setScrolled(window.scrollY > SCROLLED_PX); };
    read();
    window.addEventListener("scroll", read, { passive: true });
    return () => { window.removeEventListener("scroll", read); };
  }, []);
  useEffect(() => {
    if (!open) return;
    // Escape closes the topmost thing only (PLAN-UI 3): this runs before the layer hears the key.
    const key = (e: KeyboardEvent): void => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      more.current?.focus();
    };
    const press = (e: PointerEvent): void => { if (e.target instanceof Node && !nav.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("keydown", key, true);
    document.addEventListener("pointerdown", press, true);
    return () => { document.removeEventListener("keydown", key, true); document.removeEventListener("pointerdown", press, true); };
  }, [open]);

  const close = (): void => { setOpen(false); };
  return (
    <header ref={bar} className="hdr" data-header="" data-scrolled={scrolled ? "" : undefined}>
      <div className="wrap hdr-row">
        <Go to="/" className="wordmark" onGo={close}><Logo kind="head" /></Go>
        <nav ref={nav} className="hdr-nav" aria-label={t("nav.label")}>
          <button ref={more} type="button" className="btn-icon hdr-more" aria-label={t("nav.more")} aria-expanded={open} aria-controls={list} onClick={() => { setOpen(!open); }}><MoreIcon /></button>
          <ul id={list} className="hdr-links" data-open={open ? "" : undefined}>
            <li><Go to="/" section="menu" className="hdr-link" onGo={close}><HomeIcon size={20} />{t("nav.menu")}</Go></li>
            <li><Go to="/find-us" className="hdr-link" onGo={close}><PinIcon size={20} />{t("nav.findUs")}</Go></li>
            <li><a href={GRAB_URL} className="hdr-link" target="_blank" rel="noreferrer" onClick={close}><OutIcon size={20} />{t("nav.grab")}</a></li>
            {CLUB_ON && <li data-narrow=""><Go to="/" section="club" className="hdr-link" onGo={close}><StampIcon size={20} />{t("nav.club")}</Go></li>}
            <li data-phone=""><Go to="/privacy" className="hdr-link" onGo={close}><ShieldIcon size={20} />{t("nav.privacy")}</Go></li>
          </ul>
        </nav>
        <button type="button" data-testid={TEST_IDS.langSwitch} lang={lang === "th" ? "en" : "th"} className="lang-pill" onClick={onSwitchLang}><GlobeIcon size={18} />{t("lang.switch")}</button>
        {CLUB_ON && <Account />}
        <Go to="/cart" testId={TEST_IDS.cartLink} className="cart-btn" label={t("nav.cart", { count: String(pieces) })} onGo={close}>
          <CupIcon />
          {pieces > 0 && <span ref={badge} className="cart-badge" aria-hidden="true">{pieces}</span>}
        </Go>
      </div>
      <StorageNotice />
    </header>
  );
}
