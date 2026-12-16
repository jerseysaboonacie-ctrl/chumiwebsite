import { useEffect, useRef } from "react";
import type { JSX } from "react";
import { useIntroPlaying } from "./intro.ts";
import { isLowData, isStill, usePaused } from "./motion.ts";
import { type Pearl, stepPearls } from "./pearls.ts";

const STEP_MS = 1000 / 60;

/** Boba pearls that drop into a heap and roll away from the cursor or finger (owner, 2026-12-02, after Gong Cha's footer).
 *  Decorative: aria-hidden, never takes a click (the pointer is read on window). Sleeps when still or out of view; a still heap with reduced motion, Save-Data or paused loops. */
export function PearlPit({ rows, className }: { readonly rows: number; readonly className: string }): JSX.Element {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const paused = usePaused(), playing = useIntroPlaying();
  useEffect(() => {
    const cv = ref.current, ctx = cv?.getContext("2d");
    if (!cv || !ctx || playing) return;
    const still = isStill() || isLowData() || paused;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const ptr = { x: -1e4, y: -1e4, vx: 0, vy: 0, on: false, R: 56 };
    const sprite = document.createElement("canvas");
    const ps: Pearl[] = [];
    let w = 0, h = 0, size = 0, raf = 0, last = 0, acc = 0, calm = 0, inView = false;

    const paintSprite = (r: number): void => {
      size = Math.ceil(r * 2.6);
      sprite.width = sprite.height = Math.ceil(size * dpr);
      const s = sprite.getContext("2d")!, c = sprite.width / 2, R = r * 1.15 * dpr;
      s.clearRect(0, 0, sprite.width, sprite.height);
      s.fillStyle = "rgb(46 16 25 / 0.28)";
      s.beginPath(); s.ellipse(c, c + R * 0.25, R * 0.95, R * 0.95, 0, 0, Math.PI * 2); s.fill();
      const g = s.createRadialGradient(c - R * 0.3, c - R * 0.35, R * 0.1, c, c, R);
      g.addColorStop(0, "#6b3524"); g.addColorStop(0.55, "#3a1a10"); g.addColorStop(1, "#1c0b06");
      s.fillStyle = g; s.beginPath(); s.arc(c, c, R, 0, Math.PI * 2); s.fill();
      s.fillStyle = "rgb(255 255 255 / 0.75)";
      s.beginPath(); s.ellipse(c - R * 0.38, c - R * 0.42, R * 0.2, R * 0.13, -0.6, 0, Math.PI * 2); s.fill();
    };
    const fit = (): void => {
      const box = cv.getBoundingClientRect(), was = w;
      w = box.width; h = box.height;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const r = Math.max(22, Math.min(46, w / 26));
      paintSprite(r);
      if (was > 0) for (const p of ps) p.x *= w / was;
      const n = Math.max(0, Math.floor((w / (2 * r)) * rows));
      // An even spread without Math.random (AR-01): the golden-ratio sequence.
      while (ps.length < n) { const i = ps.length, a = (i * 0.618034) % 1, b = (i * 0.754878) % 1, c = (i * 0.569840) % 1; ps.push({ x: r + a * Math.max(1, w - 2 * r), y: -r - b * h, vx: 0, vy: 0, r: r * (0.88 + c * 0.24) }); }
      ps.length = n;
      ptr.R = Math.max(44, r * 1.8);
    };
    const draw = (): void => {
      ctx.clearRect(0, 0, w, h);
      for (const p of ps) { const s = size * (p.r / (size / 2.6)); ctx.drawImage(sprite, p.x - s / 2, p.y - s / 2, s, s); }
    };
    const frame = (t: number): void => {
      acc += Math.min(64, t - last); last = t;
      while (acc >= STEP_MS) { stepPearls(ps, w, h, ptr); acc -= STEP_MS; }
      draw();
      let e = 0;
      for (const p of ps) e += p.vx * p.vx + p.vy * p.vy;
      calm = !ptr.on && e < 0.01 * ps.length ? calm + 1 : 0;
      raf = calm > 90 ? 0 : requestAnimationFrame(frame);
    };
    const wake = (): void => { if (raf || !inView || still) return; last = performance.now(); acc = 0; calm = 0; raf = requestAnimationFrame(frame); };
    const settle = (): void => {
      // The still heap: pearls start in loose rows at the floor and settle without being drawn.
      ps.forEach((p, i) => { const per = Math.max(1, Math.floor(w / (2 * p.r))); p.x = p.r + (i % per) * 2 * p.r + (Math.floor(i / per) % 2) * p.r; p.y = h - p.r - Math.floor(i / per) * 1.8 * p.r; p.vx = p.vy = 0; });
      for (let i = 0; i < 240; i++) stepPearls(ps, w, h, ptr);
      draw();
    };
    const move = (e: PointerEvent): void => {
      const box = cv.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top;
      const near = x > -ptr.R && x < w + ptr.R && y > -ptr.R && y < h + ptr.R;
      if (!near) { ptr.on = false; return; }
      ptr.vx = ptr.on ? x - ptr.x : 0; ptr.vy = ptr.on ? y - ptr.y : 0;
      ptr.x = x; ptr.y = y; ptr.on = true;
      wake();
    };
    const leave = (e: PointerEvent): void => { if (e.pointerType !== "mouse" || e.relatedTarget === null) ptr.on = false; };

    fit();
    if (still) settle();
    const sizes = new ResizeObserver(() => { fit(); if (still) settle(); else wake(); });
    sizes.observe(cv);
    const view = new IntersectionObserver((seen) => {
      inView = seen.some((s) => s.isIntersecting);
      if (inView) wake(); else { cancelAnimationFrame(raf); raf = 0; }
    });
    view.observe(cv);
    if (!still) {
      window.addEventListener("pointermove", move, { passive: true });
      window.addEventListener("pointerdown", move, { passive: true });
      window.addEventListener("pointerup", leave, { passive: true });
      window.addEventListener("pointercancel", leave, { passive: true });
      document.addEventListener("pointerout", leave, { passive: true });
    }
    return () => {
      cancelAnimationFrame(raf);
      sizes.disconnect(); view.disconnect();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", move);
      window.removeEventListener("pointerup", leave);
      window.removeEventListener("pointercancel", leave);
      document.removeEventListener("pointerout", leave);
    };
  }, [rows, paused, playing]);
  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
