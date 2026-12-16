import { Color, DynamicDrawUsage, IcosahedronGeometry, InstancedMesh, Matrix4, MeshPhysicalMaterial, MeshStandardMaterial, Quaternion, Vector3 } from "three";
import type { BufferGeometry, Texture } from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { innerR } from "./cup.ts";

const R = .55;
const smooth = (t: number): number => t * t * (3 - 2 * t);
const X = new Vector3(1, 0, 0);
const next = (counts: number[], i: number): number => { const n = counts[i] ?? 0; counts[i] = n + 1; return n; };

export function lumpy(detail: number, s: number): BufferGeometry {
  const raw = new IcosahedronGeometry(1, detail);
  raw.deleteAttribute("normal"); raw.deleteAttribute("uv");
  const g = mergeVertices(raw), p = g.attributes["position"];
  if (!p) return g;
  const v = new Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = R * (1 + .07 * Math.sin(2.6 * v.x + s) * Math.sin(3.1 * v.y + 2 * s) * Math.sin(2.8 * v.z + s) + .035 * Math.sin(5 * v.x + 3 * v.z + s));
    p.setXYZ(i, v.x * k, v.y * k * .96, v.z * k);
  }
  g.computeVertexNormals();
  return g;
}

export function pearlMaterial(phone: boolean, env: Texture): MeshStandardMaterial {
  return phone
    ? new MeshStandardMaterial({ color: 0x2b160e, roughness: .16, metalness: 0, envMap: env, envMapIntensity: 1.1, emissive: 0x2a0f05, emissiveIntensity: .35 })
    : new MeshPhysicalMaterial({ color: 0x2b160e, roughness: .32, metalness: 0, clearcoat: 1, clearcoatRoughness: .07, envMap: env, envMapIntensity: 1.1, emissive: 0x2a0f05, emissiveIntensity: .35 });
}

/** A pearl rests in the cup (`rest`); opened, it rises out through the mouth (`lift`) and ends on the mound at `to`. `extra`: part of the heap group (section only). `flat`: how thin it is pressed against the wall at rest (1: round). */
interface Pearl { shape: number; rest: Vector3; lift: Vector3; to: Vector3; delay: number; extra: boolean; flat: number; q: Quaternion; sc: Vector3; tint: number }

/** Points of a hexagonal grid inside `radius`; `shift` moves the grid so that a layer sits in the gaps of the one below. */
export function lattice(radius: number, pitch: number, shift: number): [number, number][] {
  const out: [number, number][] = [], n = Math.ceil(radius / pitch) + 2;
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
    const x = (i + j / 2) * pitch + shift * pitch * .5, z = j * pitch * .866 + shift * pitch * .29;
    if (Math.hypot(x, z) <= radius) out.push([x, z]);
  }
  return out;
}

const FLOOR = .35, PITCH = 1.1, LAYER = .9, FLAT = .22;
const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));

export class Pearls {
  readonly meshes: InstancedMesh[];
  private readonly list: Pearl[] = [];
  private readonly m = new Matrix4();
  private readonly pos = new Vector3();
  private readonly sc = new Vector3();
  /** The bed is drawn only for drinks that come with pearls (`base`); its ragged top and the drifting few only in the section (`heap`), since the builder draws its own toppings. */
  heap = true;
  base = true;

  constructor(rand: () => number, phone: boolean, env: Texture) {
    const mat = pearlMaterial(phone, env);
    const spin = (): Quaternion => new Quaternion(rand() - .5, rand() - .5, rand() - .5, rand() - .5).normalize();
    const rest: { at: Vector3; q: Quaternion; sc: Vector3; extra: boolean; flat: number }[] = [];
    // Against the wall: pressed thin along the wall's own slope, between the drink's skin and the plastic, so that it reads as a whole dark pearl
    // behind the plastic (the milk is opaque: a round one would show only where it touches). Nothing reaches past the plastic.
    const pressed = (a: number, y: number, extra: boolean): void => {
      const r = innerR(y) - .13, s = .95 + rand() * .1, nor = new Vector3(Math.sin(a), (innerR(y - .1) - innerR(y + .1)) / .2, Math.cos(a)).normalize();
      const q = new Quaternion().setFromUnitVectors(X, nor).multiply(new Quaternion().setFromAxisAngle(X, rand() * 6));
      rest.push({ at: new Vector3(Math.sin(a) * r, y, Math.cos(a) * r), q, sc: new Vector3(s, s, s), extra, flat: FLAT });
    };
    // Pearls sink: a loose bed on the floor, three full layers and a ragged fourth.
    for (let layer = 0; layer < 4; layer++) {
      const y = FLOOR + .6 + layer * LAYER, extra = layer === 3, keep = extra ? .5 : 1;
      const wall = innerR(y) - .13, n = Math.floor((2 * Math.PI * wall) / PITCH), turn = layer * .37;
      for (let i = 0; i < n; i++) if (rand() <= keep) pressed((i / n) * Math.PI * 2 + turn + (rand() - .5) * .12, y + (rand() - .5) * .16, extra);
      for (const [x, z] of lattice(wall - PITCH * .75, PITCH, layer % 3 - 1)) {
        if (rand() > keep) continue;
        const j = (): number => (rand() - .5) * .14, s = .93 + rand() * .14;
        rest.push({ at: new Vector3(x + j(), y + j(), z + j()), q: spin(), sc: new Vector3(s, s * (.92 + rand() * .16), s), extra, flat: 1 });
      }
    }
    // A few still drifting down after the shake, against the wall.
    for (let i = 0; i < 6; i++) pressed(rand() * Math.PI * 2, 4.6 + rand() * rand() * 3.4, true);
    // Opened, they make a mound above the cup: the lowest pearls take the lowest places.
    const mound: Vector3[] = [];
    for (const [rad, y, shift] of [[4.4, 20.4, 0], [3.6, 21.3, 1], [2.7, 22.1, -1], [1.6, 22.8, 0], [.6, 23.4, 1]] as const) {
      for (const [x, z] of lattice(rad, 1.15, shift).sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]))) mound.push(new Vector3(x, y + (rand() - .5) * .3, z));
    }
    rest.sort((a, b) => a.at.y - b.at.y).forEach((p, i) => {
      // They rise a little toward the middle: the pressed ones need the room to grow round again before the mouth.
      const lift = new Vector3(p.at.x * .8, 14.4 + rand() * 1.4, p.at.z * .8), to = mound[i % mound.length] ?? new Vector3(0, 23, 0);
      this.list.push({ shape: i % 3, rest: p.at, lift, to, delay: Math.min(.18, (p.at.y / 8) * .18), extra: p.extra, flat: p.flat, q: p.q, sc: p.sc, tint: .85 + rand() * .35 });
    });
    this.meshes = [0, 1, 2].map((s) => {
      const mesh = new InstancedMesh(lumpy(phone ? 3 : 4, s * 2.1 + .6), mat, this.list.filter((p) => p.shape === s).length);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      return mesh;
    });
    const col = new Color(), seen = [0, 0, 0];
    for (const p of this.list) this.meshes[p.shape]?.setColorAt(next(seen, p.shape), col.setScalar(p.tint));
  }

  /** `open` 0..1: the pearls rise out through the mouth, top ones first, and gather on the mound. `squash` (0..1) flattens the mound as it lands. */
  update(open: number, squash: number): void {
    const seen = [0, 0, 0];
    for (const p of this.list) {
      const up = smooth(clamp01((open - .2 + p.delay) / .45)), over = smooth(clamp01((open - .35) / .65));
      this.pos.copy(p.rest).lerp(p.lift, up).lerp(p.to, over);
      if (this.pos.y > 13) this.pos.y = 13 + (this.pos.y - 13) * (1 - squash * .04);
      this.sc.copy(p.sc).multiplyScalar((p.extra ? this.heap && this.base : this.base) ? 1 : 0);
      this.sc.x *= p.flat + (1 - p.flat) * Math.min(1, up * 3);
      this.m.compose(this.pos, p.q, this.sc);
      this.meshes[p.shape]?.setMatrixAt(next(seen, p.shape), this.m);
    }
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
  }
}
