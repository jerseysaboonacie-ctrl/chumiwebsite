import { useSyncExternalStore } from "react";

// The one JS home of motion values (PLAN-UI 1). The four curves repeat --ease-* of app.css.
export const EASE_OUT = [0.23, 1, 0.32, 1] as const;
export const EASE_IN_OUT = [0.77, 0, 0.175, 1] as const;
export const EASE_DRAWER = [0.32, 0.72, 0, 1] as const;
export const EASE_POP = [0.34, 1.45, 0.64, 1] as const;

/** Seconds, as the motion package counts. */
export const S = { press: 0.14, fast: 0.18, base: 0.24, layerIn: 0.42, layerOut: 0.24, reveal: 0.52, flight: 0.48, tint: 0.15 } as const;
export const SPRING = {
  snappy: { type: "spring", duration: 0.35, bounce: 0.15 },
  pop: { type: "spring", duration: 0.4, bounce: 0.3 },
  sheet: { type: "spring", duration: 0.5, bounce: 0.12 },
  follow: { type: "spring", duration: 0.6, bounce: 0 },
} as const;

/** The four curves again, for the browser's own animations (element.animate). */
export const CSS_EASE = { out: "cubic-bezier(0.23, 1, 0.32, 1)", inOut: "cubic-bezier(0.77, 0, 0.175, 1)", pop: "cubic-bezier(0.34, 1.45, 0.64, 1)" } as const;
/**
 * Spread on a motion component that fades. With a listener for updates the library animates the opacity itself, frame by frame, beside the
 * transform it animates the same way. Without one it hands the opacity to the browser as a separate animation whose start time it reads from
 * performance.now(); on a page whose clock has been replaced (the test harness does that) such an animation never starts, and the part stays unseen.
 */
export const OWN_CLOCK = { onUpdate: (): void => undefined } as const;
/** A short pop of the browser's own: from a little larger back to rest, with a small overshoot. Never under reduced motion. */
export function pop(e: Element | null, from: number): void {
  if (!e || isStill()) return;
  e.animate([{ transform: `scale(${from})` }, { transform: "scale(1)" }], { duration: 400, easing: CSS_EASE.pop });
}

const REDUCE = "(prefers-reduced-motion: reduce)";
const FINE = "(hover: hover) and (pointer: fine)";
/** True: nothing may move, scale or rotate (CONTRACTS 0.15 b). */
export const isStill = (): boolean => window.matchMedia(REDUCE).matches;
/** The browser asks to save data: the same check as the 3D chunk. */
export const isLowData = (): boolean => (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
export const isFinePointer = (): boolean => window.matchMedia(FINE).matches;

function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (f) => { const m = window.matchMedia(query); m.addEventListener("change", f); return () => { m.removeEventListener("change", f); }; },
    () => window.matchMedia(query).matches,
  );
}
export const useStill = (): boolean => useMedia(REDUCE);
export const useFinePointer = (): boolean => useMedia(FINE);
export const useWide = (): boolean => useMedia("(min-width: 1024px)");
export const usePhone = (): boolean => useMedia("(max-width: 767px)");

// The idle loops (hero cups, sparkles, the location-soon pin) can be stopped by the customer.
let paused = false;
const listeners = new Set<() => void>();
export function setPaused(to: boolean): void { paused = to; for (const f of listeners) f(); }
export const usePaused = (): boolean => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => paused);

// Opened by the keyboard, a layer fades instead of moving (PLAN-UI 4).
let keyboard = false;
window.addEventListener("keydown", (e) => { if (!e.metaKey && !e.ctrlKey && !e.altKey) keyboard = true; }, true);
window.addEventListener("pointerdown", () => { keyboard = false; }, true);
export const byKeyboard = (): boolean => keyboard;
