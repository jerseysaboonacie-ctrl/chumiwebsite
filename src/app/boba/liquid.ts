import { BufferAttribute, BufferGeometry, Color, Mesh, MeshPhysicalMaterial, SRGBColorSpace } from "three";
import { innerR } from "./cup.ts";

const HSL = { h: 0, s: 0, l: 0 };
const SYRUP = new Color("#b8731d");
export interface Palette { readonly top: string; readonly bottom: string; readonly split: number | null }
const AROUND = 72, UP = 28, CAP = 4, Y0 = .45, SPAN = 12.35;
const ss = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** The drink: one buffer whose positions and colours are rewritten when the level or the colours change; nothing is re-created. */
export class Liquid {
  readonly mesh: Mesh;
  private readonly pos: BufferAttribute;
  private readonly col: BufferAttribute;
  private readonly rows = UP + 1 + CAP;
  /** 1 for a drink with brown-sugar streaks. */
  readonly streak = { value: 0 };
  private readonly a = new Color();
  private readonly b = new Color();
  private readonly c = new Color();
  private readonly d = new Color();
  private readonly e = new Color();
  private readonly f = new Color();

  constructor() {
    const g = new BufferGeometry(), n = AROUND * this.rows, idx: number[] = [];
    this.pos = new BufferAttribute(new Float32Array(n * 3), 3); this.col = new BufferAttribute(new Float32Array(n * 3), 3);
    for (let j = 0; j < this.rows - 1; j++) for (let i = 0; i < AROUND; i++) {
      const p = j * AROUND + i, q = j * AROUND + ((i + 1) % AROUND);
      idx.push(p, q, p + AROUND, q, q + AROUND, p + AROUND);
    }
    g.setAttribute("position", this.pos); g.setAttribute("color", this.col); g.setIndex(idx);
    // Vertex colours carry the whole look: the mix of the two teas, and later the milk or clear base.
    const m = new MeshPhysicalMaterial({ vertexColors: true, roughness: .34, clearcoat: .3, clearcoatRoughness: .25, envMapIntensity: 1 });
    // Brown sugar running down the inside of the cup (Pearl Lava): drawn in the shader, so it follows any level without a seam.
    m.onBeforeCompile = (sh) => {
      sh.uniforms["uStreak"] = this.streak;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvP = position;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vP;\nuniform float uStreak;").replace("#include <color_fragment>", `#include <color_fragment>
        float an = atan(vP.x, vP.z), wv = .5 * sin(vP.y * .8) + .25 * sin(vP.y * 2.1 + 1.0);
        float sk = .6 * sin(an * 6.0 + wv * 2.2) + .5 * sin(an * 11.0 - wv * 2.6 + 2.0) + .22 * sin(an * 3.0 + vP.y * 1.7);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.12, .03, .007), .88 * uStreak * smoothstep(.42, .7, sk) * step(.5, length(vP.xz)));`);
    };
    this.mesh = new Mesh(g, m);
  }

  /** The same drink with nothing in motion. */
  set(level: number, top: string, bottom: string, split: number | null): void {
    const p = { top, bottom, split };
    this.paint(level, 0, p, p, 1, 0);
  }

  /**
   * `level` 0..1; `tilt` (rad) tips the surface; `mix` 0..1 turns the colours of `from` into those of `to`, from the bottom up;
   * `syrup` (cm) is the amber band at the bottom. `split` null: a plain top to bottom gradient.
   */
  paint(level: number, tilt: number, from: Palette, to: Palette, mix: number, syrup: number): void {
    const y1 = Y0 + level * SPAN, p = this.pos.array as Float32Array, c = this.col.array as Float32Array;
    this.a.set(from.top); this.b.set(from.bottom); this.d.set(to.top); this.e.set(to.bottom);
    for (let j = 0; j < this.rows; j++) {
      const side = j <= UP, h = side ? j / UP : 1, y = side ? Y0 + (y1 - Y0) * h : y1, R = innerR(Math.min(y, y1)) - .05, ring = side ? 1 : 1 - (j - UP) / CAP;
      for (let i = 0; i < AROUND; i++) {
        const th = (i / AROUND) * Math.PI * 2, v = j * AROUND + i, wob = .05 * Math.sin(3 * th) + .03 * Math.sin(7 * th + 1);
        const x = Math.sin(th) * R * ring, w = ss(0, 1, mix * 1.6 - h * .6);
        p[v * 3] = x; p[v * 3 + 1] = y + (h === 1 ? tilt * x : 0); p[v * 3 + 2] = Math.cos(th) * R * ring;
        this.c.copy(this.b).lerp(this.a, from.split === null ? h : ss(from.split - .14, from.split + .14, h + wob));
        this.f.copy(this.e).lerp(this.d, to.split === null ? h : ss(to.split - .14, to.split + .14, h + wob));
        this.c.lerp(this.f, w);
        if (syrup > 0) this.c.lerp(SYRUP, 1 - ss(syrup * .5, syrup * 1.3 + .4, y - Y0));
        this.c.getHSL(HSL, SRGBColorSpace); this.c.setHSL(HSL.h, Math.min(1, HSL.s * .9), HSL.l * .95, SRGBColorSpace);
        c[v * 3] = this.c.r; c[v * 3 + 1] = this.c.g; c[v * 3 + 2] = this.c.b;
      }
    }
    this.pos.needsUpdate = true; this.col.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals(); this.mesh.geometry.computeBoundingSphere();
  }

  /** Clear drinks are see-through and glow a little; milk is opaque. */
  look(alpha: number, glow: string): void {
    const m = this.mesh.material as MeshPhysicalMaterial, clear = Math.min(1, Math.max(0, (1 - alpha) / .2));
    m.opacity = alpha; m.transparent = alpha < .999; m.depthWrite = true;
    m.emissive.set(glow).multiplyScalar(.18 * clear);
    this.mesh.renderOrder = alpha < .999 ? 3 : 0;
  }
  /** The surface height in cm for a level. */
  static top = (level: number): number => Y0 + level * SPAN;
}
