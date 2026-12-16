import { domAnimation, LazyMotion, MotionConfig } from "motion/react";
import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";
import type { JSX } from "react";
import { getStrings, makeTranslate } from "../content/index.ts";
import type { Content, EpochMs, KeyValueStore, Lang } from "../contracts/index.ts";
import { formatBaht } from "../core/index.ts";
import { getOpenState } from "../handoff/index.ts";
import { getCapabilities } from "../order/index.ts";
import { AppContext } from "./context.ts";
import type { AppState, T } from "./context.ts";
import { loadLang, saveLang } from "./device.ts";
import type { Device } from "./device.ts";
import { Fx } from "./fx.ts";
import { Page } from "./Page.tsx";
import { viewOf } from "./route.ts";
import { routeOf, useRouter } from "./router.ts";
import type { Route } from "./router.ts";

const REFRESH_MS = 60_000;

/** The device's clock, read again at the next opening or closing, on focus, and every minute (CONTRACTS 6.5). */
function useNow(changesAt: (now: EpochMs) => EpochMs | null): EpochMs {
  const [now, setNow] = useState(() => Date.now());
  const next = changesAt(now);
  useEffect(() => {
    const tick = (): void => { setNow(Date.now()); };
    const wait = next === null ? REFRESH_MS : Math.min(REFRESH_MS, Math.max(50, next - Date.now()));
    const timer = window.setTimeout(tick, wait);
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);
    return () => { window.clearTimeout(timer); window.removeEventListener("focus", tick); document.removeEventListener("visibilitychange", tick); };
  }, [now, next]);
  return now;
}

/** PLAN-UI 3: the title follows the path and the language. */
function title(route: Route, a: Pick<AppState, "t" | "say" | "content" | "shopName" | "menuShown">): string {
  const shop = a.shopName;
  switch (route.page) {
    case "item": {
      const item = a.menuShown ? a.content.menu.items.find((i) => i.id === route.itemId) : undefined;
      return item ? a.t("title.item", { item: a.say(item.name), shop }) : a.t("title.notFound", { shop });
    }
    default: return a.t(`title.${route.page}`, { shop });
  }
}

export function App({ content: raw, device, store }: { readonly content: Content; readonly device: Device; readonly store: KeyValueStore | null }): JSX.Element {
  // Preview only (CONTRACTS 0.16 h): the owner can try an order at night. The open or closed state shown still comes from the hours.
  const [content] = useState<Content>(() => (__BUILD__ === "preview" ? { ...raw, shop: { ...raw.shop, orderingWhenClosed: "allow" } } : raw));
  const { shop } = content;
  const router = useRouter(), path = router.at.path;
  const [fx] = useState(() => new Fx());
  const [lang, setLang] = useState<Lang>(() => loadLang(store));
  const data = useSyncExternalStore(device.subscribe, device.data);
  const now = useNow((at) => { const s = getOpenState(shop.hours, at); return s.kind === "unknown" ? null : s.changesAt; });

  const translate = makeTranslate(getStrings(lang));
  const t: T = (key, params) => translate(key, params);
  const caps = getCapabilities(content, getOpenState(shop.hours, now));
  const off = caps.ordering.on ? null : caps.ordering.reason;
  const state: AppState = {
    content, caps, now, lang, t, say: (b) => b[lang], money: (s) => formatBaht(s, lang),
    shopName: shop.name ? shop.name[lang] : t("shop.namePlaceholder"),
    menuShown: off !== "menu_not_ready",
    device, data, navigate: router.navigate, closeLayer: router.closeLayer, fx,
  };
  const route = routeOf(path), pageTitle = title(route, state);
  useLayoutEffect(() => { document.documentElement.lang = lang; document.title = pageTitle; }, [lang, pageTitle]);
  useEffect(() => { // another tab has changed something
    window.addEventListener("storage", device.refresh);
    return () => { window.removeEventListener("storage", device.refresh); };
  }, [device]);
  const switchLang = (): void => {
    const to: Lang = lang === "th" ? "en" : "th";
    saveLang(store, to);
    setLang(to);
  };
  return (
    <AppContext value={state}>
      <LazyMotion features={domAnimation} strict>
        {/* "user": with reduced motion asked for, transforms are not animated; opacity still is (CONTRACTS 0.15 b). */}
        <MotionConfig reducedMotion="user">
          <Page route={route} view={viewOf(route)} at={router.at} opener={router.opener} onSwitchLang={switchLang} />
        </MotionConfig>
      </LazyMotion>
    </AppContext>
  );
}
