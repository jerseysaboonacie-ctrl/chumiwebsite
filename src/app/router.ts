import { useEffect, useRef, useState } from "react";
import { CLUB_ON } from "./club/types.ts";
import { closing, moved, pushed, replaced, startTrail, viewOf } from "./route.ts";
import type { SectionId, Trail } from "./route.ts";

export type Route =
  | { readonly page: "menu" | "cart" | "checkout" | "findUs" | "privacy" | "counter" | "notFound" }
  | { readonly page: "item"; readonly itemId: string };

const decode = (s: string): string => { try { return decodeURIComponent(s); } catch { return s; } };
const PAGES: Readonly<Record<string, Route["page"]>> = {
  "/": "menu", "/cart": "cart", "/checkout": "checkout", "/find-us": "findUs", "/privacy": "privacy", ...(CLUB_ON ? { "/counter": "counter" } : {}),
};

/** CONTRACTS 12.3. */
export function routeOf(path: string): Route {
  const p = path.replace(/\/+$/, "") || "/";
  const page = Object.hasOwn(PAGES, p) ? PAGES[p] : undefined;
  if (page !== undefined) return { page } as Route;
  const item = /^\/item\/([^/]+)$/.exec(p)?.[1];
  if (item !== undefined) return { page: "item", itemId: decode(item) };
  return { page: "notFound" };
}
const isLayerPath = (path: string): boolean => viewOf(routeOf(path)).kind === "layer";

export interface GoOptions {
  /** Where on the page to scroll, when the path alone does not say it. */
  readonly section?: SectionId;
  /** What gets the focus back when the layer that this opens is closed. */
  readonly opener?: Element | null;
}
/** How the current path was reached. Only a push scrolls the page; Back and Forward leave that to the browser. */
export interface Arrival {
  readonly path: string; readonly how: "load" | "push" | "pop" | "replace" | "close";
  readonly section: SectionId | null; readonly n: number;
}
export interface Router {
  readonly at: Arrival;
  readonly navigate: (path: string, o?: GoOptions) => void;
  /** Leaves the open layer for the page under it. */
  readonly closeLayer: () => void;
  /** The element that opened the layer now open, if a link of this site did. */
  readonly opener: () => Element | null;
}

const SETTLE_MS = 600;

/** The path and the ways to another one. Nothing is ever kept in the history state (0.6). */
export function useRouter(): Router {
  const [at, setAt] = useState<Arrival>(() => ({ path: window.location.pathname, how: "load", section: null, n: 0 }));
  const trail = useRef<Trail>(startTrail(window.location.pathname));
  // history.go() is not immediate. What is asked for meanwhile waits here until the browser has arrived.
  const waiting = useRef<{ after: (() => void)[]; timer: number } | null>(null);
  const opener = useRef<Element | null>(null);

  const arrive = (path: string, how: Arrival["how"], section: SectionId | null = null): void => { setAt((old) => ({ path, how, section, n: old.n + 1 })); };
  const settle = (): void => {
    const w = waiting.current;
    if (!w) return;
    waiting.current = null;
    window.clearTimeout(w.timer);
    for (const f of w.after) f();
  };
  useEffect(() => {
    const pop = (): void => {
      if (waiting.current) { settle(); return; }
      const path = window.location.pathname;
      trail.current = moved(trail.current, path);
      opener.current = null;
      setAt((old) => (old.path === path ? old : { path, how: "pop", section: null, n: old.n + 1 }));
    };
    window.addEventListener("popstate", pop);
    return () => { window.removeEventListener("popstate", pop); };
  }, []);

  const closeLayer = (): void => {
    const c = closing(trail.current, isLayerPath);
    const land = (): void => {
      if (!c.replace) return;
      window.history.replaceState(null, "", c.base);
      trail.current = replaced(trail.current, c.base);
    };
    if (c.back === 0) land();
    else {
      trail.current = { stack: trail.current.stack, at: trail.current.at - c.back };
      waiting.current = { after: [land], timer: window.setTimeout(settle, SETTLE_MS) };
      window.history.go(-c.back);
    }
    arrive(c.base, "close");
  };
  const navigate = (path: string, o: GoOptions = {}): void => {
    const to = viewOf(routeOf(path));
    // A link to a part of the page, tapped in a layer: the layer goes first.
    if (to.kind !== "layer" && isLayerPath(trail.current.stack[trail.current.at] ?? "")) closeLayer();
    if (to.kind === "layer") opener.current = o.opener ?? (document.activeElement === document.body ? null : document.activeElement);
    const go = (): void => {
      if (path !== window.location.pathname) { window.history.pushState(null, "", path); trail.current = pushed(trail.current, path); }
    };
    if (waiting.current) waiting.current.after.push(go); else go();
    arrive(path, "push", o.section ?? null);
  };
  return { at, navigate, closeLayer, opener: () => opener.current };
}
