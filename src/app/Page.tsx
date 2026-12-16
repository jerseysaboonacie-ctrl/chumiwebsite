import { AnimatePresence } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { JSX } from "react";
import { TEST_IDS } from "../contracts/index.ts";
import { useApp } from "./context.ts";
import { Footer } from "./Footer.tsx";
import { Header, PreviewBanner } from "./Header.tsx";
import { Intro } from "./Intro.tsx";
import { claimIntro } from "./intro.ts";
import { LayerHost } from "./Layer.tsx";
import { CartLayer } from "./layers/CartLayer.tsx";
import { CheckoutLayer } from "./layers/CheckoutLayer.tsx";
import { ItemLayer } from "./layers/ItemLayer.tsx";
import { Flight } from "./Flight.tsx";
import { CLUB_ON } from "./club/types.ts";
import { isStill, useWide } from "./motion.ts";
import { useReveal } from "./Reveal.tsx";
import type { SectionId, View } from "./route.ts";
import type { Arrival, Route } from "./router.ts";
import { FindUs } from "./sections/FindUs.tsx";
import { Boba } from "./sections/Boba.tsx";
import { Club } from "./sections/Club.tsx";
import { Counter } from "./sections/Counter.tsx";
import { Hero } from "./sections/Hero.tsx";
import { Menu } from "./sections/Menu.tsx";
import { Privacy } from "./sections/Privacy.tsx";
import { Toast } from "./Toast.tsx";
import { Go } from "./ui.tsx";

const part = (s: SectionId): HTMLElement | null => document.querySelector<HTMLElement>(`[data-section="${s}"]`);

function Content({ route }: { readonly route: Route }): JSX.Element | null {
  switch (route.page) {
    case "item": return <ItemLayer key={route.itemId} itemId={route.itemId} />;
    case "cart": return <CartLayer />;
    case "checkout": return <CheckoutLayer />;
    default: return null;
  }
}

function NotFound(): JSX.Element {
  const { t } = useApp();
  return (
    <section className="wrap notfound">
      <h1 tabIndex={-1} className="h2">{t("notFound.heading")}</h1>
      <p>{t("notFound.detail")}</p>
      <Go to="/" section="menu">{t("nav.backToMenu")}</Go>
    </section>
  );
}

/** The one page (CONTRACTS 0.15 a): every section, and over them the layer that the path asks for. */
export function Page({ route, view, at, opener, onSwitchLang }: { readonly route: Route; readonly view: View; readonly at: Arrival; readonly opener: () => Element | null; readonly onSwitchLang: () => void }): JSX.Element {
  const { t, fx, lang, data } = useApp();
  const wide = useWide();
  const layer = view.kind === "layer" ? view.layer : null, open = layer !== null;
  const section = view.kind === "section" ? at.section ?? view.section : null;
  const root = useRef<HTMLDivElement | null>(null);
  // On a wide screen the builder is a dialog in the middle and the rest a drawer at the side; on a phone both are the one sheet.
  const shape = !wide ? "sheet" : layer === "item" ? "dialog" : "drawer";
  const pane = route.page === "item" ? `item:${route.itemId}` : route.page;
  useReveal(root, `${lang} ${view.kind} ${data.orders.length}`);
  const was = useRef({ open: false, by: at.how });
  // Decided once, at the first render, so that the hero is held from its first frame (CONTRACTS 0.18 b).
  const [intro] = useState(() => claimIntro(route.page === "menu" && view.kind === "section"));

  // The page under a layer never scrolls, so it is where it was when the layer goes.
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (open) root.setAttribute("data-locked", ""); else root.removeAttribute("data-locked");
    return () => { root.removeAttribute("data-locked"); };
  }, [open]);

  // Only a link scrolls the page; Back and Forward leave the place to the browser (PLAN-UI 3).
  useLayoutEffect(() => {
    if (section === null) return;
    const go = (smooth: boolean): void => {
      if (section === "top") window.scrollTo({ top: 0, behavior: smooth ? "smooth" : "auto" });
      else part(section)?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
    };
    if (at.how === "load") {
      if (section === "top") return;
      go(false);
      // The fonts arrive after the first layout and move what is above the section. Until the customer scrolls, the section is put back.
      let free = true;
      const hands = (): void => { free = false; };
      const events = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
      for (const e of events) window.addEventListener(e, hands, { once: true, passive: true });
      void document.fonts.ready.then(() => { if (free) go(false); });
      return () => { free = false; for (const e of events) window.removeEventListener(e, hands); };
    }
    if (at.how !== "push") return;
    go(!isStill());
    const heading = section === "top" ? document.querySelector<HTMLElement>("h1") : part(section)?.querySelector<HTMLElement>("h2");
    heading?.focus({ preventScroll: true });
  }, [at, section]);

  // Closing gives the focus back to what opened the layer (PLAN-UI 3).
  useEffect(() => {
    const before = was.current;
    if (open && !before.open) was.current = { open: true, by: at.how };
    if (!open && before.open) {
      was.current = { open: false, by: at.how };
      fx.cancelToStage();
      if (view.kind !== "section" || at.how === "push") return; // a link to a section has put the focus on its heading
      const from = opener();
      const to = from instanceof HTMLElement && from.isConnected && !from.closest("[inert]") ? from
        : before.by === "load" ? document.querySelector<HTMLElement>("h1") : document.querySelector<HTMLElement>(`[data-testid="${TEST_IDS.cartLink}"]`);
      to?.focus({ preventScroll: true });
    }
  }, [open, at, view.kind, opener, fx]);

  return (
    <div ref={root} data-testid={TEST_IDS.appRoot} className="app">
      <a href="#main" className="skip btn btn-primary">{t("nav.skip")}</a>
      {PreviewBanner && <PreviewBanner />}
      <Header onSwitchLang={onSwitchLang} />
      <main id="main" tabIndex={-1}>
        {view.kind === "notFound" ? <NotFound /> : CLUB_ON && view.kind === "counter" ? <Counter /> : (
          <div inert={open}>
            <Hero />
            <Boba />
            <Menu />
            {CLUB_ON && <Club />}
            <FindUs />
            <Privacy />
          </div>
        )}
        <AnimatePresence initial={false}>
          {layer !== null && <LayerHost key={shape === "dialog" ? "dialog" : "panel"} kind={layer} shape={shape} pane={pane}><Content route={route} /></LayerHost>}
        </AnimatePresence>
      </main>
      <Footer inert={open} />
      <Toast covered={open} />
      <Flight />
      {intro && <Intro />}
    </div>
  );
}
