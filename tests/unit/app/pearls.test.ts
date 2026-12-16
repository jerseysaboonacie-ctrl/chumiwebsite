// The pearl heap (PearlPit): pearls settle on the floor without sinking into each other, and the pointer pushes them away.
import { describe, expect, it } from "vitest";
import { type Pearl, stepPearls } from "../../../src/app/pearls.ts";

const W = 400, H = 300, R = 15;
const off = { x: -1e4, y: -1e4, vx: 0, vy: 0, on: false, R: 40 };
const heap = (): Pearl[] => Array.from({ length: 30 }, (_, i) => ({ x: R + (i % 13) * 2 * R + 3, y: -R - Math.floor(i / 13) * 3 * R, vx: 0, vy: 0, r: R }));
const settle = (ps: Pearl[], n = 600, ptr = off): Pearl[] => { for (let i = 0; i < n; i++) stepPearls(ps, W, H, ptr); return ps; };

describe("pearl heap", () => {
  it("settles inside the box, at rest, with no pearl sunk into another", () => {
    const ps = settle(heap());
    for (const p of ps) {
      expect(p.x).toBeGreaterThanOrEqual(p.r - 0.01); expect(p.x).toBeLessThanOrEqual(W - p.r + 0.01);
      expect(p.y).toBeLessThanOrEqual(H - p.r + 0.01);
      expect(Math.hypot(p.vx, p.vy)).toBeLessThan(0.5);
    }
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) expect(Math.hypot(ps[i]!.x - ps[j]!.x, ps[i]!.y - ps[j]!.y)).toBeGreaterThan(2 * R * 0.85);
  });
  it("the pointer sends the pearls away and, held there, clears its circle within a second", () => {
    const ps = settle(heap());
    const ptr = { x: W / 2, y: H - 5 * R, vx: 6, vy: -4, on: true, R: 40 }; // at the top of the heap, its circle clear of the floor
    stepPearls(ps, W, H, ptr);
    expect(ps.some((p) => Math.hypot(p.vx, p.vy) > 0.3)).toBe(true); // a gentle shove by design
    ptr.vx = ptr.vy = 0;
    settle(ps, 60, ptr);
    for (const p of ps) expect(Math.hypot(p.x - ptr.x, p.y - ptr.y)).toBeGreaterThan(ptr.R + p.r - 10);
  });
});
