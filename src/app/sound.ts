import { isStill } from "./motion.ts";

// Short synthesized clicks (PLAN-STAGE4 2). Web Audio only, no file. Never throws, never logs, never queues:
// nothing is played before the visitor has interacted, with reduced motion, or while the tab is hidden.
export type ClickKind = "pearl" | "straw" | "add";
interface Voice { readonly type: OscillatorType; readonly from: number; readonly to: number; readonly secs: number; readonly peak: number }
const VOICES: Readonly<Record<ClickKind, Voice>> = {
  pearl: { type: "sine", from: 900, to: 300, secs: 0.045, peak: 0.05 },
  straw: { type: "triangle", from: 420, to: 160, secs: 0.06, peak: 0.07 },
  add: { type: "sine", from: 700, to: 1200, secs: 0.05, peak: 0.05 },
};
let shared: AudioContext | null = null;

function context(): AudioContext | null {
  if (shared) return shared;
  const Ctor = (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext
    ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  shared = new Ctor();
  return shared;
}

function play(ctx: AudioContext, kind: ClickKind, n: number): void {
  const v = VOICES[kind], t = ctx.currentTime;
  const from = kind === "pearl" ? v.from + 40 * n : v.from;
  const osc = ctx.createOscillator(), gain = ctx.createGain(), master = ctx.createGain();
  master.gain.value = 0.6;
  osc.type = v.type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(v.to, t + v.secs);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(v.peak, t + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + v.secs);
  osc.connect(gain); gain.connect(master); master.connect(ctx.destination);
  osc.start(t); osc.stop(t + v.secs);
}

/** Starts one click and returns true, or returns false at once (and does nothing) when the browser would not allow it. */
export function click(kind: ClickKind, n = 0): boolean {
  try {
    if (typeof window === "undefined" || typeof document === "undefined") return false;
    if (document.visibilityState !== "visible" || isStill()) return false;
    if ((navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } }).userActivation?.hasBeenActive !== true) return false;
    const ctx = context();
    if (!ctx) return false;
    if (ctx.state === "running") { play(ctx, kind, n); return true; }
    // Not running: one resume() is tried, and the click is played only if it is running within 100 ms; nothing waits for later.
    const start = Date.now();
    void ctx.resume().then(() => { if (ctx.state === "running" && Date.now() - start <= 100) try { play(ctx, kind, n); } catch { /* silent */ } }, () => undefined);
    return false;
  } catch {
    return false;
  }
}
