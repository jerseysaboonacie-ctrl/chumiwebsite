// Builds variants of the site in temporary copies and serves them on their own ports. The unchanged e2e build is the config's web server.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { Copy, emptyShop, ROOT, sourceFiles } from "../../support/copy.ts";

export type Patch = Record<string, unknown>; // "delivery.fee": value
export interface SiteSpec {
  /** e2e: fixture content. final, preview: the real scripts and the real menu, with every shop fact unknown unless patched. map: the map harness page. */
  kind: "e2e" | "final" | "preview" | "map";
  shop?: Patch; menu?: Patch;
  /** Replaces whole source files of the copy. */
  files?: Record<string, string>;
}
export const DEFAULT_ORIGIN = "http://127.0.0.1:4317";
export const OUT = { e2e: "dist-e2e", final: "dist", preview: "dist-preview", map: "dist-map" } as const;
const isPlain = (s: SiteSpec) => s.kind === "e2e" && !s.shop && !s.menu && !s.files;

function patched(doc: object, patch: Patch = {}): object {
  const c = structuredClone(doc) as Record<string, unknown>;
  for (const [path, v] of Object.entries(patch)) {
    const keys = path.split(".");
    let n = c;
    for (const k of keys.slice(0, -1)) { if (n[k] === null || typeof n[k] !== "object") n[k] = {}; n = n[k] as Record<string, unknown>; }
    n[keys.at(-1)!] = v;
  }
  return c;
}
// One folder per Playwright run (the parent process); folders of runs that are over are removed.
const BASE = realpathSync(tmpdir()), RUN = join(BASE, `chumi-e2e-${process.ppid}`);
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };
for (const d of readdirSync(BASE)) { const m = /^chumi-e2e-(\d+)$/.exec(d); if (m && !alive(Number(m[1]))) rmSync(join(BASE, d), { recursive: true, force: true }); }
let sources: string | null = null;
const sourceHash = () => (sources ??= sourceFiles().reduce((h, f) => h.update(f).update(readFileSync(join(ROOT, f))), createHash("sha256")).digest("hex"));

function build(spec: SiteSpec, c: Copy): void {
  const dir = spec.kind === "e2e" ? "tests/fixtures/content" : "src/content";
  if (spec.kind === "e2e") { if (spec.shop) c.writeJson(`${dir}/shop.json`, patched(c.json(`${dir}/shop.json`), spec.shop)); }
  else c.writeJson(`${dir}/shop.json`, patched(emptyShop(), spec.shop));
  if (spec.kind !== "map") {
    const menu = { ...(spec.kind === "e2e" ? {} : { ownerApprovedOn: null }), ...spec.menu };
    if (Object.keys(menu).length) c.writeJson(`${dir}/menu.json`, patched(c.json(`${dir}/menu.json`), menu));
  }
  for (const [f, text] of Object.entries(spec.files ?? {})) c.write(f, text);
  const r = spec.kind === "e2e" ? c.run("npx", ["vite", "build", "--mode", "e2e", "--outDir", OUT.e2e])
    : spec.kind === "map" ? c.run("npx", ["vite", "build", "--config", "tests/harness/vite.config.ts"])
    : c.run("npm", ["run", spec.kind === "final" ? "build" : "build:preview"]);
  const stub = /NotImplementedError: \S+/.exec(r.out);
  if (r.code !== 0) throw new Error(stub ? stub[0] : `the ${spec.kind} build failed (exit ${r.code}):\n${r.out.slice(-2000)}`);
}
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** The folder of the copy. Built once per run and spec, whichever worker comes first. */
async function copyOf(spec: SiteSpec): Promise<string> {
  const id = createHash("sha256").update(sourceHash()).update(JSON.stringify(spec)).digest("hex").slice(0, 16);
  const dir = join(RUN, id), done = join(RUN, `${id}.done`), failed = join(RUN, `${id}.failed`);
  mkdirSync(RUN, { recursive: true });
  let mine = true;
  try { mkdirSync(join(RUN, `${id}.lock`)); } catch { mine = false; }
  if (mine) {
    try { build(spec, new Copy(join(dir, "site"))); writeFileSync(done, ""); } catch (e) { writeFileSync(failed, (e as Error).message); }
  }
  for (let i = 0; !existsSync(done) && !existsSync(failed); i++) { if (i > 1100) throw new Error("the variant build did not finish"); await pause(100); }
  if (existsSync(failed)) throw new Error(readFileSync(failed, "utf8"));
  return join(dir, "site");
}
const MIME: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".woff2": "font/woff2", ".webp": "image/webp" };
/** Like Cloudflare Pages without a 404.html: unknown paths get index.html with 200 (research-summary section 6). */
function serve(folder: string): Promise<Server> {
  const s = createServer((req, res) => {
    const p = normalize(decodeURIComponent(new URL(req.url!, "http://x").pathname));
    const f = join(folder, p), real = !p.endsWith("/") && !p.includes("..") && extname(p) !== "" && existsSync(f);
    const file = real ? f : join(folder, "index.html");
    res.writeHead(200, { "content-type": MIME[extname(file)] ?? "application/octet-stream", "referrer-policy": "strict-origin-when-cross-origin" });
    res.end(readFileSync(file));
  });
  return new Promise((r) => s.listen(0, "127.0.0.1", () => r(s)));
}
const servers = new Map<string, Promise<Server>>();
export interface Site { origin: string; /** the built files; null for the config's own server */ folder: string | null; revision: string }
const revisionOf = (root: string, kind: SiteSpec["kind"]) => {
  const d = kind === "e2e" ? "tests/fixtures/content" : "src/content";
  return createHash("sha256").update(readFileSync(join(root, d, "menu.json"))).update("\n").update(readFileSync(join(root, d, "shop.json"))).digest("hex").slice(0, 12);
};
export async function siteFor(spec: SiteSpec): Promise<Site> {
  if (isPlain(spec)) return { origin: DEFAULT_ORIGIN, folder: null, revision: revisionOf(ROOT, "e2e") };
  const copy = await copyOf(spec), folder = join(copy, OUT[spec.kind]);
  if (!servers.has(folder)) servers.set(folder, serve(folder));
  const s = await servers.get(folder)!;
  return { origin: `http://127.0.0.1:${(s.address() as AddressInfo).port}`, folder, revision: revisionOf(copy, spec.kind) };
}
export async function closeSites(): Promise<void> { for (const s of servers.values()) { const x = await s; x.closeAllConnections(); x.close(); } servers.clear(); }
