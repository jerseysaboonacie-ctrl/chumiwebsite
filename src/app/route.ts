import type { Route } from "./router.ts";

export type SectionId = "top" | "menu" | "club" | "find-us" | "privacy";
export type LayerKind = "item" | "cart" | "checkout";
/** What a path shows on the one page (CONTRACTS 0.15 a): the page scrolled to a section, the page under a layer, or the not-found view. */
export type View =
  | { readonly kind: "section"; readonly section: SectionId }
  | { readonly kind: "layer"; readonly layer: LayerKind }
  | { readonly kind: "counter" }
  | { readonly kind: "notFound" };

export function viewOf(route: Route): View {
  switch (route.page) {
    case "menu": return { kind: "section", section: "top" };
    case "findUs": return { kind: "section", section: "find-us" };
    case "privacy": return { kind: "section", section: "privacy" };
    case "item": case "cart": case "checkout": return { kind: "layer", layer: route.page };
    case "counter": return { kind: "counter" };
    case "notFound": return { kind: "notFound" };
  }
}

/** The paths this visit has pushed, and where in them the browser is. Kept in memory only: nothing goes into the history state (CONTRACTS 0.6). */
export interface Trail { readonly stack: readonly string[]; readonly at: number }
export const startTrail = (path: string): Trail => ({ stack: [path], at: 0 });
export const pushed = (t: Trail, path: string): Trail => ({ stack: [...t.stack.slice(0, t.at + 1), path], at: t.at + 1 });
export const replaced = (t: Trail, path: string): Trail => ({ stack: t.stack.map((p, i) => (i === t.at ? path : p)), at: t.at });
/** After Back or Forward: one step back when that fits, else one forward, else the nearest entry with that path, else a new trail. */
export function moved(t: Trail, path: string): Trail {
  if (t.stack[t.at - 1] === path) return { stack: t.stack, at: t.at - 1 };
  if (t.stack[t.at + 1] === path) return { stack: t.stack, at: t.at + 1 };
  let best = -1;
  t.stack.forEach((p, i) => { if (p === path && (best < 0 || Math.abs(i - t.at) < Math.abs(best - t.at))) best = i; });
  return best < 0 ? startTrail(path) : { stack: t.stack, at: best };
}

export interface Closing {
  /** History entries to go back. */
  readonly back: number;
  /** The path under the layer. */
  readonly base: string;
  /** The entry reached is itself a layer (a direct load): its address is replaced by the base. */
  readonly replace: boolean;
}
/** Closing a layer leaves every layer entry above the page behind, so that Back does not open one again. */
export function closing(t: Trail, isLayer: (path: string) => boolean): Closing {
  let n = 0;
  while (t.at - n >= 0 && isLayer(t.stack[t.at - n] ?? "")) n++;
  const under = t.stack[t.at - n];
  return under === undefined ? { back: t.at, base: "/", replace: true } : { back: n, base: under, replace: false };
}
