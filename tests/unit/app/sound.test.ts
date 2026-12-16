// Stage 4 (PLAN-STAGE4 2): S4-4..S4-6. The click sound is synthesized; these tests stub the browser.
import { afterEach, describe, expect, it, vi } from "vitest";

interface Env { vis?: string; still?: boolean; active?: boolean; state?: string; resume?: () => Promise<void>; ctor?: "ok" | "none" | "throws" }
const log = { ctors: 0, oscillators: 0, starts: [] as number[], stops: [] as number[], gains: [] as number[] };
function stub(e: Env): void {
  log.ctors = 0; log.oscillators = 0; log.starts = []; log.stops = []; log.gains = [];
  const param = (sink?: number[]) => ({ value: 0, setValueAtTime: (v: number) => { sink?.push(v); }, exponentialRampToValueAtTime: (v: number) => { sink?.push(v); } });
  class Ctx {
    state = e.state ?? "running"; currentTime = 1; destination = {};
    constructor() { log.ctors++; if (e.ctor === "throws") throw new Error("no audio"); }
    resume = e.resume ?? (() => Promise.resolve());
    createOscillator() { log.oscillators++; return { type: "sine", frequency: param(), connect: () => undefined, start: (t: number) => log.starts.push(t), stop: (t: number) => log.stops.push(t) }; }
    createGain() { const g = param(log.gains); return { gain: g, connect: () => undefined }; }
  }
  const win: Record<string, unknown> = { addEventListener: () => undefined, matchMedia: () => ({ matches: e.still === true }) };
  if (e.ctor !== "none") win["AudioContext"] = Ctx;
  vi.stubGlobal("window", win);
  vi.stubGlobal("document", { visibilityState: e.vis ?? "visible" });
  vi.stubGlobal("navigator", { userActivation: { hasBeenActive: e.active ?? true } });
}
const load = async () => { vi.resetModules(); return (await import("../../../src/app/sound.ts")).click; };
afterEach(() => { vi.unstubAllGlobals(); });

describe("click sound", () => {
  it("[S4-4] no window, no AudioContext or a constructor that throws: false, never throws", async () => {
    stub({});
    const click = await load();
    vi.unstubAllGlobals();
    expect(() => click("add")).not.toThrow();
    expect(click("add")).toBe(false);
    stub({ ctor: "none" });
    expect((await load())("pearl", 3)).toBe(false);
    stub({ ctor: "throws" });
    expect((await load())("straw")).toBe(false);
  });
  it("[S4-5] no interaction, hidden tab or reduced motion never build a context; a suspended context stays silent", async () => {
    for (const e of [{ active: false }, { vis: "hidden" }, { still: true }] as Env[]) {
      stub(e);
      expect((await load())("add")).toBe(false);
      expect(log.ctors, JSON.stringify(e)).toBe(0);
    }
    for (const resume of [() => Promise.reject(new Error("blocked")), () => Promise.resolve()]) {
      stub({ state: "suspended", resume });
      expect((await load())("add")).toBe(false);
      await new Promise((r) => setTimeout(r, 150));
      expect(log.oscillators).toBe(0);
    }
  });
  it("[S4-6] a running context plays one short, quiet oscillator", async () => {
    for (const kind of ["pearl", "straw", "add"] as const) {
      stub({ state: "running" });
      expect((await load())(kind, 2)).toBe(true);
      expect(log.oscillators).toBe(1);
      expect(log.stops[0]! - log.starts[0]!).toBeLessThanOrEqual(0.06 + 1e-9);
      expect(log.gains.length).toBeGreaterThan(0);
      expect(Math.max(...log.gains)).toBeLessThanOrEqual(0.08);
    }
  });
});
