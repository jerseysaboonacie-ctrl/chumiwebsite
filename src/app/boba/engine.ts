import {
  BackSide, BoxGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, NeutralToneMapping, PerspectiveCamera, PMREMGenerator, Scene, SRGBColorSpace, Vector3, WebGLRenderer,
} from "three";
import type { BufferGeometry, Material, Object3D, Texture, WebGLRenderTarget } from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import decalUrl from "../assets/logo-decal.png";
import { Brew, Froth } from "./builder.ts";
import { innerR, loadDecal, makeDroplets, makeIce, makeLid, makeShadow, makeShell, mulberry32, RIM_Y } from "./cup.ts";
import { Liquid } from "./liquid.ts";
import { Pearls } from "./pearls.ts";
import { Toppings } from "./toppings.ts";
import { DEG, distance, poseAt } from "./poses.ts";
import type { Pose } from "./poses.ts";
import type { Recipe } from "./recipes.ts";

export type Anchor = "pearls" | "ice" | "milk" | "cup";
export interface Stage {
  setPose(p: Pose): void;
  /** Builder only: the drink as it now is (animated), a turn by the finger (degrees; null lets go), and the little turn when every step is answered. */
  setRecipe(r: Recipe, animate: boolean): void;
  turn(deg: number | null): void;
  nudge(): void;
  /** Pixels inside the host. */
  project(anchor: Anchor): { x: number; y: number };
  release(): void;
}
/** `builder`: a fixed pose and a drink that changes, with its own frame loop; otherwise the scroll-driven section. */
export interface Options { onLost(): void; onFrame?(): void; builder?: boolean; /** The builder has taken the canvas; wait with `whenFree`. */ onRevoke?(): void }

const IDLE_MS = 30_000;
const CALM = poseAt(1, false);

interface World {
  renderer: WebGLRenderer; scene: Scene; camera: PerspectiveCamera; env: WebGLRenderTarget; studio: WebGLRenderTarget; root: Group; shell: Group; shadow: Mesh; liquid: Liquid; pearls: Pearls; tops: Toppings; froth: Froth;
  ice: ReturnType<typeof makeIce>; droplets: Mesh; brew: Brew; decal: Object3D | null; film: Mesh; press: Mesh; recipe: Recipe; phone: boolean; texture: Texture | null; pose: Pose; frames: number[]; last: number; slow: boolean;
}
let world: World | null = null;
let current: { host: HTMLElement; o: Options; drop(): void } | null = null;
let idle = 0;
const freed: (() => void)[] = [];
/** Runs `f` once the canvas has been given back (a section whose canvas the builder took asks for it again then). */
export const whenFree = (f: () => void): void => { freed.push(f); };
// Headless checks only (preview and test builds): the slow-frame fallback is skipped.
const force = (): boolean => __BUILD__ !== "final" && new URLSearchParams(location.search).get("gpu") === "force";

/** What the pearls reflect: a dark room with a few soft lamps, so that their edges stay black instead of grey. */
function softboxes(): Scene {
  const s = new Scene(), box = new BoxGeometry();
  const put = (color: string, k: number, at: [number, number, number], size: [number, number, number]): void => {
    const m = new Mesh(box, new MeshBasicMaterial({ color })); m.material.color.multiplyScalar(k);
    m.position.set(...at); m.scale.set(...size); m.lookAt(0, 0, 0); s.add(m);
  };
  const room = new Mesh(box, new MeshBasicMaterial({ color: "#1a0c08", side: BackSide })); room.scale.setScalar(40); s.add(room);
  put("#fff4e8", 16, [5, 9, 6], [5, 3, .1]); put("#ffffff", 7, [-8, 5, 4], [1.2, 7, .1]); put("#ffc9a0", 3, [3, -5, 8], [6, 1, .1]); put("#ffd6e6", 5, [0, 6, -9], [8, 1.5, .1]);
  return s;
}

async function build(recipe: Recipe, phone: boolean): Promise<World> {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.toneMapping = NeutralToneMapping; renderer.toneMappingExposure = 1; renderer.outputColorSpace = SRGBColorSpace; renderer.setClearColor(0x000000, 0);
  const scene = new Scene(), camera = new PerspectiveCamera(24, 1, 5, 400);
  const pmrem = new PMREMGenerator(renderer), env = pmrem.fromScene(new RoomEnvironment(), 0.04), studio = pmrem.fromScene(softboxes(), 0.02);
  pmrem.dispose();
  scene.environment = env.texture; scene.environmentIntensity = 0.85;
  const key = new DirectionalLight("#fff3e8", 1.1); key.position.set(6, 12, 9);
  const rim = new DirectionalLight("#ffd6e6", 3); rim.position.set(-9, 8, -8);
  scene.add(key, rim, new HemisphereLight("#ffffff", "#f4b6cb", 0.35));

  const rand = mulberry32(7), texture = await loadDecal(decalUrl).catch(() => null);
  const root = new Group(), tracked = { disposables: [] as (BufferGeometry | Material | Texture)[] };
  const shell = makeShell(phone, recipe.decal, texture, tracked);
  const droplets = makeDroplets(rand, phone ? 45 : 110);
  shell.add(droplets);
  const liquid = new Liquid(), pearls = new Pearls(rand, phone, studio.texture), ice = makeIce(rand), shadow = makeShadow();
  liquid.set(recipe.level, recipe.top, recipe.bottom, recipe.split);
  const toppings = new Toppings(rand, phone, studio.texture), froth = new Froth(rand), decal = shell.getObjectByName("decal") ?? null;
  const { film, press } = makeLid(phone, decal as Mesh | null, tracked);
  root.add(shell, film, press, liquid.mesh, ...pearls.meshes, ...ice.map((i) => i.mesh), toppings.group, froth.group);
  scene.add(root, shadow);
  return { renderer, scene, camera, env, studio, root, shell, shadow, liquid, pearls, ice, droplets, tops: toppings, froth, brew: new Brew({ liquid, toppings, froth, pearls, decal }), decal, film, press, recipe, phone, texture, pose: CALM, frames: [], last: 0, slow: false };
}

function fit(w: World, host: HTMLElement): void {
  const width = host.clientWidth, height = host.clientHeight;
  const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  let ratio = Math.min(window.devicePixelRatio || 1, fine ? 2 : 1.6);
  if (w.slow) ratio = Math.min(ratio, 1.2);
  ratio = Math.min(ratio, Math.sqrt(2_200_000 / Math.max(1, width * height)));
  w.renderer.setPixelRatio(ratio); w.renderer.setSize(width, height, false);
  w.camera.aspect = width / Math.max(1, height);
  // In the section, the action row covers the bottom 112 px of the stage: the model is centred above it, and the canvas still reaches the bottom edge.
  w.camera.setViewOffset(width, height, 0, current?.o.builder === true ? 0 : 56, width, height);
  w.camera.updateProjectionMatrix();
}

/** `top`: in the builder the ice floats with the drink, which may be low; in the section it stays where the drawing puts it. */
function apply(w: World, p: Pose, top: number | null = null, squash = 0): void {
  w.pose = p;
  w.root.rotation.y = p.yaw * DEG;
  w.root.scale.y = 1 - squash;
  w.pearls.update(p.pearls, p.squash);
  w.ice.forEach((c, i) => {
    const u = p.ice, y0 = top === null ? c.home.y : Math.max(1.4, c.home.y + Math.min(0, top - 12.8)), k = top === null ? 1 : innerR(y0) / innerR(c.home.y);
    c.mesh.position.set(c.home.x * k * (1 + 0.55 * u), y0 + (15.2 + (i / (w.ice.length - 1)) * 1.6 - y0) * u, c.home.z * k * (1 + 0.55 * u));
    c.mesh.rotation.y = c.turn + 40 * DEG * u * c.dir;
  });
  w.liquid.mesh.position.y = 1.5 * p.milk;
  w.shell.position.y = -4.5 * p.shell;
  w.shadow.position.y = -4.5 * p.shell - 0.02;
  // The film appears while the press is down (seal 1) and hides it; the press is drawn only while it moves.
  const up = Math.max(0, Math.abs(p.seal - 1) - 0.1) / 0.9;
  w.film.visible = p.seal >= 1; w.press.visible = p.seal > 0 && p.seal < 2;
  w.press.position.y = RIM_Y + 5.17 + 14 * up;
  const aspect = w.camera.aspect, dist = distance(p, aspect, w.phone);
  w.camera.position.set(0, p.cy + dist * Math.sin(p.pitch * DEG), dist * Math.cos(p.pitch * DEG));
  w.camera.lookAt(0, p.cy, 0);
  w.camera.rotateZ(p.roll * DEG);
}

const BUILDER_POSE: Pose = { frame: 17.5, cy: 7.2, pitch: 9, yaw: 0, roll: 0, pearls: 0, ice: 0, milk: 0, shell: 0, squash: 0, seal: 0 };
function show(w: World, builder: boolean): void {
  if (!builder) { apply(w, w.pose); return; }
  const l = w.brew.look();
  apply(w, { ...BUILDER_POSE, yaw: l.yaw }, l.top, l.squash);
}

/** The section's own drink: Assam as drawn, nothing from the builder left on the table. */
function showSection(w: World, r: Recipe): void {
  w.tops.clear(); w.froth.group.visible = false;
  w.pearls.heap = true; w.pearls.base = r.basePearls;
  w.liquid.streak.value = r.streaks ? 1 : 0;
  w.liquid.set(r.level, r.top, r.bottom, r.split); w.liquid.look(1, r.top);
  if (w.decal) ((w.decal as Mesh).material as MeshBasicMaterial).color.set(r.decal === "pink" ? "#e6127d" : "#ffffff");
}

function draw(w: World, o: Options): void {
  const now = performance.now();
  // The mean of 30 frames that follow each other closely is the real frame time; pauses between scrolls are left out.
  if (now - w.last < 400) w.frames.push(now - w.last);
  w.last = now;
  if (w.frames.length >= 30) {
    const mean = w.frames.reduce((a, b) => a + b, 0) / w.frames.length;
    w.frames = [];
    if (mean > 28 && !w.slow) { w.slow = true; w.droplets.visible = false; if (current) fit(w, current.host); }
    else if (mean > 70 && !force()) { o.onLost(); return; }
  }
  w.renderer.render(w.scene, w.camera);
  if (__BUILD__ !== "final") {
    const d = w.renderer.domElement.dataset, i = w.renderer.info.render;
    d["frames"] = String(Number(d["frames"] ?? 0) + 1); d["calls"] = String(i.calls); d["tris"] = String(i.triangles);
  }
  o.onFrame?.();
}

function dispose(w: World): void {
  w.scene.traverse((n: Object3D) => {
    const m = n as Mesh;
    m.geometry?.dispose();
    for (const mat of [m.material].flat()) mat?.dispose();
  });
  w.texture?.dispose(); w.env.dispose(); w.studio.dispose(); w.renderer.dispose(); w.renderer.forceContextLoss();
}

/** One WebGL context, moved from host to host. Null: no place to draw (the page keeps its still picture); "busy": the builder has it. */
export async function acquire(host: HTMLElement, recipe: Recipe, o: Options): Promise<Stage | "busy" | null> {
  // The builder has the canvas while it is open; the section behind it waits.
  if (o.builder !== true && current?.o.builder === true) return "busy";
  const old = current;
  old?.drop(); old?.o.onRevoke?.();
  const mine = { host, o, drop: (): void => undefined };
  current = mine;
  window.clearTimeout(idle);
  try {
    world ??= await build(recipe, host.clientWidth < 768);
  } catch {
    current = null;
    return null;
  }
  // Released while the model was being built.
  if (current !== mine) return null;
  const w = world, builder = o.builder === true;
  w.liquid.streak.value = recipe.streaks ? 1 : 0;
  if (builder) { w.pearls.heap = false; w.brew.begin(recipe); } else showSection(w, recipe);
  w.renderer.domElement.setAttribute("aria-hidden", "true");
  Object.assign(w.renderer.domElement.style, { display: "block", width: "100%", height: "100%", pointerEvents: "none" });
  host.prepend(w.renderer.domElement);
  fit(w, host);
  const lose = (e: Event): void => { e.preventDefault(); o.onLost(); };
  w.renderer.domElement.addEventListener("webglcontextlost", lose);
  let frame = 0, last = 0;
  const tick = (t: number): void => {
    frame = 0;
    const dt = last === 0 ? 1 / 60 : Math.min(0.05, (t - last) / 1000);
    last = t;
    const moving = w.brew.step(dt);
    show(w, true); draw(w, o);
    if (moving && current === mine && !document.hidden) frame = requestAnimationFrame(tick); else last = 0;
  };
  // One frame is asked for whenever something changes; frames go on only while something moves.
  const pump = (): void => { if (builder && frame === 0 && current === mine) frame = requestAnimationFrame(tick); };
  const resize = new ResizeObserver(() => { fit(w, host); show(w, builder); draw(w, o); });
  resize.observe(host);
  show(w, builder); draw(w, o); pump();
  const v = new Vector3();
  mine.drop = () => {
    if (current === mine) current = null;
    cancelAnimationFrame(frame);
    resize.disconnect(); w.renderer.domElement.removeEventListener("webglcontextlost", lose); w.renderer.domElement.remove();
    idle = window.setTimeout(() => { if (world === w && current === null) { dispose(w); world = null; } }, IDLE_MS);
  };
  return {
    setPose(p) { if (!builder) { apply(w, p); draw(w, o); } },
    setRecipe(r, animate) { if (builder) { w.brew.set(r, animate); pump(); } },
    turn(deg) { if (builder) { w.brew.grab(deg); pump(); } },
    nudge() { if (builder) { w.brew.nudge(); pump(); } },
    project(anchor) {
      const p = w.pose, e = (x: number): number => x * x * (3 - 2 * x);
      const at = {
        pearls: [4.6 + 0.5 * e(p.pearls), 14.6 + 7.6 * e(p.pearls)], ice: [-3.5 * (1 + 0.25 * p.ice), 11 + 5 * e(p.ice)],
        milk: [3.6, 6.6 + 1.5 * e(p.milk)], cup: [-3.6, 6.1 - 4.5 * e(p.shell)],
      } as const;
      const [x = 0, y = 0] = at[anchor];
      v.set(x, y, 0).project(w.camera);
      return { x: (v.x * 0.5 + 0.5) * host.clientWidth, y: (-v.y * 0.5 + 0.5) * host.clientHeight };
    },
    release() { if (current === mine) { mine.drop(); for (const f of freed.splice(0)) f(); } },
  };
}
