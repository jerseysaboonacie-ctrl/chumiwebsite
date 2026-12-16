// Temporary copies of the project. Nothing in the project folder is built or changed by the tests that use this.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

export const ROOT = resolve(import.meta.dirname, "../..");
const PARTS = ["src", "scripts", "public", "tests/fixtures", "tests/harness"];
/** Top-level files the build reads: package.json, config, index.html. Owner papers and locks are not needed. */
const topFiles = () => readdirSync(ROOT, { withFileTypes: true }).filter((e) => e.isFile() && (/\.(json|ts|js|mjs|html)$/.test(e.name) || e.name === ".nvmrc") && e.name !== "package-lock.json").map((e) => e.name);
/** Every file a copy is made of, for a hash of the sources. */
export const sourceFiles = (): string[] => [...topFiles(), ...PARTS.filter((p) => existsSync(join(ROOT, p))).flatMap((p) => readdirSync(join(ROOT, p), { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name).slice(ROOT.length + 1)))].sort();

export class Copy {
  constructor(readonly dir: string) {
    mkdirSync(dir, { recursive: true });
    for (const f of sourceFiles()) { mkdirSync(dirname(join(dir, f)), { recursive: true }); cpSync(join(ROOT, f), join(dir, f)); }
    symlinkSync(join(ROOT, "node_modules"), join(dir, "node_modules"));
  }
  path(f: string): string { return join(this.dir, f); }
  has(f: string): boolean { return existsSync(this.path(f)); }
  read(f: string): string { return readFileSync(this.path(f), "utf8"); }
  write(f: string, text: string | Uint8Array): void { mkdirSync(dirname(this.path(f)), { recursive: true }); writeFileSync(this.path(f), text); }
  remove(f: string): void { rmSync(this.path(f), { recursive: true, force: true }); }
  json<T extends object = Record<string, unknown>>(f: string): T { return JSON.parse(this.read(f)) as T; }
  writeJson(f: string, x: unknown): void { this.write(f, JSON.stringify(x, null, 2)); }
  append(f: string, text: string): void { this.write(f, `${this.read(f)}\n${text}\n`); }
  /** Runs a command in the copy. CF_PAGES is cleared unless given. */
  run(cmd: string, args: readonly string[], env: Record<string, string> = {}): { code: number; out: string } {
    const clean = { ...process.env };
    for (const k of Object.keys(clean)) if (k === "CF_PAGES" || k === "NODE_ENV" || k.startsWith("VITE") || k.startsWith("npm_")) delete clean[k];
    const r = spawnSync(cmd, [...args], { cwd: this.dir, env: { ...clean, FORCE_COLOR: "0", ...env }, encoding: "utf8", timeout: 100_000 });
    return { code: r.status ?? -1, out: `${r.stdout}${r.stderr}` };
  }
  files(d: string): string[] { return this.has(d) ? readdirSync(this.path(d), { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)) : []; }
  /** For copies from newCopy(): removes the temporary folder around it as well. */
  dispose(): void { rmSync(dirname(this.dir), { recursive: true, force: true }); }
}
export const newCopy = (): Copy => new Copy(join(mkdtempSync(join(realpathSync(tmpdir()), "chumi-copy-")), "site"));
/** All facts unknown, except the printed shop name (D-6). Never the real shop.json. */
export const emptyShop = () => ({
  schemaVersion: 1, name: { th: "Chumi", en: "Chumi" } as { th: string; en: string } | null, address: null as unknown, location: null as unknown, phone: null as unknown, hours: null as unknown,
  orderingWhenClosed: null as unknown, lineAccountId: null as unknown, promptPay: null as unknown, pickupEnabled: null as unknown,
  delivery: { radiusMeters: null as unknown, minimumSatang: null as unknown, fee: null as unknown, cashOnDelivery: null as unknown }, loyaltyEnabled: null as unknown,
  loyalty: { earnBasis: null, stampsPerUnit: null, minSubtotalSatang: null, stampsForReward: null, rewardSatang: null, expiry: null }, map: null as unknown,
  privacy: { contact: null as unknown, noticeApprovedOn: null as unknown },
});
