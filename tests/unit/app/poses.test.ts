import { describe, expect, it } from "vitest";
import { poseAt, type Pose } from "../../../src/app/boba/poses.ts";

describe("timeline", () => {
  it("the seal is laid only once every part is back, and is done at the end", () => {
    for (let i = 0; i <= 1000; i++) { const r = poseAt(i / 1000, false); if (r.seal > 0) expect(Math.max(r.pearls, r.ice, r.milk, r.shell)).toBeLessThan(1e-9); }
    expect(poseAt(0, false).seal).toBe(0); expect(poseAt(1, false).seal).toBeCloseTo(2);
  });
  it("poses are continuous, and start and end closed", () => {
    for (const phone of [false, true]) {
      const keys = Object.keys(poseAt(0, phone)) as (keyof Pose)[];
      const lo: Record<string, number> = {}, hi: Record<string, number> = {};
      const rows: Pose[] = [];
      for (let i = 0; i <= 500; i++) rows.push(poseAt(i * 0.002, phone));
      for (const k of keys) { const v = rows.map((r) => r[k]); lo[k] = Math.min(...v); hi[k] = Math.max(...v); }
      const jumps: string[] = [];
      for (let i = 1; i < rows.length; i++) for (const k of keys) {
        const step = Math.abs(rows[i]![k] - rows[i - 1]![k]), range = hi[k]! - lo[k]!;
        // The landing bounce is a quick 4 % squash by design.
        if (step > (k === "squash" ? 0.1 : 0.05) * range + 1e-9) jumps.push(`${k}@${(i * 0.002).toFixed(3)} ${(step / range * 100).toFixed(1)}%`);
      }
      expect(jumps, `phone=${phone}`).toEqual([]);
      for (const p of [0, 1]) { const r = poseAt(p, phone); for (const v of [r.pearls, r.ice, r.milk, r.shell, r.squash]) expect(v).toBeCloseTo(0); }
    }
  });
});
