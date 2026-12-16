import { useEffect } from "react";
import type { CSSProperties, JSX, RefObject } from "react";
import { isStill } from "./motion.ts";

// PLAN-UI 4 row 8. Marked parts ([data-reveal]) rise in when they first cross 15 % of the viewport, once.
// The hidden start is set here, by script, after the page is there: without this script nothing is ever hidden.
const DELAYS_MS = [0, 50, 90, 150, 190, 260];
const SEEN = 0.15;

/** `again` changes when marked parts may have been added (another language keeps them; a lazily built part adds some). */
export function useReveal(root: RefObject<HTMLElement | null>, again: unknown): void {
  useEffect(() => {
    const within = root.current;
    if (!within || !("IntersectionObserver" in window)) return;
    const show = (e: HTMLElement, delay: number): void => {
      e.style.transitionDelay = `${delay}ms`;
      e.setAttribute("data-reveal-state", "in");
      // Afterwards it is an ordinary part of the page again: no delay left for anything else that transitions.
      window.setTimeout(() => { e.style.transitionDelay = ""; e.setAttribute("data-reveal-state", "done"); }, delay + 1100);
    };
    const watch = new IntersectionObserver((entries) => {
      // Those that arrive together come in one after the other, in the order they are on the page.
      const now = entries.filter((x) => x.isIntersecting).map((x) => x.target as HTMLElement);
      now.forEach((e, i) => { watch.unobserve(e); show(e, isStill() ? 0 : DELAYS_MS[Math.min(i, DELAYS_MS.length - 1)] ?? 0); });
      // Scrolled past without being seen (a jump to a later section): no show on the way back up.
      for (const x of entries) if (!x.isIntersecting && x.boundingClientRect.bottom < 0) { watch.unobserve(x.target); x.target.setAttribute("data-reveal-state", "done"); }
    }, { threshold: SEEN });
    for (const e of within.querySelectorAll<HTMLElement>("[data-reveal]:not([data-reveal-state])")) {
      const r = e.getBoundingClientRect();
      // What is in sight when the page opens does not animate (PLAN-UI 4).
      if (r.top < window.innerHeight && r.bottom > 0) { e.setAttribute("data-reveal-state", "done"); continue; }
      e.setAttribute("data-reveal-state", "wait");
      watch.observe(e);
    }
    return () => { watch.disconnect(); for (const e of within.querySelectorAll<HTMLElement>('[data-reveal-state="wait"]')) e.removeAttribute("data-reveal-state"); };
  }, [root, again]);
}

/** A heading as masked words that slide up one after the other. The text and the accessible name stay as they were: only spans are added. */
export function Words({ text }: { readonly text: string }): JSX.Element {
  const parts = text.split(/(\s+)/);
  const order = parts.map((part, n) => (part === "" || /^\s+$/.test(part) ? -1 : parts.slice(0, n).filter((x) => x !== "" && !/^\s+$/.test(x)).length));
  return (
    <>
      {parts.map((part, n) => (order[n] === -1 ? part : <span key={n} className="rv-w"><span style={{ "--i": Math.min(order[n] ?? 0, 8) } as CSSProperties}>{part}</span></span>))}
    </>
  );
}
