import { DynamicDrawUsage, Group, InstancedMesh, Matrix4, MeshPhysicalMaterial, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3 } from "three";
import type { BufferGeometry, Material, Texture } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { innerR } from "./cup.ts";
import { lattice, lumpy, pearlMaterial } from "./pearls.ts";
import type { ToppingId } from "./recipes.ts";

const GRAVITY = 90, BOUNCE = .22, START_Y = 24, OUT_S = .22, STEER = 7, EASE = 12;

interface Spec { count: number; pitch: number; step: number; size: Vector3; geometry: (phone: boolean) => BufferGeometry; material: (phone: boolean, env: Texture) => Material; order: number }
const box = (x: number, y: number, z: number): BufferGeometry => new RoundedBoxGeometry(x, y, z, 3, Math.min(x, y, z) * .3);
const glassy = (color: string, opacity: number, roughness: number): MeshPhysicalMaterial =>
  new MeshPhysicalMaterial({ color, transparent: true, opacity, roughness, clearcoat: 1, clearcoatRoughness: .1, depthWrite: false });
const solid = (color: string, roughness: number): MeshStandardMaterial => new MeshStandardMaterial({ color, roughness, metalness: 0 });
const ONE = new Vector3(1, 1, 1);

const SPECS: Readonly<Record<ToppingId, Spec>> = {
  "brown-sugar-bubbles": { count: 117, pitch: 1.1, step: .78, size: ONE, geometry: (p) => lumpy(p ? 3 : 4, .6), material: (p, env) => pearlMaterial(p, env), order: 5 },
  "brown-sugar-konjac-pearl": { count: 60, pitch: .9, step: .7, size: ONE, geometry: () => new SphereGeometry(.42, 20, 14), material: () => glassy("#9a5a22", .72, .15), order: 5 },
  "white-konjac-pearl": { count: 60, pitch: .9, step: .7, size: ONE, geometry: () => new SphereGeometry(.42, 20, 14), material: () => glassy("#f4efe9", .62, .15), order: 5 },
  "coconut-jelly": { count: 34, pitch: 1.2, step: .45, size: ONE, geometry: () => box(1.1, .4, .4), material: () => glassy("#fdfdf8", .55, .2), order: 5 },
  "grass-jelly": { count: 24, pitch: .95, step: .8, size: ONE, geometry: () => box(.8, .8, .8), material: () => solid("#17120f", .12), order: 5 },
  pudding: { count: 8, pitch: 1.8, step: 1, size: ONE, geometry: () => box(1.5, 1, 1.2), material: () => solid("#f2cf7a", .25), order: 5 },
};

type State = "wait" | "fall" | "rest" | "out" | "gone";
interface Piece { pos: Vector3; vel: Vector3; q: Quaternion; axis: Vector3; spin: number; tgt: Vector3; rel: Vector3; state: State; t: number; s: number; hit: boolean }
interface Kind { id: ToppingId; mesh: InstancedMesh; pieces: Piece[]; wanted: boolean; active: number }

/** Whatever the customer adds drops onto the drink, bounces once and settles; a removed one lifts and shrinks. Pieces in flight finish toward their new place. */
export class Toppings {
  readonly group = new Group();
  private readonly kinds = new Map<ToppingId, Kind>();
  private readonly m = new Matrix4();
  private readonly sc = new Vector3();
  private readonly tmp = new Quaternion();
  constructor(private readonly rand: () => number, private readonly phone: boolean, private readonly env: Texture) {}

  private kind(id: ToppingId): Kind {
    let k = this.kinds.get(id);
    if (k) return k;
    const spec = SPECS[id], mesh = new InstancedMesh(spec.geometry(this.phone), spec.material(this.phone, this.env), spec.count);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage); mesh.frustumCulled = false; mesh.renderOrder = spec.order; mesh.visible = false;
    this.group.add(mesh);
    const r = this.rand, pieces: Piece[] = Array.from({ length: spec.count }, () => ({
      pos: new Vector3(), vel: new Vector3(), q: new Quaternion(r() - .5, r() - .5, r() - .5, r() - .5).normalize(), axis: new Vector3(r() - .5, r() - .5, r() - .5).normalize(),
      spin: 0, tgt: new Vector3(), rel: new Vector3(), state: "gone", t: 0, s: .92 + r() * .16, hit: false,
    }));
    k = { id, mesh, pieces, wanted: false, active: 0 };
    this.kinds.set(id, k);
    return k;
  }

  /** Where each wanted topping rests on the top disc: its own wedge, stacked in layers when the wedge is small. */
  private place(top: number): void {
    const on = [...this.kinds.values()].filter((k) => k.wanted), n = on.length, R = Math.max(1, innerR(top) - .6);
    on.forEach((k, i) => {
      // With several toppings each needs fewer pieces for its wedge, or the heaps would stand tall.
      const spec = SPECS[k.id], a0 = (i / n) * Math.PI * 2, wedge = (Math.PI * 2) / n, found: Vector3[] = [];
      k.active = Math.min(spec.count, Math.ceil((spec.count / n) * 1.3));
      for (let layer = 0; found.length < k.active && layer < (n > 1 ? 2 : 3); layer++) {
        // Each layer is smaller than the one under it, so that the heap is a mound and not a block.
        const pts = lattice(R * Math.max(.2, 1 - .16 * layer), spec.pitch, layer % 2).filter(([x, z]) => {
          if (n === 1) return true;
          const d = (((Math.atan2(x, z) - a0) % (Math.PI * 2)) + Math.PI * 4) % (Math.PI * 2);
          return d < wedge && Math.hypot(x, z) > .3;
        }).sort((p, q) => Math.hypot(p[0], p[1]) - Math.hypot(q[0], q[1]));
        for (const [x, z] of pts) found.push(new Vector3(x, layer * spec.step + .15 + .5 * (1 - (Math.hypot(x, z) / R) ** 2), z));
      }
      k.active = Math.min(k.active, found.length);
      k.pieces.forEach((p, j) => { p.tgt.copy(found[j % Math.max(1, found.length)] ?? p.tgt); });
    });
  }

  private spawn(p: Piece, animate: boolean, delay: number): void {
    const R = this.rand;
    p.rel.copy(p.tgt); p.s = .92 + R() * .16; p.hit = false;
    if (!animate) { p.state = "rest"; return; }
    p.state = "wait"; p.t = -delay;
    p.pos.set(p.tgt.x + (R() - .5) * 2, START_Y + R() * 3, p.tgt.z + (R() - .5) * 2); p.vel.set(0, -R() * 8, 0);
    p.spin = 6 + R() * 8;
  }

  /** The set of toppings now wanted. New ones start to fall (with `animate` false they are simply there); dropped ones lift and shrink. */
  set(ids: readonly ToppingId[], top: number, animate: boolean): void {
    for (const id of ids) this.kind(id).wanted = true;
    for (const k of this.kinds.values()) if (!ids.includes(k.id)) k.wanted = false;
    this.place(top);
    const R = this.rand;
    for (const k of this.kinds.values()) {
      k.pieces.forEach((p, j) => {
        const live = p.state === "rest" || p.state === "fall" || p.state === "wait";
        if (k.wanted && j < k.active) { if (!live) this.spawn(p, animate, (j / Math.max(1, k.active)) * .3 + R() * .3); }
        else if (live) { p.state = animate ? "out" : "gone"; p.t = 0; }
      });
    }
  }

  /** Steps the pieces. Returns how many touched the drink for the first time, and whether anything is still moving. */
  update(dt: number, top: number): { landed: number; moving: boolean } {
    let landed = 0, moving = false;
    const ease = 1 - Math.exp(-EASE * dt), steer = 1 - Math.exp(-STEER * dt);
    for (const k of this.kinds.values()) {
      let shown = false;
      k.pieces.forEach((p, j) => {
        let scale = p.s;
        if (p.state === "wait") { p.t += dt; moving = true; if (p.t >= 0) p.state = "fall"; else scale = 0; }
        if (p.state === "fall") {
          moving = true;
          p.vel.y -= GRAVITY * dt; p.pos.y += p.vel.y * dt;
          p.pos.x += (p.tgt.x - p.pos.x) * steer; p.pos.z += (p.tgt.z - p.pos.z) * steer;
          p.q.premultiply(this.tmp.setFromAxisAngle(p.axis, p.spin * dt));
          const floor = top + p.tgt.y;
          if (p.pos.y <= floor && p.vel.y < 0) {
            if (!p.hit) { landed++; p.hit = true; }
            p.pos.y = floor; p.vel.y = -p.vel.y * BOUNCE; p.spin *= .4;
            if (p.vel.y < 6) { p.state = "rest"; p.rel.set(p.pos.x, p.tgt.y, p.pos.z); }
          }
        } else if (p.state === "rest") {
          p.rel.x += (p.tgt.x - p.rel.x) * ease; p.rel.y += (p.tgt.y - p.rel.y) * ease; p.rel.z += (p.tgt.z - p.rel.z) * ease;
          if (p.rel.distanceToSquared(p.tgt) > 1e-6) moving = true;
          p.pos.set(p.rel.x, top + p.rel.y, p.rel.z);
        } else if (p.state === "out") {
          p.t += dt; moving = true;
          const u = Math.min(1, p.t / OUT_S);
          p.pos.set(p.rel.x, top + p.rel.y + 1.5 * u, p.rel.z); scale = p.s * (1 - u);
          if (u >= 1) p.state = "gone";
        }
        if (p.state === "gone") scale = 0; else if (p.state !== "wait") shown = true;
        this.m.compose(p.pos, p.q, this.sc.set(scale, scale, scale));
        k.mesh.setMatrixAt(j, this.m);
      });
      k.mesh.instanceMatrix.needsUpdate = true;
      k.mesh.visible = shown || k.pieces.some((p) => p.state === "wait");
    }
    return { landed, moving };
  }

  clear(): void { for (const k of this.kinds.values()) { k.wanted = false; k.mesh.visible = false; for (const p of k.pieces) p.state = "gone"; } }
}
