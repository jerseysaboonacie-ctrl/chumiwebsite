import { afterAll, expect } from "vitest";
import { type Copy, emptyShop, newCopy } from "../../support/copy.ts";

/** The first words of the line each refusal prints (PLAN 3.12: build tests assert the exact message, so exit 1 alone is not enough). */
export const SAY = {
  fixtureImport: "chumi-build: fixture-import", // followed by the file
  fixtureInOutput: "chumi-build: fixture-in-output", // followed by the file
  e2eFolder: "chumi-build: e2e-output-folder",
  testTarget: "chumi-build: test-promptpay-target",
  invalidContent: "chumi-build: invalid-content", // followed by file, path and code of each issue
  unverified: "chumi-build: promptpay-unverified",
  gap: "chumi-build: gap", // followed by the field; one line each; does not fail the build
  onPages: "chumi-build: preview-on-cloudflare",
} as const;
export type Ran = { code: number; out: string };
const lines = (out: string) => out.split("\n").map((l) => l.replace(/\u001b\[[0-9;]*m/g, "").trim());
export const said = (r: Ran, what: string): string[] => lines(r.out).filter((l) => l.includes(what)).map((l) => l.slice(l.indexOf(what)));
/** A stub that merely exits non-zero must not look like a refusal. */
export function built(r: Ran): Ran {
  const stub = /NotImplementedError: \S+/.exec(r.out);
  if (stub) throw new Error(`${stub[0]} (exit ${r.code})`);
  return r;
}
export function guardBuilt(c: Copy): void {
  if (/STUB for the red run/.test(c.read("scripts/fixture-guard.ts"))) throw new Error("NotImplementedError: scripts/fixture-guard.ts");
}
export function refused(r: Ran, what: string, detail = ""): void {
  built(r);
  expect(said(r, what).filter((l) => l.includes(detail)), `expected "${what} ${detail}" in:\n${r.out.slice(-1500)}`).not.toEqual([]);
  expect(r.code).not.toBe(0);
}
export function accepted(r: Ran): void {
  built(r);
  expect(r.code, r.out.slice(-1500)).toBe(0);
  for (const what of Object.values(SAY)) if (what !== SAY.gap) expect(said(r, what)).toEqual([]);
}
export const build = (c: Copy, env?: Record<string, string>): Ran => c.run("npm", ["run", "build"], env);
export const buildPreview = (c: Copy, env?: Record<string, string>): Ran => c.run("npm", ["run", "build:preview"], env);
export const vite = (c: Copy, ...args: string[]): Ran => c.run("npx", ["vite", "build", ...args]);
export const checkDist = (c: Copy, dir = "dist", kind = "final"): Ran => c.run("node", ["scripts/check-dist.mjs", dir, kind]);

// Real scripts, run in temporary copies. The real menu is used (always as a draft), never the real shop.json.
export const TIME = { timeout: 120_000 };
const copies: Copy[] = [];
export type Shop = ReturnType<typeof emptyShop>;
export const setShop = (c: Copy, patch: Partial<Shop> = {}) => c.writeJson("src/content/shop.json", { ...emptyShop(), ...patch });
export const setMenu = (c: Copy, patch: object) => c.writeJson("src/content/menu.json", { ...c.json("src/content/menu.json"), ...patch });
export function fresh(shop: Partial<Shop> = {}): Copy {
  const c = newCopy();
  copies.push(c);
  setShop(c, shop);
  setMenu(c, { ownerApprovedOn: null });
  return c;
}
/** One built copy for the tests that only run check-dist.mjs again on a changed file. */
const once = new Map<string, Copy>();
export function finished(kind: "final" | "preview"): Copy {
  const have = once.get(kind);
  if (have) return have;
  const c = fresh();
  accepted(kind === "final" ? build(c) : buildPreview(c));
  once.set(kind, c);
  return c;
}
afterAll(() => { for (const c of copies) c.dispose(); });
export const OUT = { final: "dist", preview: "dist-preview" } as const;
// A made-up e-wallet number: it is never scanned or shown, and is in no published list.
export const OWN = "000000000000000", PAYEE = "Sample Payee";
export const pay = (target = OWN, accountName: string | null = PAYEE, verified: unknown = { on: "2026-01-02", target, accountName }) => ({ target, accountName, verified });
