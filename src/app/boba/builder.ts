import { CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, SphereGeometry, Vector3 } from "three";
import type { Object3D } from "three";
import { innerR } from "./cup.ts";
import { Liquid } from "./liquid.ts";
import type { Palette } from "./liquid.ts";
import type { Pearls } from "./pearls.ts";
import { mix } from "./recipes.ts";
import type { Recipe } from "./recipes.ts";
import type { Toppings } from "./toppings.ts";

/** One number that chases its target with its own speed, so that a new target takes over from where the number is, moving. */
class Spring {
  v = 0;
  constructor(public x: number, public k: number, public c: number, public t = x) {}
  step(dt: number): void {
    for (let i = 0; i < 2; i++) { this.v += (this.k * (this.t - this.x) - this.c * this.v) * (dt / 2); this.x += this.v * (dt / 2); }
  }
  get still(): boolean { return Math.abs(this.t - this.x) < 5e-4 && Math.abs(this.v) < 5e-3; }
  jump(): void { this.x = this.t; this.v = 0; }
}
const damped = (k: number): [number, number] => [k, 2 * Math.sqrt(k)];

/** The foam of a finished milk drink: a disc with a lumpy edge and small bubbles. It grows from the surface. */
export class Froth {
  readonly group = new Group();
  private readonly disc: Mesh;
  private readonly bubbles: InstancedMesh;
  private readonly spots: Vector3[];
  private readonly m = new Matrix4();
  constructor(rand: () => number) {
    const geo = new CylinderGeometry(1, 1, 1, 56, 1), p = geo.attributes["position"];
    if (p) for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), th = Math.atan2(x, z), k = 1 + .04 * Math.sin(7 * th) + .03 * Math.sin(13 * th + 1); p.setX(i, x * k); p.setZ(i, z * k); }
    geo.computeVertexNormals();
    this.disc = new Mesh(geo, new MeshStandardMaterial({ color: "#fbf1e6", roughness: .7 }));
    this.spots = Array.from({ length: 120 }, () => { const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * .9; return new Vector3(Math.sin(a) * r, .06 + rand() * .14, Math.cos(a) * r); });
    this.bubbles = new InstancedMesh(new SphereGeometry(1, 8, 6), new MeshStandardMaterial({ color: "#fffaf3", roughness: .35 }), this.spots.length);
    this.group.add(this.disc, this.bubbles);
    this.group.visible = false;
  }
  /** `u` 0..1 is the growth; the disc is as wide as the drink at `top`. */
  update(u: number, top: number): void {
    this.group.visible = u > .01;
    if (!this.group.visible) return;
    const R = Math.max(1, innerR(top) - .2), thick = .55 * u;
    this.disc.scale.set(R, Math.max(.001, thick), R); this.disc.position.y = thick / 2;
    this.group.position.y = top - .1;
    const q = this.disc.quaternion;
    this.spots.forEach((s, i) => {
      const r = .06 + ((i * 37) % 14) / 70;
      this.m.compose(new Vector3(s.x * R, thick + s.y * u - .05, s.z * R), q, new Vector3(r * u, r * u * .8, r * u));
      this.bubbles.setMatrixAt(i, this.m);
    });
    this.bubbles.instanceMatrix.needsUpdate = true;
  }
}

export interface Parts { liquid: Liquid; toppings: Toppings; froth: Froth; pearls: Pearls; decal: Object3D | null }
export interface Look { yaw: number; squash: number; top: number }

/** What the builder's cup is doing: the level, the colours, the syrup, the froth, the toppings and the turn, each on its own spring. */
export class Brew {
  private recipe: Recipe | null = null;
  private from: Palette = { top: "#ffffff", bottom: "#ffffff", split: null };
  private to: Palette = this.from;
  private readonly level = new Spring(.02, ...damped(70));
  private readonly colour = new Spring(1, ...damped(90));
  private readonly syrup = new Spring(0, ...damped(110));
  private readonly alpha = new Spring(1, ...damped(90));
  private readonly foam = new Spring(0, ...damped(60));
  private readonly turn = new Spring(0, 90, 13);
  private readonly tilt = new Spring(0, 220, 9);
  private readonly squash = new Spring(0, 300, 18);
  private drag = 0;
  private kick = 0;
  private kickAt = 0;
  private toppingKey = "";
  private dirty = true;
  constructor(private readonly p: Parts) {}

  /** A fresh, empty cup with its ice turns in and fills (700 ms). */
  begin(r: Recipe): void {
    this.recipe = null; this.toppingKey = "";
    this.p.toppings.clear();
    this.level.x = .02; this.level.v = 0; this.level.k = 30; this.level.c = 11;
    this.turn.x = -50; this.turn.v = 0; this.drag = 0;
    this.set(r, false);
    this.level.x = .02; this.level.t = r.level; this.tilt.v = 1.3; this.dirty = true;
  }

  set(r: Recipe, animate: boolean): void {
    const prev = this.recipe;
    this.recipe = r;
    if (this.p.decal) ((this.p.decal as Mesh).material as MeshStandardMaterial).color.set(r.decal === "pink" ? "#e6127d" : "#ffffff");
    this.p.pearls.base = r.basePearls;
    const same = prev && prev.top === r.top && prev.bottom === r.bottom && prev.split === r.split;
    if (!same) {
      const k = this.colour.x;
      this.from = prev ? { top: mix(this.from.top, this.to.top, k), bottom: mix(this.from.bottom, this.to.bottom, k), split: k > .5 ? this.to.split : this.from.split } : { top: r.top, bottom: r.bottom, split: r.split };
      this.to = { top: r.top, bottom: r.bottom, split: r.split };
      this.colour.x = animate && prev ? 0 : 1; this.colour.v = 0; this.colour.t = 1;
    }
    if (animate && prev && r.level !== this.level.t) {
      this.level.k = 70; this.level.c = 2 * Math.sqrt(70);
      this.tilt.v += Math.sign(r.level - this.level.t) * 1.3;
    }
    this.level.t = r.level; this.syrup.t = r.syrup; this.alpha.t = r.alpha; this.foam.t = r.froth ? 1 : 0;
    if (!animate) for (const s of [this.level, this.syrup, this.alpha, this.foam]) s.jump();
    const key = r.toppings.join();
    if (key !== this.toppingKey) { this.toppingKey = key; this.p.toppings.set(r.toppings, Liquid.top(this.level.t), animate && prev !== null); }
    this.dirty = true;
  }

  /** The finger or the mouse is turning the cup (degrees, kept within 60); null lets go and it springs back. */
  grab(deg: number | null): void { this.drag = deg === null ? 0 : Math.max(-60, Math.min(60, deg)); this.turn.k = deg === null ? 70 : 140; this.turn.c = deg === null ? 9 : 18; this.dirty = true; }
  /** One 14 degree turn and back. */
  nudge(): void { this.kick = 14; this.kickAt = .25; this.dirty = true; }

  look(): Look { return { yaw: this.turn.x, squash: this.squash.x, top: Liquid.top(this.level.x) }; }

  /** Moves everything on by `dt` seconds; false when nothing is left to move. */
  step(dt: number): boolean {
    if (!this.recipe) return false;
    if (this.kickAt > 0) { this.kickAt -= dt; if (this.kickAt <= 0) this.kick = 0; }
    this.turn.t = this.drag + this.kick;
    const springs = [this.level, this.colour, this.syrup, this.alpha, this.foam, this.turn, this.tilt, this.squash];
    for (const s of springs) s.step(dt);
    const top = Liquid.top(this.level.x), r = this.recipe;
    const { landed, moving } = this.p.toppings.update(dt, top);
    this.squash.v += landed * .0036;
    this.p.liquid.paint(Math.max(.02, this.level.x), this.tilt.x, this.from, this.to, this.colour.x, this.syrup.x);
    this.p.liquid.look(this.alpha.x, r.top);
    this.p.froth.update(Math.max(0, this.foam.x), top);
    const going = this.dirty || moving || !springs.every((s) => s.still);
    this.dirty = false;
    return going;
  }
}
