import { useEffect, useRef, useState } from "react";
import type { JSX } from "react";
import { images } from "../../content/index.ts";
import { fromPrice } from "../../order/index.ts";
import stillUrl from "../assets/boba-still.png";
import { canRun, loadBoba } from "../boba/load.ts";
import type { BobaModule } from "../boba/load.ts";
import { ease, LABEL_AT, labelOn, poseAt, STORY } from "../boba/poses.ts";
import { recipeOf } from "../boba/recipes.ts";
import { useApp } from "../context.ts";
import { Words } from "../Reveal.tsx";
import { usePhone, useStill } from "../motion.ts";
import { Picture } from "../Picture.tsx";
import { Go, PRIMARY } from "../ui.tsx";

const ITEM = "assam-milk-tea";
const PARTS = [
  { id: "pearls", side: "right" }, { id: "ice", side: "left" }, { id: "milk", side: "right" }, { id: "cup", side: "left" },
] as const;
type Stage = Exclude<Awaited<ReturnType<BobaModule["acquire"]>>, "busy">;
const GAP = 12;

/** Scroll progress through the sticky section, 0 to 1. */
function progress(outer: HTMLElement, inner: HTMLElement): number {
  const head = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 0;
  const range = outer.offsetHeight - inner.offsetHeight;
  return range <= 0 ? 0 : Math.min(1, Math.max(0, (head - outer.getBoundingClientRect().top) / range));
}

export function Boba(): JSX.Element | null {
  const { content, menuShown, t, say, money } = useApp();
  const phone = usePhone(), still = useStill();
  const [broken, setBroken] = useState(() => !canRun());
  const plain = still || broken;
  const outer = useRef<HTMLElement | null>(null), inner = useRef<HTMLDivElement | null>(null), host = useRef<HTMLDivElement | null>(null);
  const heading = useRef<HTMLHeadingElement | null>(null), note = useRef<HTMLParagraphElement | null>(null), name = useRef<HTMLParagraphElement | null>(null), closed = useRef<HTMLSpanElement | null>(null);
  const items = useRef<(HTMLLIElement | null)[]>([]), lines = useRef<(SVGGElement | null)[]>([]);
  const item = content.menu.items.find((i) => i.id === ITEM);

  useEffect(() => {
    const o = outer.current, i = inner.current, h = host.current;
    if (plain || !o || !i || !h) return;
    let stage: Stage = null, dead = false, p = 0, shown = 0, raf = 0, last = 0, ready = false;
    const place = (): void => {
      const s = stage, w = h.clientWidth, hh = h.clientHeight;
      if (!s) return;
      const at = PARTS.map((part, n) => {
        const dot = s.project(part.id), el = items.current[n], height = el?.offsetHeight ?? 28, width = Math.min(phone ? 100 : 220, el?.offsetWidth ?? 100);
        const x = phone ? (part.side === "left" ? 14 + width : w - 14 - width) : w / 2 + (part.side === "left" ? -0.15 : 0.15) * w + (part.side === "left" ? 0 : 0);
        return { dot, x, y: dot.y, height, part };
      });
      for (const side of ["left", "right"] as const) {
        const col = at.filter((a) => a.part.side === side).sort((a, b) => a.y - b.y);
        col.forEach((a, k) => { const prev = col[k - 1]; a.y = Math.min(hh - a.height / 2, Math.max(a.height / 2, prev ? Math.max(a.y, prev.y + prev.height + GAP) : a.y)); });
      }
      at.forEach((a, n) => {
        const el = items.current[n], g = lines.current[n];
        if (el) el.style.transform = `translate3d(${a.x}px, ${a.y}px, 0) translate(${a.part.side === "left" ? "-100%" : "0"}, -50%)`;
        if (g) {
          g.querySelector("path")?.setAttribute("d", `M${a.dot.x} ${a.dot.y}L${a.x + (a.part.side === "left" ? 6 : -6)} ${a.y}`);
          g.querySelector("circle")?.setAttribute("transform", `translate(${a.dot.x} ${a.dot.y})`);
        }
      });
    };
    const show = (s: number): void => {
      stage?.setPose(poseAt(s, phone)); const v = s / STORY;
      if (heading.current) heading.current.style.opacity = String(1 - ease(0.06, 0.14, v));
      if (note.current) note.current.style.opacity = String(ease(0.26, 0.32, v));
      if (name.current) name.current.style.opacity = String(ease(0.9, 0.97, v));
      PARTS.forEach((part, n) => {
        const on = labelOn(v, LABEL_AT[part.id]) ? "" : null, el = items.current[n];
        if (el && (el.hasAttribute("data-on") !== (on !== null))) { if (on === null) el.removeAttribute("data-on"); else el.setAttribute("data-on", ""); }
        const g = lines.current[n];
        if (g && (g.hasAttribute("data-on") !== (on !== null))) { if (on === null) g.removeAttribute("data-on"); else g.setAttribute("data-on", ""); }
      });
    };
    const tick = (now: number): void => {
      const dt = last === 0 ? 1 / 60 : Math.min(0.05, (now - last) / 1000);
      last = now;
      shown += (p - shown) * (1 - Math.exp(-14 * dt));
      if (Math.abs(p - shown) < 0.0003) shown = p;
      show(shown);
      raf = shown === p ? 0 : requestAnimationFrame(tick);
      if (raf === 0) last = 0;
    };
    const move = (): void => { p = progress(o, i); if (raf === 0) raf = requestAnimationFrame(tick); };
    const onFrame = (): void => {
      if (!ready) { ready = true; if (closed.current) closed.current.style.opacity = "0"; }
      place();
    };
    const recipe = recipeOf(ITEM, "only");
    let near = false, pending = false;
    // The builder may have the canvas: then the picture stands in, and this asks again when it is given back.
    const connect = (): void => {
      if (!near || stage || pending || dead || !recipe) return;
      pending = true;
      void loadBoba().then((m) => m.acquire(h, recipe, {
        onLost: () => { setBroken(true); }, onFrame,
        onRevoke: () => { stage = null; ready = false; if (closed.current) closed.current.style.opacity = ""; void loadBoba().then((m2) => { m2.whenFree(connect); }); },
      })).then((s) => {
        pending = false;
        if (dead) { if (typeof s !== "string") s?.release(); return; }
        if (s === "busy") { void loadBoba().then((m2) => { m2.whenFree(connect); }); return; }
        stage = s; if (s) show(shown); else if (!ready) setBroken(true);
      }).catch(() => { pending = false; if (!dead) setBroken(true); });
    };
    const watch = new IntersectionObserver((seen) => {
      near = seen.some((x) => x.isIntersecting);
      if (near) connect();
      else if (stage) { stage.release(); stage = null; ready = false; if (closed.current) closed.current.style.opacity = ""; }
    }, { rootMargin: "150% 0px" });
    watch.observe(o);
    p = shown = progress(o, i); show(shown);
    window.addEventListener("scroll", move, { passive: true }); window.addEventListener("resize", move);
    return () => { dead = true; watch.disconnect(); window.removeEventListener("scroll", move); window.removeEventListener("resize", move); cancelAnimationFrame(raf); stage?.release(); };
  }, [plain, phone]);

  if (!menuShown || !item) return null;
  const from = fromPrice(content.menu, item), title = say(item.name);
  return (
    <section ref={outer} className="boba" data-section="boba" data-mode={plain ? "plain" : "scroll"}>
      <div ref={inner} className="boba-in">
        <h2 ref={heading} tabIndex={-1} className="boba-heading" data-reveal="head"><Words text={t("boba.heading")} /></h2>
        <div ref={host} className="boba-stage" aria-hidden="true">
          {plain ? <img className="boba-exploded" src={stillUrl} alt="" onError={(e) => { e.currentTarget.hidden = true; }} width={800} height={1000} /> : (
            <>
              <span ref={closed} className="boba-closed"><Picture file={images[ITEM]} eager /></span>
              <svg className="boba-leaders">
                {PARTS.map((part, n) => <g key={part.id} ref={(e) => { lines.current[n] = e; }}><path pathLength={1} /><circle r={5} /></g>)}
              </svg>
            </>
          )}
        </div>
        <ol className="boba-labels">
          {PARTS.map((part, n) => <li key={part.id} ref={(e) => { items.current[n] = e; }} data-side={part.side}>{t(`boba.${part.id}`)}</li>)}
        </ol>
        <p ref={name} className="boba-name" aria-hidden="true">{title}</p>
        <p ref={note} className="boba-note">{t("boba.note", { name: title })}</p>
        <div className="boba-actions">
          {from !== null && <Go to={`/item/${ITEM}`} className={PRIMARY}>{t("boba.order", { name: title, price: money(from) })}</Go>}
          <Go to="/" section="menu" className="btn btn-plain">{t("boba.skip")}</Go>
        </div>
      </div>
    </section>
  );
}
