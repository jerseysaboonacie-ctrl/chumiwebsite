// The pearl heap's physics (PearlPit): pure, so it is tested without a browser.
export interface Pearl { x: number; y: number; vx: number; vy: number; r: number }
// Heavy, slow pearls (owner, 2026-12-02: "move slower and more satisfyingly"): low gravity, air drag, a soft bounce.
const GRAVITY = 0.16, DRAG = 0.982, MAX_SPEED = 12, BOUNCE = 0.18, PASSES = 3, EASE_OUT = 0.4;

/** Pure physics step, exported for its test: gravity, the pointer pushing pearls away, pearl against pearl, walls and floor. */
export function stepPearls(ps: Pearl[], w: number, h: number, ptr: { x: number; y: number; vx: number; vy: number; on: boolean; R: number }): void {
  for (const p of ps) {
    p.vy += GRAVITY;
    p.vx *= DRAG; p.vy *= DRAG;
    const s = Math.hypot(p.vx, p.vy);
    if (s > MAX_SPEED) { p.vx *= MAX_SPEED / s; p.vy *= MAX_SPEED / s; }
    p.x += p.vx; p.y += p.vy;
    if (!ptr.on) continue;
    const dx = p.x - ptr.x, dy = p.y - ptr.y, m = ptr.R + p.r, d2 = dx * dx + dy * dy;
    if (d2 >= m * m || d2 < 0.01) continue;
    const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
    // Eased out of the pointer's circle over a few frames rather than snapped, with a gentle shove.
    p.x += nx * (m - d) * EASE_OUT; p.y += ny * (m - d) * EASE_OUT;
    p.vx += nx * 0.6 + ptr.vx * 0.1; p.vy += ny * 0.6 + ptr.vy * 0.1;
  }
  for (let pass = 0; pass < PASSES; pass++) {
    for (let i = 0; i < ps.length; i++) {
      const a = ps[i]!;
      for (let j = i + 1; j < ps.length; j++) {
        const b = ps[j]!, dx = b.x - a.x, dy = b.y - a.y, m = a.r + b.r, d2 = dx * dx + dy * dy;
        if (d2 >= m * m || d2 === 0) continue;
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, o = (m - d) / 2;
        a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o;
        const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (vn < 0) { const k = (-(1 + BOUNCE) * vn) / 2; a.vx -= k * nx; a.vy -= k * ny; b.vx += k * nx; b.vy += k * ny; }
      }
    }
    for (const p of ps) {
      if (p.x < p.r) { p.x = p.r; p.vx = Math.abs(p.vx) * BOUNCE; }
      if (p.x > w - p.r) { p.x = w - p.r; p.vx = -Math.abs(p.vx) * BOUNCE; }
      if (p.y > h - p.r) { p.y = h - p.r; p.vy = -Math.abs(p.vy) * BOUNCE; p.vx *= 0.96; }
    }
  }
}
