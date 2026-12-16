import { m, useScroll, useSpring, useTransform } from "motion/react";
import type { JSX, PointerEvent } from "react";
import { useRef } from "react";
import heroUrl from "../assets/hero-cup.webp";
import { GRAB_URL, SLOGAN_LINES } from "../brand.ts";
import { useApp } from "../context.ts";
import { ArrowDownIcon, OutIcon } from "../icons.tsx";
import { useIntroPlaying } from "../intro.ts";
import { isFinePointer, isLowData, isStill, OWN_CLOCK, SPRING, usePaused, useStill } from "../motion.ts";
import { Go } from "../ui.tsx";

// 22 droplets at fixed places on the lower two thirds of the cup (x, y in percent, size in px); the first three slide once.
const DROPS = Array.from({ length: 22 }, (_, i) => {
  const h = (n: number): number => { const v = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v); };
  return { x: 12 + h(1) * 70, y: 34 + h(2) * 58, size: 5 + Math.round(h(3) * 7) };
});
// Six decorative pearls drift around the cup (left %, top %, size px): they only say "boba".
const PEARLS = [[-14, 18, 26], [102, 30, 20], [-8, 62, 16], [100, 70, 24], [88, -4, 14], [6, -6, 18]] as const;
const FOLLOW = { stiffness: 120, damping: 20, mass: 0.8 } as const;

/** The first screen: the printed slogan, one sentence, one huge cup. The only h1 of the page. */
export function Hero(): JSX.Element {
  const { t } = useApp();
  const still = useStill();
  const held = useIntroPlaying();
  const across = useSpring(0, FOLLOW), down = useSpring(0, FOLLOW);
  const rotX = useTransform(down, (v) => -v * 5), rotY = useTransform(across, (v) => v * 7);
  const cupX = useTransform(across, (v) => v * 14), cupY = useTransform(down, (v) => v * 14);
  const discX = useTransform(across, (v) => v * -6), discY = useTransform(down, (v) => v * -6);
  const box = useRef<HTMLElement | null>(null);
  // The cup sinks slower than the page. Transform only, listened to passively; off under reduced motion, paused loops and Save-Data.
  const paused = usePaused();
  const { scrollYProgress: p } = useScroll({ target: box, offset: ["start start", "end start"] });
  const sink = useTransform(p, [0, 1], [0, still || paused || isLowData() ? 0 : 110]);
  const follow = (e: PointerEvent<HTMLElement>): void => {
    if (e.pointerType !== "mouse" || isStill() || !isFinePointer()) return;
    const r = e.currentTarget.getBoundingClientRect();
    across.set(((e.clientX - r.left) / r.width) * 2 - 1);
    down.set(((e.clientY - r.top) / r.height) * 2 - 1);
  };
  const rest = (): void => { across.set(0); down.set(0); };
  const toMenu = (): void => { document.querySelector('[data-section="menu"]')?.scrollIntoView({ behavior: isStill() ? "auto" : "smooth", block: "start" }); };
  return (
    <section ref={box} className="hero" data-section="top" onPointerMove={follow} onPointerLeave={rest}>
      <div className="wrap hero-in">
        <div className="hero-text">
          <h1 className="hero-title" lang="en" tabIndex={-1}>
            {SLOGAN_LINES.map((line) => <span key={line} className="hero-line"><span>{line}</span></span>)}
          </h1>
          <p className="hero-lead">{t("hero.lead")}</p>
          <div className="hero-cta">
            <button type="button" className="btn btn-plain" onClick={toMenu}>{t("hero.cta")}<ArrowDownIcon size={20} /></button>
            <Go to="/find-us" className="btn btn-outline">{t("nav.findUs")}</Go>
            <a href={GRAB_URL} className="btn btn-outline" target="_blank" rel="noreferrer">{t("nav.grab")}<OutIcon size={18} /></a>
          </div>
        </div>
        <m.div className="hero-stage" aria-hidden="true" style={{ y: sink, rotateX: rotX, rotateY: rotY, transformPerspective: 1200 }}>
          <div className="hero-place">
            {PEARLS.map(([x, y, size], n) => <i key={n} className="hero-pearl" style={{ left: x + "%", top: y + "%", width: size, height: size, animationDuration: (3.2 + n * 0.3).toFixed(1) + "s, 300ms", animationDelay: (-n * 0.7).toFixed(1) + "s, 400ms" }} />)}
            <m.span className="hero-disc" style={{ x: discX, y: discY }} initial={still ? false : { scale: 0.8 }} animate={held ? undefined : { scale: 1 }} transition={{ duration: 0.52, ease: [0.23, 1, 0.32, 1] }} {...OWN_CLOCK} />
            <m.div className="hero-cup" style={{ x: cupX, y: cupY }}>
              <m.div className="hero-cup" initial={still ? false : { y: 80, rotate: 6, opacity: 0 }} animate={held ? undefined : { y: 0, rotate: 0, opacity: 1 }} transition={{ ...SPRING.pop, delay: 0.12 }} {...OWN_CLOCK}>
                <img src={heroUrl} alt="" width={710} height={900} fetchPriority="high" loading="eager" decoding="async" draggable={false} onError={(e) => { e.currentTarget.hidden = true; }} />
                <span className="hero-glass" style={{ maskImage: `url(${heroUrl})`, WebkitMaskImage: `url(${heroUrl})` }}>
                  {DROPS.map((d, i) => <i key={i} className="hero-drop" data-slide={i < 3 ? "" : undefined} style={{ left: `${d.x}%`, top: `${d.y}%`, width: d.size, height: d.size * 1.3 }} />)}
                  <i className="hero-sweep" />
                </span>
              </m.div>
            </m.div>
          </div>
        </m.div>
      </div>
    </section>
  );
}
