import {
  AddEquation, BackSide, CanvasTexture, CircleGeometry, Color, CustomBlending, CylinderGeometry, DoubleSide, FrontSide, Group, InstancedMesh, LatheGeometry,
  Matrix4, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor, Quaternion, PlaneGeometry, SRGBColorSpace, SphereGeometry, TextureLoader,
  TorusGeometry, Vector2, Vector3,
} from "three";
import type { BufferGeometry, Material, Texture } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { DEG } from "./poses.ts";

export function mulberry32(seed: number): () => number {
  let a = seed;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Outer wall as (radius, height) in cm; 1 unit = 1 cm, floor at 0.
const OUTER: readonly (readonly [number, number])[] = [[0, .35], [2.55, .35], [2.75, 0], [3.02, 0], [3.08, .25], [3.12, 1.3], [3.2, 1.45], [3.22, 1.75], [3.93, 9.6], [4.05, 9.75],
  [4.07, 10], [4.18, 11.2], [4.29, 11.35], [4.31, 11.6], [4.43, 12.6], [4.54, 12.75], [4.62, 13.5], [4.72, 13.6]];
export const WALL = .07, RIM_Y = 13.6;

/** Outer radius at height y (above the foot). */
export function outerR(y: number): number {
  for (let i = 1; i < OUTER.length; i++) {
    const a = OUTER[i - 1], b = OUTER[i];
    if (a && b && y <= b[1] && b[1] > a[1]) return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]);
  }
  return 4.72;
}
export const innerR = (y: number): number => outerR(y) - WALL;

/** Alpha rises toward the edge, so that clear plastic is nearly invisible face-on and bright at the rim. Light adds to the picture instead of being thinned by the alpha. */
export function glass(m: MeshPhysicalMaterial, lo: number, hi: number, power = 2.6, gain = 1): MeshPhysicalMaterial {
  m.transparent = true; m.depthWrite = false;
  m.blending = CustomBlending; m.blendEquation = AddEquation; m.blendSrc = OneFactor; m.blendDst = OneMinusSrcAlphaFactor;
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace("#include <opaque_fragment>",
      `diffuseColor.a = mix(${lo.toFixed(3)}, ${hi.toFixed(3)}, pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), ${power.toFixed(2)}));\noutgoingLight *= ${gain.toFixed(2)};\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `glass${lo}${hi}${power}${gain}`;
  return m;
}

export function makeShell(phone: boolean, decal: "pink" | "white", picture: Texture | null, order: { disposables: (BufferGeometry | Material | Texture)[] }): Group {
  const g = new Group(), seg = phone ? 64 : 96;
  const profile = [...OUTER.map(([r, y]) => new Vector2(r, y)), ...OUTER.map(([r, y]) => new Vector2(Math.max(0, r - WALL), y)).reverse()];
  const wall = new LatheGeometry(profile, seg);
  const mat = (side: typeof BackSide | typeof FrontSide): MeshPhysicalMaterial => glass(new MeshPhysicalMaterial({
    color: 0x000000, roughness: .1, metalness: 0, ior: 1.45, envMapIntensity: .8, clearcoat: phone ? 0 : .5, clearcoatRoughness: .08, side,
  }), .04, .3, 2.6, .4);
  const back = new Mesh(wall, mat(BackSide)), front = new Mesh(wall, mat(FrontSide));
  back.renderOrder = 1; front.renderOrder = 6;
  const rimMat = glass(new MeshPhysicalMaterial({ color: 0x000000, roughness: .05, envMapIntensity: 2.4, clearcoat: 1, clearcoatRoughness: .03 }), .4, .85, 1.2);
  const rim = new Mesh(new TorusGeometry(4.76, .13, 12, seg), rimMat);
  rim.rotation.x = Math.PI / 2; rim.position.y = RIM_Y + .02; rim.renderOrder = 6;
  g.add(back, front, rim);
  order.disposables.push(wall, rim.geometry, back.material, front.material, rimMat);
  if (picture) g.add(makeDecal(decal, picture, order));
  return g;
}

/** The logo on the wall: a patch of the wall's own cone, a little outside it, with the picture's own proportions. */
function makeDecal(kind: "pink" | "white", picture: Texture, order: { disposables: (BufferGeometry | Material | Texture)[] }): Mesh {
  const aspect = (picture.image as { width: number; height: number }).width / (picture.image as { width: number; height: number }).height;
  const mid = 6.1, width = 100 * DEG * outerR(mid), height = width / aspect, top = mid + height / 2, bottom = mid - height / 2;
  const geo = new CylinderGeometry(outerR(top) + .02, outerR(bottom) + .02, height, 48, 1, true, -50 * DEG, 100 * DEG);
  const color = new Color(kind === "pink" ? "#e6127d" : "#ffffff");
  const m = new MeshBasicMaterial({ map: picture, color, toneMapped: false, transparent: true, depthWrite: false, side: FrontSide });
  const mesh = new Mesh(geo, m);
  mesh.position.y = mid; mesh.renderOrder = 8; mesh.name = "decal";
  // The picture's front faces the camera when the cup's yaw is 12 degrees (the last pose of the section).
  mesh.rotation.y = -12 * DEG;
  order.disposables.push(geo, m);
  return mesh;
}

/** The sealing film with the logo printed on it, and the machine's press ram that lays it; `apply` places both. */
export function makeLid(phone: boolean, decal: Mesh | null, order: { disposables: (BufferGeometry | Material | Texture)[] }): { film: Mesh; press: Mesh } {
  const disc = new CircleGeometry(4.85, phone ? 48 : 96).rotateX(-Math.PI / 2);
  const film = new Mesh(disc, glass(new MeshPhysicalMaterial({ color: 0x000000, roughness: .06, envMapIntensity: 1.8, clearcoat: 1, clearcoatRoughness: .04 }), .1, .6, 1.8, .8));
  film.position.y = RIM_Y + .15; film.renderOrder = 9; // on top of the rim torus (top at RIM_Y + .15)
  const ram = new CylinderGeometry(5.3, 5.3, 10, phone ? 32 : 64);
  const press = new Mesh(ram, new MeshStandardMaterial({ color: "#d8d2cc", metalness: .85, roughness: .3 }));
  order.disposables.push(disc, film.material as Material, ram, press.material);
  if (decal) {
    const mat = decal.material as MeshBasicMaterial, img = mat.map?.image as { width: number; height: number } | undefined;
    const plane = new PlaneGeometry(6.4, img ? 6.4 * img.height / img.width : 5.2).rotateX(-Math.PI / 2);
    // The wall logo's own material, so showSection's pink or white tint applies here too.
    const logo = new Mesh(plane, mat);
    // Picture top toward the far side; faces the camera at yaw 12 degrees, like the wall logo.
    logo.position.y = .01; logo.rotation.y = -12 * DEG; logo.renderOrder = 10;
    film.add(logo); order.disposables.push(plane);
  }
  return { film, press };
}

export function loadDecal(url: string): Promise<Texture> {
  return new TextureLoader().loadAsync(url).then((t) => { t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t; });
}

/** Water drops on the outside of the wall, seeded; none where the logo is. */
export function makeDroplets(rand: () => number, n: number): InstancedMesh {
  const geo = new SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  const m = glass(new MeshPhysicalMaterial({ color: 0x000000, roughness: .05, envMapIntensity: 1.2, clearcoat: 1, clearcoatRoughness: 0 }), .03, .16, 1.4, .55);
  const mesh = new InstancedMesh(geo, m, n);
  const up = new Vector3(0, 1, 0), mat = new Matrix4(), q = new Quaternion(), pos = new Vector3(), nor = new Vector3(), sc = new Vector3();
  for (let i = 0; i < n; i++) {
    let a = rand() * Math.PI * 2;
    const y = 1.5 + rand() * 11, away = Math.abs(Math.atan2(Math.sin(a + 12 * DEG), Math.cos(a + 12 * DEG)));
    if (y > 2.6 && y < 9.4 && away < 56 * DEG) a += Math.PI;
    const r = outerR(y), slope = (outerR(y + .1) - outerR(y - .1)) / .2, s = .035 + rand() * rand() * .12;
    nor.set(Math.sin(a), -slope, Math.cos(a)).normalize();
    pos.set(Math.sin(a) * r, y, Math.cos(a) * r).addScaledVector(nor, -s * .1);
    q.setFromUnitVectors(up, nor);
    sc.set(s, s * .55, s * (.8 + rand() * .4));
    mat.compose(pos, q, sc); mesh.setMatrixAt(i, mat);
  }
  mesh.renderOrder = 7;
  return mesh;
}

export function makeIce(rand: () => number): { mesh: Mesh; home: Vector3; turn: number; dir: number }[] {
  const geo = new RoundedBoxGeometry(1.75, 1.75, 1.75, 4, .28);
  const m = glass(new MeshPhysicalMaterial({ color: 0x0c080a, roughness: .08, envMapIntensity: 1.4, clearcoat: 1, clearcoatRoughness: .05, side: DoubleSide }), .25, .8, 2);
  return Array.from({ length: 7 }, (_, i) => {
    const mesh = new Mesh(geo, m), y = 9.7 + rand() * 2.3, a = (i / 7) * Math.PI * 2 + rand() * .5;
    const r = Math.max(0, innerR(y) - 1.75 + rand() * .2);
    mesh.rotation.set(rand() * 1.4, rand() * 3, rand() * 1.4);
    mesh.renderOrder = 4;
    const home = new Vector3(Math.sin(a) * r, y, Math.cos(a) * r);
    mesh.position.copy(home);
    return { mesh, home, turn: mesh.rotation.y, dir: rand() < .5 ? -1 : 1 };
  });
}

/** Soft pink shadow under the cup. */
export function makeShadow(): Mesh {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d");
  if (x) { const g = x.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, "rgba(122,8,64,0.34)"); g.addColorStop(.55, "rgba(122,8,64,0.14)"); g.addColorStop(1, "rgba(122,8,64,0)"); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
  const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace;
  const mesh = new Mesh(new CircleGeometry(6.5, 48), new MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }));
  mesh.rotation.x = -Math.PI / 2; mesh.position.y = -.02; mesh.renderOrder = 0;
  return mesh;
}
