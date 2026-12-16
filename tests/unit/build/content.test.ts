import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { type Copy, emptyShop, ROOT } from "../../support/copy.ts";
import { accepted, build, buildPreview, fresh, OWN, pay, PAYEE, refused, said, SAY, setMenu, setShop, TIME, type Shop } from "./build.ts";
import { tileAddresses } from "./tileScan.ts";

describe("B-06 what stops a build and what is only listed", TIME, () => {
  const FULL: Partial<Shop> = { promptPay: pay() };
  test("[B-06] a verified PromptPay ID passes", () => { accepted(build(fresh(FULL))); });
  const BAD: [string, ReturnType<typeof pay>][] = [
    ["verified is null", pay(OWN, PAYEE, null)], ["the target changed after the scan", pay(OWN, PAYEE, { on: "2026-01-02", target: "000000000000001", accountName: PAYEE })],
    ["the payee name changed after the scan", pay(OWN, PAYEE, { on: "2026-01-02", target: OWN, accountName: "Sample Other" })], ["there is no payee name to compare", pay(OWN, null, { on: "2026-01-02", target: OWN, accountName: PAYEE })],
  ];
  for (const [name, promptPay] of BAD) {
    test(`[B-06] final stops: ${name}`, () => { refused(build(fresh({ promptPay })), SAY.unverified); });
    test(`[B-06] preview accepts: ${name}`, () => { accepted(buildPreview(fresh({ promptPay }))); });
  }
  const INVALID: [string, (c: Copy) => void, string][] = [
    ["an unknown key in menu.json", (c) => setMenu(c, { image: "x" }), "menu"],
    ["an unknown key in shop.json", (c) => c.writeJson("src/content/shop.json", { ...emptyShop(), rating: 5 }), "shop"],
    ["a location at 0,0", (c) => setShop(c, { location: { lat: 0, lng: 0 } }), "shop"],
    ["a test- id in menu.json", (c) => c.write("src/content/menu.json", readFileSync(join(ROOT, "tests/fixtures/content/menu.json"))), "menu"],
    ["an extra key in one strings file", (c) => c.writeJson("src/content/strings.en.json", { ...c.json("src/content/strings.en.json"), "only.here": "x" }), "strings"],
    ["menu.json that is not JSON", (c) => c.write("src/content/menu.json", "{"), "menu"],
  ];
  for (const [name, spoil, file] of INVALID) test(`[B-06] final stops: ${name}`, () => { const c = fresh(); spoil(c); refused(build(c), SAY.invalidContent, file); });
  test("[B-06] every other gap is listed and the final build still works", () => {
    const r = build(fresh({ name: null }));
    accepted(r);
    for (const field of ["name", "address", "location", "phone", "hours", "lineAccountId", "promptPay", "pickupEnabled", "delivery", "loyalty", "map", "privacy", "ownerApprovedOn"]) expect(said(r, SAY.gap).join("\n")).toContain(field);
  });
  for (const v of ["1", "true"]) test(`[B-06] build:preview refuses when CF_PAGES is ${v}, and builds nothing`, () => { const c = fresh(); refused(buildPreview(c, { CF_PAGES: v }), SAY.onPages); expect(c.has("dist-preview")).toBe(false); });
  test("[B-06] the final build runs when CF_PAGES is set", () => { accepted(build(fresh(), { CF_PAGES: "1" })); });
});

describe("B-07 tile addresses and headers", () => {
  const sources = () => readdirSync(join(ROOT, "src"), { recursive: true }).map(String).filter((f) => /\.(tsx?|jsx?|css|html|json)$/.test(f) && f !== join("core", "notImplemented.ts"));
  const text = (f: string) => readFileSync(join(ROOT, "src", f), "utf8").replace(/^export \{ NotImplementedError \} from .*$/m, "");
  const unbuilt = () => sources().filter((f) => text(f).includes("NotImplementedError"));
  test("[B-07] no tile URL in src/ outside shop.json", () => {
    expect(unbuilt(), "src still contains NotImplementedError").toEqual([]);
    const scan = (f: string) => tileAddresses(text(f), f.replaceAll("\\", "/"));
    expect(tileAddresses('const a = "https://tile.openstreetmap.org/{z}/1.png";', "a.ts")).not.toEqual([]);
    expect(sources().filter((f) => f !== join("content", "shop.json")).flatMap(scan)).toEqual([]);
    expect(tileAddresses(readFileSync(join(ROOT, "index.html"), "utf8"), "index.html")).toEqual([]);
  });
  // Each line must be caught in a file of its own and at the end of validateShop.ts, the one file that names the placeholders.
  const CAUGHT: [string, string][] = [
    ["a full URL", 'const a = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";'], ["a URL on another host", "const a = 'https://maps.example.invalid/{z}/{x}/{y}.png';"],
    ["a template in backticks", "const a = `https://maps.example.invalid/{z}/{x}/{y}.png`;"], ["backticks with a base", "const a = (b: string) => `${b}/{z}/{x}/{y}.png`;"], ["backticks with numbers", "const a = (b: string, z: number, q: number, r: number) => `${b}/${z}/${q}/${r}.png`;"],
    ["backticks with any names", "const a = (b: string, p: number, q: number, r: number) => `${b}/${p}/${q}/${r}.png`;"], ["a path alone", 'const a = "/{z}/{x}/{y}.png";'], ["a query", "const a = '?z={z}&x={x}&y={y}';"], ["a comment", "// https://maps.example.invalid/{z}/{x}/{y}.png"], ["one placeholder in a longer string", "const a = '{z}/';"],
    ["bare tokens added up", "const a = 'https://maps.example.invalid/' + '{z}' + '/' + \"{x}\" + '/' + `{y}` + '.png';"], ["a bare token added to a value", "const a = (b: string) => b + '{z}';"],
    ["bare tokens joined", 'const a = ["https://maps.example.invalid", "{z}", "{x}", "{y}"].join("/");'], ["named tokens joined", 'const parts = ["{z}", "{x}", "{y}"] as const; const a = parts.join("/");'],
    ["named tokens in backticks", 'const zed = "{z}"; const a = `/${zed}/`;'], ["concat", 'const a = "/".concat("{z}", "/");'], ["replace", 'const a = "https://maps.example.invalid/Z".replace("Z", "{z}");'],
    ["escapes", 'const a = "/\\u007bz\\u007d/";'], ["escaped slashes", "const a = 'https:\\/\\/maps.example.invalid\\/{z}\\/{x}';"], ["a piecewise placeholder", "const a = '/' + '{' + 'z' + '}';"],
    ["a host in two pieces", 'const a = "tile." + "openstreetmap.org";'],
    ...["tile.openstreetmap.org", "tiles.example.com", "tile.example.org", "tiles.example.net", "tile.example.io", "basemaps.cartocdn.com", "api.mapbox.com", "api.maptiler.com", "stadiamaps.com", "thunderforest.com", "services.arcgisonline.com"].map((h): [string, string] => [`the host ${h} alone`, `const a = "${h}";`]),
  ];
  const SHOP = join("core", "validateShop.ts");
  test.each(CAUGHT)("[B-07] the scan catches %s, also inside validateShop.ts", (_n, code) => {
    expect(unbuilt(), "src still contains NotImplementedError").toEqual([]);
    expect(tileAddresses(code, "a.ts"), "in a .ts file").not.toEqual([]);
    expect(tileAddresses(code, "a.tsx"), "in a .tsx file").not.toEqual([]);
    expect(tileAddresses(text(SHOP), "validateShop.ts"), "validateShop.ts as it is").toEqual([]);
    expect(tileAddresses(`${text(SHOP)}\n${code}\n`, "validateShop.ts"), "at the end of validateShop.ts").not.toEqual([]);
  });
  test("[B-07] the scan catches an address put into the validator's own list of tokens", () => {
    const own = '["{z}", "{x}", "{y}"]', src = text(SHOP);
    expect(src).toContain(own);
    for (const [to, what] of [['["https://maps.example.invalid/{z}", "{x}", "{y}"]', "a URL as one token"], ['["{z}/", "{x}", "{y}"]', "a path piece"]] as const) expect(tileAddresses(src.replace(own, to), "validateShop.ts"), what).not.toEqual([]);
  });
  test.each([["css", "a { background: url(https://maps.example.invalid/{z}/{x}/{y}.png) }", "a.css"], ["json", '{"a":"https://maps.example.invalid/\\u007bz}/"}', "a.json"], ["html", '<img src="https://tile.openstreetmap.org/1/1/1.png">', "a.html"]])("[B-07] the scan catches an address in %s", (_n, code, name) => { expect(tileAddresses(code, name)).not.toEqual([]); });
  test.each([['const ok = (s: string) => ["{z}", "{x}", "{y}"].every((p) => s.includes(p));'], ["const ok = (s: string) => s.includes('{z}') && s.includes(`{x}`);"], ['const a = "https://www.google.com/maps/search/?api=1";'], ["const a = (b: string, c: string) => `https://line.me/R/oaMessage/${b}/?${c}`;"]])("[B-07] (control) bare tokens and other addresses are no tile address: %s", (code) => {
    expect(tileAddresses(code, "a.ts")).toEqual([]);
  });
  test("[B-07] public/_headers sends strict-origin-when-cross-origin on every page", () => {
    expect(unbuilt(), "src still contains NotImplementedError").toEqual([]);
    const rows = readFileSync(join(ROOT, "public/_headers"), "utf8").split("\n").map((l) => l.trim().toLowerCase());
    expect(rows.indexOf("/*")).toBeGreaterThanOrEqual(0);
    expect(rows.filter((l) => l.startsWith("referrer-policy:"))).toEqual(["referrer-policy: strict-origin-when-cross-origin"]);
  });
});
