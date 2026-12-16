import { m, useSpring, useTransform } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { JSX } from "react";
import { useApp } from "../context.ts";
import { isStill } from "../motion.ts";

interface Tab { readonly id: string; readonly name: string }
const CAP = 36, MID = 100;
/** The pill's way to another name: quick, with the smallest overshoot (PLAN-UI 4 row 7). */
const SNAPPY = { stiffness: 520, damping: 38 } as const;
/** Under the header and the bar: the category whose cards are there is the one in view. */
const LINE_PX = 150;

/** The names of the categories, with one pill on the one in view. View state only: it never touches the address (PLAN-UI 3). */
export function CategoryBar({ tabs }: { readonly tabs: readonly Tab[] }): JSX.Element {
  const { t, lang } = useApp();
  const [active, setActive] = useState<string | null>(tabs[0]?.id ?? null);
  const scroller = useRef<HTMLDivElement | null>(null);
  const placed = useRef(false);
  // The pill is three pieces moved by transforms only: two round caps and a middle that stretches.
  const x = useSpring(0, SNAPPY), w = useSpring(CAP, SNAPPY);
  const midX = useTransform(() => x.get() + CAP / 2), midScale = useTransform(() => Math.max(0, w.get() - CAP) / MID);
  const endX = useTransform(() => x.get() + Math.max(0, w.get() - CAP));

  useEffect(() => {
    let frame = 0;
    const read = (): void => {
      frame = 0;
      let at: string | null = tabs[0]?.id ?? null;
      for (const tab of tabs) {
        const e = document.getElementById(`category-${tab.id}`);
        if (e && e.getBoundingClientRect().top <= LINE_PX) at = tab.id;
      }
      setActive(at);
    };
    const onScroll = (): void => { if (frame === 0) frame = window.requestAnimationFrame(read); };
    read();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { window.cancelAnimationFrame(frame); window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); };
  }, [tabs]);

  useLayoutEffect(() => {
    const box = scroller.current, tab = box?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!box || !tab) return;
    const to = { x: tab.offsetLeft, w: tab.offsetWidth };
    if (!placed.current || isStill()) { x.jump(to.x); w.jump(to.w); placed.current = true; }
    else { x.set(to.x); w.set(to.w); }
    // Sideways only, inside the bar: the page itself is not scrolled by this.
    const left = Math.max(0, tab.offsetLeft - (box.clientWidth - tab.offsetWidth) / 2);
    if (Math.abs(box.scrollLeft - left) > 4) box.scrollTo({ left, behavior: isStill() ? "auto" : "smooth" });
  }, [active, lang, x, w]);
  // Fonts arrive late and change every width.
  useEffect(() => {
    const again = (): void => {
      const tab = scroller.current?.querySelector<HTMLElement>('[aria-current="true"]');
      if (tab) { x.jump(tab.offsetLeft); w.jump(tab.offsetWidth); }
    };
    void document.fonts.ready.then(again);
    window.addEventListener("resize", again);
    return () => { window.removeEventListener("resize", again); };
  }, [x, w]);

  const go = (id: string): void => { document.getElementById(`category-${id}`)?.scrollIntoView({ behavior: isStill() ? "auto" : "smooth", block: "start" }); };
  return (
    <nav className="catbar" aria-label={t("menu.categories")}>
      <div ref={scroller} className="catbar-scroll">
        <span className="catbar-pill" aria-hidden="true">
          <m.i data-cap="" style={{ x }} /><m.i data-mid="" style={{ x: midX, scaleX: midScale }} /><m.i data-cap="" style={{ x: endX }} />
        </span>
        {tabs.map((tab) => <button key={tab.id} type="button" className="catbar-tab" aria-current={tab.id === active ? "true" : undefined} onClick={() => { go(tab.id); }}>{tab.name}</button>)}
      </div>
    </nav>
  );
}
