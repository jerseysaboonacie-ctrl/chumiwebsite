import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import type { Content, Result, ValidationIssue } from "../../../src/contracts/index.ts";
import { validateMenu, validateShop, validateStrings } from "../../../src/core/index.ts";
import shopJson from "../../../src/content/shop.json";
import menuFx from "../../fixtures/content/menu.json";
import shopFx from "../../fixtures/content/shop.json";
import { menu, strings } from "./real.ts";

const ROOT = resolve(import.meta.dirname, "../../..");
const read = (f: string) => readFileSync(resolve(ROOT, f));
// Vitest aliases @content-data to the fixtures and defines __BUILD__ as "test", as the e2e build does.
async function fresh(mocks: Record<string, unknown> = {}): Promise<{ first: Result<Content, ValidationIssue[]>; again: Result<Content, ValidationIssue[]> }> {
  vi.resetModules();
  if ("menu" in mocks) vi.doMock("@content-data/menu.json", () => ({ default: mocks.menu }));
  if ("shop" in mocks) vi.doMock("@content-data/shop.json", () => ({ default: mocks.shop }));
  if ("th" in mocks) vi.doMock("../../../src/content/strings.th.json", () => ({ default: mocks.th }));
  if ("en" in mocks) vi.doMock("../../../src/content/strings.en.json", () => ({ default: mocks.en }));
  const { loadContent } = await import("../../../src/content/index.ts");
  return { first: loadContent(), again: loadContent() };
}
afterEach(() => { for (const p of ["@content-data/menu.json", "@content-data/shop.json", "../../../src/content/strings.th.json", "../../../src/content/strings.en.json"]) vi.doUnmock(p); vi.resetModules(); });
const issues = (r: Result<Content, ValidationIssue[]>) => (r.ok ? [] : r.error);

describe("C-01 loadContent", () => {
  test("[C-01] the bundled content, kind test, the same object every time", async () => {
    const { first, again } = await fresh();
    expect(first).toEqual({ ok: true, value: { menu: menuFx, shop: shopFx, revision: expect.any(String), build: "test" } });
    expect(again).toBe(first);
  });
  test("[C-01] the revision is the first 12 hex digits of SHA-256(menu bytes, newline, shop bytes)", async () => {
    const h = createHash("sha256").update(read("tests/fixtures/content/menu.json")).update("\n").update(read("tests/fixtures/content/shop.json")).digest("hex").slice(0, 12);
    const { first } = await fresh();
    expect(first.ok && first.value.revision).toBe(h);
    expect(h).toMatch(/^[0-9a-f]{12}$/);
  });
  const good = strings;
  const BROKEN: [string, Record<string, unknown>, ValidationIssue["file"]][] = [
    ["menu without items key", { menu: { ...menuFx, items: undefined } }, "menu"],
    ["menu with an unknown key", { menu: { ...menuFx, image: "x" } }, "menu"],
    ["menu with a fractional price", { menu: { ...menuFx, items: [{ ...menuFx.items[0]!, variants: [{ ...menuFx.items[0]!.variants[0]!, priceSatang: 1.5 }] }] } }, "menu"],
    ["menu that is null", { menu: null }, "menu"],
    ["shop without phone key", { shop: Object.fromEntries(Object.entries(shopFx).filter(([k]) => k !== "phone")) }, "shop"],
    ["shop at 0,0", { shop: { ...shopFx, location: { lat: 0, lng: 0 } } }, "shop"],
    ["shop with a personal LINE ID", { shop: { ...shopFx, lineAccountId: "zzfix" } }, "shop"],
    ["Thai strings with a missing key", { th: Object.fromEntries(Object.entries(good.th).slice(1)), en: { ...good.en, "test.extra": "ZZFIX" } }, "strings"],
    ["English strings with an empty value", { th: { ...good.th, "test.extra": "ZZFIX ก" }, en: { ...good.en, "test.extra": " " } }, "strings"],
    ["strings with different placeholders", { th: { ...good.th, "test.extra": "ก {a}" }, en: { ...good.en, "test.extra": "x {b}" } }, "strings"],
  ];
  for (const [name, mocks, file] of BROKEN) test(`[C-01] ${name}: an issue for ${file}, no content`, async () => {
    const { first } = await fresh(mocks);
    expect(first.ok).toBe(false);
    expect(new Set(issues(first).map((i) => i.file))).toEqual(new Set([file]));
    for (const i of issues(first)) expect(i.code).not.toBe("");
  });
  test("[C-01] a production menu in the test build is refused (test ids are required there)", async () => {
    const { first } = await fresh({ menu: JSON.parse(JSON.stringify(menuFx).replaceAll('"test-', '"prod-')) as unknown });
    expect(issues(first).map((i) => i.code)).toContain("test_data");
  });
});

describe("C-01 the profile follows the build", () => {
  const prodMenu = () => JSON.parse(JSON.stringify(menuFx).replaceAll('"test-', '"prod-')) as typeof menuFx;
  /** loadContent as this build would run it, and the profile each validator was given. */
  async function as(build: "test" | "preview" | "final", mocks: Record<string, unknown>): Promise<{ r: Result<Content, ValidationIssue[]>; profiles: Record<string, unknown[]> }> {
    const profiles: Record<string, unknown[]> = { menu: [], shop: [] };
    vi.stubGlobal("__BUILD__", build);
    vi.doMock("../../../src/core/index.ts", async (original) => {
      const core = await original<{ validateMenu: (...a: unknown[]) => unknown; validateShop: (...a: unknown[]) => unknown }>();
      return { ...core, validateMenu: (...a: unknown[]) => { profiles.menu!.push(a[1]); return core.validateMenu(...a); }, validateShop: (...a: unknown[]) => { profiles.shop!.push(a[1]); return core.validateShop(...a); } };
    });
    try { return { r: (await fresh(mocks)).first, profiles }; } finally { vi.doUnmock("../../../src/core/index.ts"); vi.unstubAllGlobals(); }
  }
  for (const build of ["preview", "final"] as const) {
    test(`[C-01] ${build}: production content is validated with the production profile`, async () => {
      const { r, profiles } = await as(build, { menu: prodMenu() });
      expect(r).toEqual({ ok: true, value: { menu: prodMenu(), shop: shopFx, revision: expect.any(String), build } });
      expect(profiles).toEqual({ menu: ["production"], shop: ["production"] });
    });
    test(`[C-01] ${build}: test ids are refused, and no content comes back`, async () => {
      const { r } = await as(build, {});
      expect(r.ok).toBe(false);
      expect(new Set(issues(r).map((i) => `${i.file} ${i.code}`))).toEqual(new Set(["menu test_data"]));
    });
    test(`[C-01] ${build}: the real menu is accepted`, async () => { expect((await as(build, { menu, shop: shopJson })).r).toMatchObject({ ok: true, value: { build } }); });
  }
  test("[C-01] test: the test profile", async () => {
    const { r, profiles } = await as("test", {});
    expect(r).toMatchObject({ ok: true, value: { build: "test" } });
    expect(profiles).toEqual({ menu: ["test"], shop: ["test"] });
  });
});

// A non-null fact needs a row in DECISIONS.md with status Owner. D-6 already covers what is listed here, with its value.
const D6 = { name: { th: "Chumi", en: "Chumi" }, orderingWhenClosed: "block" } as const;
type Row = { id: string; status: string; text: string };
const rows = (): Row[] => read("DECISIONS.md").toString("utf8").split("\n").map((l) => l.split("|").map((c) => c.trim())).filter((c) => /^D-\d+$/.test(c[1] ?? "")).map((c) => ({ id: c[1]!, status: c[3]!, text: c.slice(4).join("|") }));
const owned = (needle: string) => rows().some((r) => r.status === "Owner" && r.text.includes(needle));

describe("C-03 production content", () => {
  test("[C-03] menu.json validates and is not empty", () => { const r = validateMenu(menu, "production"); expect(r.ok ? [] : r.error).toEqual([]); expect(menu.items.length).toBeGreaterThan(0); });
  test("[C-03] shop.json validates", () => { const r = validateShop(shopJson, "production"); expect(r.ok ? [] : r.error).toEqual([]); });
  test("[C-03] strings validate", () => { const r = validateStrings(strings.th, strings.en); expect(r.ok ? [] : r.error).toEqual([]); });
  test("[C-03] the shop name is the printed one (D-6)", () => { expect(shopJson.name, "content mismatch: the shop name is not set").toEqual(D6.name); });
  test("[C-03] every other non-null shop fact is named in a DECISIONS.md row with status Owner", () => {
    expect(shopJson.name, "content mismatch: the shop name is not set").not.toBeNull();
    const leaves = (o: unknown, at: string): string[] => (o === null ? [] : typeof o === "object" && !Array.isArray(o) ? Object.entries(o).flatMap(([k, v]) => leaves(v, at ? `${at}.${k}` : k)) : [at]);
    // `map` may hold the OpenStreetMap tiles (D-6): nothing else without a row.
    const osm = (shopJson as { map: { urlTemplate: string; attribution: { url: string }[] } | null }).map;
    const mapIsOsm = osm === null || (osm.urlTemplate === "https://tile.openstreetmap.org/{z}/{x}/{y}.png" && osm.attribution.some((a) => a.url.startsWith("https://www.openstreetmap.org/copyright")));
    expect(mapIsOsm || owned("shop.json map"), "map is not OpenStreetMap and has no row").toBe(true);
    const closed = (shopJson as { orderingWhenClosed: string | null }).orderingWhenClosed;
    const unowned = leaves(shopJson, "").filter((p) => p !== "schemaVersion" && !p.startsWith("map.") && !p.startsWith("name."))
      .filter((p) => !(p === "orderingWhenClosed" && closed === D6.orderingWhenClosed)).filter((p) => !owned(`shop.json ${p.split(".")[0]}`));
    expect(unowned).toEqual([]);
  });
  test("[C-03] ownerApprovedOn is null unless a row says so", () => {
    expect(menu.items.length, "golden mismatch: the menu is empty").toBeGreaterThan(0);
    if (menu.ownerApprovedOn !== null) expect(owned(`ownerApprovedOn ${menu.ownerApprovedOn}`)).toBe(true);
  });
});
