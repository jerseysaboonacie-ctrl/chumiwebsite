import { useSyncExternalStore } from "react";

/** The intro (CONTRACTS 0.18 b): decided once per page load, at the first render; the hero waits for it to let go. */
let playing = false, claimed = false;
const listeners = new Set<() => void>();

export function setIntro(on: boolean): void {
  if (playing === on) return;
  playing = on;
  if (on) document.documentElement.dataset.intro = ""; else delete document.documentElement.dataset.intro;
  for (const l of listeners) l();
}

/** True once, for the first full load of "/" with motion allowed and the tab in sight. Going back to "/" inside the app never replays it. */
export function claimIntro(onHome: boolean): boolean {
  if (claimed || !onHome) return false;
  claimed = true;
  if (window.location.pathname !== "/" || document.visibilityState !== "visible" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  setIntro(true);
  return true;
}

const subscribe = (l: () => void): (() => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useIntroPlaying = (): boolean => useSyncExternalStore(subscribe, () => playing, () => false);
