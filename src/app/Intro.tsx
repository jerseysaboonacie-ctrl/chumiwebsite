import { useEffect, useState } from "react";
import type { CSSProperties, JSX } from "react";
import logoHead from "./assets/logo-head.png";
import { Sparkle } from "./icons.tsx";
import { setIntro } from "./intro.ts";
import { click } from "./sound.ts";

const RELEASE_MS = 3000, END_MS = 3320, CAP_MS = 3600, SKIP_MS = 160;
const SKIP_EVENTS = ["keydown", "pointerdown", "wheel", "touchstart"] as const;
const BODY = "M14 32H98L90 138Q89 144 83 144H29Q23 144 22 138Z";
const PEARLS: readonly (readonly [number, number])[] = [[32, 134], [46, 134], [60, 134], [74, 134], [39, 121], [53, 121], [67, 121]];
/** Where the sparkles pop, around the cup: uneven on purpose. */
const SPARKS: readonly { readonly l: string; readonly t: string; readonly s: number; readonly d: number }[] = [
  { l: "6%", t: "8%", s: 30, d: 2150 }, { l: "88%", t: "22%", s: 22, d: 2260 }, { l: "92%", t: "70%", s: 34, d: 2380 }, { l: "-2%", t: "62%", s: 18, d: 2480 },
];

/** The stage lights up, a cup fills with milk tea, the pearls drop, the face and the name come in, and the colour blooms out into the hero. Never takes input. */
export function Intro(): JSX.Element | null {
  const [phase, setPhase] = useState<"play" | "skip" | "done">("play");
  useEffect(() => {
    setIntro(true);
    const timers: number[] = [];
    let over = false;
    const finish = (): void => { if (over) return; over = true; setIntro(false); setPhase("done"); };
    const skip = (): void => {
      if (over) return;
      for (const t of timers) window.clearTimeout(t);
      timers.length = 0;
      setIntro(false);
      setPhase("skip");
      timers.push(window.setTimeout(finish, SKIP_MS));
    };
    const onVisibility = (): void => { if (document.visibilityState === "hidden") skip(); };
    // The pearls land at 70 % of each 480 ms fall, 1050 + 80 n ms in; the straw lands at 2140 ms. Silent unless the browser already allows sound.
    for (let n = 0; n < PEARLS.length; n++) timers.push(window.setTimeout(() => { click("pearl", n); }, 1386 + 80 * n));
    timers.push(window.setTimeout(() => { click("straw"); }, 2140));
    timers.push(window.setTimeout(() => { setIntro(false); }, RELEASE_MS), window.setTimeout(finish, END_MS), window.setTimeout(finish, CAP_MS));
    for (const e of SKIP_EVENTS) window.addEventListener(e, skip, { capture: true, passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      over = true;
      for (const t of timers) window.clearTimeout(t);
      for (const e of SKIP_EVENTS) window.removeEventListener(e, skip, { capture: true });
      document.removeEventListener("visibilitychange", onVisibility);
      setIntro(false);
    };
  }, []);
  if (phase === "done") return null;
  return (
    <div className="intro" data-testid="intro" aria-hidden="true" data-skip={phase === "skip" ? "" : undefined}>
      <i className="intro-light" />
      <i className="intro-glow" />
      <div className="intro-bloom" />
      <div className="intro-mark">
        <div className="intro-stage">
          <i className="intro-disc" />
          <i className="intro-ring" />
          <svg className="intro-cup" viewBox="0 0 112 154" focusable="false">
            <defs>
              <clipPath id="intro-clip"><path d={BODY} /></clipPath>
              <linearGradient id="intro-milk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f6d2b8" /><stop offset=".6" stopColor="#e9a77e" /><stop offset="1" stopColor="#d98f62" /></linearGradient>
              <radialGradient id="intro-pearl-fill" cx=".35" cy=".3" r=".8"><stop offset="0" stopColor="#6b3a2a" /><stop offset="1" stopColor="#2a120c" /></radialGradient>
            </defs>
            <ellipse cx="56" cy="149" rx="34" ry="4" fill="#2e1019" opacity=".15" />
            <g clipPath="url(#intro-clip)">
              <g className="intro-liquid">
                <rect x="0" y="33" width="112" height="130" fill="url(#intro-milk)" />
                <path className="intro-wave" d="M0 33Q14 24 28 33T56 33T84 33T112 33T140 33T168 33T196 33T224 33V40H0Z" fill="#f6d2b8" />
                <path className="intro-wave2" d="M0 35Q14 26 28 35T56 35T84 35T112 35T140 35T168 35T196 35T224 35V42H0Z" fill="#eebf9e" opacity=".8" />
              </g>
              {PEARLS.map(([px, py], i) => (
                <g key={i} className="intro-pearl" style={{ "--n": i } as CSSProperties}>
                  <circle cx={px} cy={py} r="7" fill="url(#intro-pearl-fill)" />
                  <circle cx={px - 2.5} cy={py - 2.5} r="2" fill="#fff" opacity=".75" />
                </g>
              ))}
              <path d="M25 40L31 134" stroke="#fff" strokeWidth="6" strokeLinecap="round" opacity=".5" fill="none" />
              <path d="M86 42L83 128" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".35" fill="none" />
            </g>
            <rect className="intro-straw" x="62" y="-20" width="8" height="84" rx="4" fill="var(--color-pink)" />
            <path className="intro-straw" d="M64 -14V56" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".45" fill="none" />
            {[-6, 0, 6].map((dx, i) => <circle key={i} className="intro-drop" style={{ "--dx": `${dx}px` } as CSSProperties} cx={50 + i * 12} cy="28" r="2.5" fill="#f6d2b8" />)}
            <path d={BODY} fill="none" stroke="var(--color-pink)" strokeWidth="4" strokeLinejoin="round" />
            <rect x="8" y="24" width="96" height="9" rx="4.5" fill="var(--color-paper)" stroke="var(--color-pink)" strokeWidth="4" />
          </svg>
          {SPARKS.map((k, i) => <span key={i} className="intro-spark" style={{ left: k.l, top: k.t, animationDelay: `${k.d}ms` }}><Sparkle size={k.s} /></span>)}
        </div>
        <img className="intro-logo" src={logoHead} alt="" width={660} height={552} decoding="async" onError={(e) => { e.currentTarget.hidden = true; }} />
      </div>
    </div>
  );
}
