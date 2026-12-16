import type { BuildKind, Content, Menu, MenuItem, Result, Satang, Shop, ValidationIssue } from "../../../src/contracts/index.ts";
import { expect } from "vitest";
import menuJson from "../../fixtures/content/menu.json";
import shopJson from "../../fixtures/content/shop.json";

export type Path = readonly (string | number)[];
/** Brands a literal. It checks nothing. */
export const st = (n: number): Satang => n as Satang;
/** A fixed instant written with its Bangkok offset; independent of the machine time zone. */
export const bkk = (iso: string): number => {
  const t = Date.parse(`${iso}+07:00`);
  if (!Number.isFinite(t)) throw new Error(`bad test instant ${iso}`);
  return t;
};

type Node = Record<string | number, unknown>;
const parentOf = (root: unknown, path: Path): Node => {
  let n = root as Node;
  for (const k of path.slice(0, -1)) {
    if (n === null || typeof n !== "object" || !(k in n)) throw new Error(`test path ${path.join(".")} not found`);
    n = n[k] as Node;
  }
  return n;
};
const last = (path: Path): string | number => path[path.length - 1]!;
/** Copy of `doc` with `path` set (the parent must exist). */
export function put(doc: unknown, path: Path, value: unknown): unknown {
  const c: unknown = structuredClone(doc);
  parentOf(c, path)[last(path)] = value;
  return c;
}
export function drop(doc: unknown, path: Path): unknown {
  const c: unknown = structuredClone(doc);
  const p = parentOf(c, path);
  if (!(last(path) in p)) throw new Error(`test path ${path.join(".")} not found`);
  delete p[last(path)];
  return c;
}
export function at(doc: unknown, path: Path): unknown {
  return parentOf(doc, path)[last(path)];
}

export const rawMenu = (): unknown => structuredClone(menuJson);
export const rawShop = (): unknown => structuredClone(shopJson);
/** The fixture with every `test-` id renamed, so that only the production profile accepts it. */
export const rawProdMenu = (): unknown => JSON.parse(JSON.stringify(menuJson).replaceAll('"test-', '"prod-'));

export const menuFx = (): Menu => rawMenu() as Menu;
export const shopFx = (): Shop => rawShop() as Shop;
export const contentFx = (build: BuildKind = "test"): Content => ({ menu: menuFx(), shop: shopFx(), revision: "0123456789ab", build });
export const withShop = (c: Content, path: Path, value: unknown): Content => ({ ...c, shop: put(c.shop, path, value) as Shop });
export const withMenu = (c: Content, path: Path, value: unknown): Content => ({ ...c, menu: put(c.menu, path, value) as Menu });
export const itemOf = (m: Menu, id: string): MenuItem => {
  const i = m.items.find((x) => x.id === id);
  if (!i) throw new Error(`fixture has no ${id}`);
  return i;
};

/** The contract does not fix the notation of a path, so a.0.b, a[0].b, /a/0/b and $.a[0].b are read as the same path. */
export const normPath = (p: string): string =>
  p.replace(/^\$/, "").replace(/\[(?:"|')?([^\]"']+)(?:"|')?\]/g, ".$1").replaceAll("/", ".").replace(/\.+/g, ".").replace(/^\.|\.$/g, "");

export function issuesOf<T>(r: Result<T, ValidationIssue[]>): ValidationIssue[] {
  expect(r.ok, "must be rejected").toBe(false);
  const e = r.ok ? [] : r.error;
  expect(e.length).toBeGreaterThan(0);
  return e;
}
/** Some issue has one of the codes (any code when null), in `file`, at `path`, above it (not the root) or below it. */
export function expectIssue<T>(r: Result<T, ValidationIssue[]>, file: ValidationIssue["file"], path: Path, codes: readonly string[] | null): void {
  const want = path.join(".");
  const hits = issuesOf(r).filter((i) => {
    const p = normPath(i.path);
    const near = p === want || p.startsWith(`${want}.`) || (p !== "" && want.startsWith(`${p}.`));
    return i.file === file && near && (codes === null || codes.includes(i.code));
  });
  expect(hits, `expected ${codes?.join("|") ?? "an issue"} near ${file}:${want}, got ${JSON.stringify(r)}`).not.toEqual([]);
}
/** As expectIssue, but the path must be exactly that one. */
export function expectIssueExactly<T>(r: Result<T, ValidationIssue[]>, file: ValidationIssue["file"], path: Path, code: string): void {
  const got = issuesOf(r).map((i) => ({ file: i.file, path: normPath(i.path), code: i.code }));
  expect(got).toContainEqual({ file, path: path.join("."), code });
}
/** Every path in a JSON document that ends at an object key. */
export function keyPaths(doc: unknown, at_: Path = []): Path[] {
  if (Array.isArray(doc)) return doc.flatMap((v, i) => keyPaths(v, [...at_, i]));
  if (doc === null || typeof doc !== "object") return [];
  return Object.entries(doc).flatMap(([k, v]) => [[...at_, k], ...keyPaths(v, [...at_, k])]);
}
/** Freezes everything, so that a function that mutates its input throws. */
export function freeze<T>(x: T): T {
  if (x !== null && typeof x === "object" && !Object.isFrozen(x)) {
    Object.freeze(x);
    for (const v of Object.values(x)) freeze(v);
  }
  return x;
}
