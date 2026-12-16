// M-01 to M-07: the map components alone, on tests/harness. Part E. CONTRACTS 10.
import type { HarnessProps } from "../harness/map.tsx";
import { absent, id, open, see, tap } from "./support/app.ts";
import { boxOf, centreMap, container, drag, middle, PHONES, pinch, scrollY, touch, viewFromTiles } from "./support/map.ts";
import { expect, type Page, test, type World } from "./support/test.ts";

test.use({ site: { kind: "map" }, now: null, viewport: { width: 390, height: 844 } });

const TILES = { urlTemplate: "https://zzfix.invalid/ZZFIX/{z}/{x}/{y}.png", attribution: [{ label: "ZZFIX tiles", url: "https://zzfix.invalid/ZZFIX/copyright" }, { label: "ZZFIX more", url: "https://zzfix.invalid/ZZFIX/more" }], minZoom: 3, maxZoom: 19 };
const PROPS: HarnessProps = {
  show: "shop", gesture: "oneFinger", location: { lat: 1, lng: 1 }, tiles: TILES, address: "ZZFIX Address", lazy: false, radiusMeters: 3000, value: null,
  mapText: { label: "ZZFIX map", directions: "ZZFIX directions", zoomIn: "ZZFIX in", zoomOut: "ZZFIX out", gestureHint: "ZZFIX two fingers", tilesFailed: "ZZFIX no tiles", retry: "ZZFIX retry", shopMarker: "ZZFIX marker" },
  pinText: { title: "ZZFIX title", help: "ZZFIX help", confirm: "ZZFIX confirm", cancel: "ZZFIX cancel", useMyLocation: "ZZFIX locate", denied: "ZZFIX denied", unavailable: "ZZFIX unavailable", timeout: "ZZFIX timeout", accuracyWarning: "ZZFIX inaccurate", outsideRadius: "ZZFIX outside", zoomIn: "ZZFIX in", zoomOut: "ZZFIX out" },
  geo: { ok: true, value: { point: { lat: 1.01, lng: 1.005 }, accuracyMeters: 20 } },
};
async function show(page: Page, patch: Partial<HarnessProps> = {}): Promise<void> {
  await page.addInitScript((p) => { window.__props = p; }, { ...PROPS, ...patch });
  await open(page, "/");
  if (patch.lazy) return;
  await see(page, (patch.show ?? "shop") === "shop" ? "shop-map" : "pin-picker");
}
const shop = async (page: Page, w: World, patch: Partial<HarnessProps> = {}) => {
  await show(page, patch);
  await expect(container(page)).toBeVisible();
  await expect.poll(() => w.tiles.length).toBeGreaterThan(0);
  await expect(page.locator("img.leaflet-tile").first()).toBeVisible();
  return centreMap(page);
};
const view = (page: Page) => page.evaluate(() => { const m = window.__maps().at(-1)!; return { lat: m.lat, lng: m.lng, zoom: m.zoom }; });
const options = (page: Page) => page.evaluate(() => { const o = window.__maps().at(-1)!.options; return { inertia: o.inertia, zoomAnimation: o.zoomAnimation, fadeAnimation: o.fadeAnimation, wheel: o.scrollWheelZoom }; });
const calls = (page: Page, name: string) => page.evaluate((n) => window.__calls.filter((c) => c.name === n).map((c) => c.value), name);
const moved = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => Math.hypot(a.lat - b.lat, a.lng - b.lng);
const settle = (page: Page) => page.waitForTimeout(400);

test.describe("M-01 one finger", () => {
  test("[M-01] a one-finger drag moves the centre and not the page", async ({ page, world }) => {
    const b = await shop(page, world), y = await scrollY(page), before = await view(page);
    await drag(page, middle(b), -90, -60);
    await settle(page);
    const after = await view(page);
    expect(after.lng).toBeGreaterThan(before.lng);
    expect(after.lat).toBeLessThan(before.lat);
    expect(after.zoom).toBe(before.zoom);
    expect(await scrollY(page)).toBe(y);
  });
  test("[M-01] pinch out zooms in, pinch in zooms out, the page stays", async ({ page, world }) => {
    const b = await shop(page, world), y = await scrollY(page), z = (await view(page)).zoom;
    await pinch(page, middle(b), 25, 110);
    await settle(page);
    const zin = (await view(page)).zoom;
    expect(zin).toBeGreaterThan(z);
    await pinch(page, middle(b), 140, 25);
    await settle(page);
    expect((await view(page)).zoom).toBeLessThan(zin);
    expect(await scrollY(page)).toBe(y);
    expect(await page.evaluate(() => window.visualViewport!.scale)).toBe(1);
  });
});

test.describe("M-02 one finger: the page scrolls around the map", () => {
  for (const [width, height] of PHONES) test.describe(`${width}x${height}`, () => {
    test.use({ viewport: { width, height } });
    test(`[M-02] ${width}x${height}: height, margins, and scrolling above, below and beside`, async ({ page, world }) => {
      const b = await shop(page, world);
      expect(b.height).toBeLessThanOrEqual(height * 0.6 + 0.5);
      expect(b.height).toBeGreaterThanOrEqual(120);
      expect(b.x).toBeGreaterThanOrEqual(32);
      expect(width - b.x - b.width).toBeGreaterThanOrEqual(32);
      const start = await scrollY(page), centre = await view(page), my = b.y + b.height / 2;
      // The middle of the 32 px strip on each side; half way between the map and each edge of the screen.
      const places: [string, number, number][] = [["left strip", b.x - 16, my], ["right strip", b.x + b.width + 16, my], ["above", width / 2, b.y / 2], ["below", width / 2, (b.y + b.height + height) / 2]];
      // The browser uses up about 15 px of a drag to recognise it, so every drag is a full 100 px. Above the map there is no room for that upwards: the finger goes down there, and the page back up.
      const room = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
      for (const [name, x, y] of places) {
        const dir = name === "above" ? 1 : -1, end = y + dir * 100;
        expect(end >= 5 && end <= height - 5, `harness: ${name} has room for the finger`).toBe(true);
        expect(dir === 1 ? start : room - start, `harness: ${name} has room for the page`).toBeGreaterThan(120);
        await page.evaluate((v) => window.scrollTo(0, v), start);
        await page.waitForTimeout(80);
        await drag(page, { x, y }, 0, dir * 100);
        await settle(page);
        expect(-dir * ((await scrollY(page)) - start), `${name}: the page moved with the finger`).toBeGreaterThan(20);
        expect(moved(centre, await view(page)), `${name}: the map did not`).toBeLessThan(1e-9);
      }
    });
  });
  test("[M-02] the height is set with svh, not vh", async ({ page, world }) => {
    await shop(page, world);
    const rules = await page.evaluate(() => {
      const out: string[] = [];
      const read = (list: CSSRuleList) => { for (const r of list) { if (r instanceof CSSStyleRule && /height/.test(r.cssText)) { try { if (document.querySelector('[data-testid="shop-map"]')?.matches(r.selectorText) || [...document.querySelectorAll('[data-testid="shop-map"] *')].some((e) => e.matches(r.selectorText))) out.push(r.cssText); } catch { /* pseudo selector */ } } if ("cssRules" in r) read((r as CSSGroupingRule).cssRules); } };
      for (const s of document.styleSheets) read(s.cssRules);
      for (const e of document.querySelectorAll<HTMLElement>('[data-testid="shop-map"], [data-testid="shop-map"] *')) if (e.style.height || e.style.maxHeight) out.push(`${e.style.height} ${e.style.maxHeight}`);
      return out;
    });
    expect(rules.join("\n")).toMatch(/\d*\.?\d+svh/);
    expect(rules.join("\n")).not.toMatch(/\d(vh|dvh|lvh)\b/);
  });
});

test.describe("M-03 two fingers", () => {
  for (const hint of ["ZZFIX two fingers", "ZZFIX ใช้สองนิ้ว"]) test(`[M-03] the hint is shown: ${hint}`, async ({ page, world }) => {
    await shop(page, world, { gesture: "twoFinger", mapText: { ...PROPS.mapText, gestureHint: hint } });
    await expect(await see(page, "gesture-hint")).toContainText(hint);
  });
  test("[M-03] one finger on the map scrolls the page and leaves the map", async ({ page, world }) => {
    const b = await shop(page, world, { gesture: "twoFinger" }), y = await scrollY(page), v = await view(page);
    await drag(page, middle(b), 0, -90);
    await settle(page);
    expect(await scrollY(page)).toBeGreaterThan(y + 20);
    expect(moved(v, await view(page))).toBeLessThan(1e-9);
  });
  test("[M-03] two fingers pan the map and not the page", async ({ page, world }) => {
    const b = await shop(page, world, { gesture: "twoFinger" }), y = await scrollY(page), v = await view(page), c = middle(b);
    await touch(page, [{ from: { x: c.x - 50, y: c.y }, to: { x: c.x - 50, y: c.y - 70 } }, { from: { x: c.x + 50, y: c.y }, to: { x: c.x + 50, y: c.y - 70 } }]);
    await settle(page);
    expect((await view(page)).lat).toBeLessThan(v.lat);
    expect(await scrollY(page)).toBe(y);
  });
  test("[M-03] pinch zooms", async ({ page, world }) => {
    const b = await shop(page, world, { gesture: "twoFinger" }), z = (await view(page)).zoom;
    await pinch(page, middle(b), 25, 110);
    await settle(page);
    expect((await view(page)).zoom).toBeGreaterThan(z);
  });
  test("[M-03] oneFinger shows no hint", async ({ page, world }) => { await shop(page, world); await absent(page, "gesture-hint"); });
});

test.describe("M-04 tiles, attribution, mouse", () => {
  test("[M-04] every attribution is visible text in a link to its address", async ({ page, world }) => {
    await shop(page, world);
    for (const a of TILES.attribution) { const l = page.getByRole("link", { name: a.label, exact: true }); await expect(l).toBeVisible(); await expect(l).toHaveAttribute("href", a.url); }
  });
  test("[M-04] an attribution label is text, never HTML", async ({ page, world }) => {
    const label = "ZZFIX <b id=injected>x</b>";
    await shop(page, world, { tiles: { ...TILES, attribution: [{ label, url: "https://zzfix.invalid/ZZFIX/c" }] } });
    await expect(page.getByRole("link", { name: label, exact: true })).toBeVisible();
    await expect(page.locator("#injected")).toHaveCount(0);
  });
  test("[M-04] tile address and centre come only from the props", async ({ page, world }) => {
    const location = { lat: -2.5, lng: -20.25 };
    await shop(page, world, { location, tiles: { ...TILES, urlTemplate: "https://zzfix.invalid/ZZFIX/other/{z}/{x}/{y}.png", maxZoom: 14 } });
    expect(world.tiles.filter((u) => !/^https:\/\/zzfix\.invalid\/ZZFIX\/other\/\d+\/\d+\/\d+\.png$/.test(u))).toEqual([]);
    const v = await view(page), t = await viewFromTiles(page);
    expect(moved(v, location)).toBeLessThan(1e-3);
    expect(moved(t, location), "the tiles on screen are of that place").toBeLessThan(2e-2);
    expect(v.zoom).toBeLessThanOrEqual(14);
  });
  test("[M-04] no tile is asked for twice and none outside the view", async ({ page, world }) => {
    const b = await shop(page, world);
    await settle(page);
    expect(new Set(world.tiles).size).toBe(world.tiles.length);
    expect(world.tiles.length).toBeLessThanOrEqual((Math.ceil(b.width / 256) + 5) * (Math.ceil(b.height / 256) + 5));
  });
  test("[M-04] the wheel scrolls the page and does not zoom", async ({ page, world }) => {
    const b = await shop(page, world), z = (await view(page)).zoom, y = await scrollY(page), c = middle(b);
    await page.mouse.move(c.x, c.y);
    await page.mouse.wheel(0, 200);
    await settle(page);
    expect((await view(page)).zoom).toBe(z);
    expect(await scrollY(page)).toBeGreaterThan(y);
  });
  for (const gesture of ["oneFinger", "twoFinger"] as const) test(`[M-04] ${gesture}: mouse drag moves the map; the zoom buttons work`, async ({ page, world }) => {
    const b = await shop(page, world, { gesture }), v = await view(page), c = middle(b);
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    await page.mouse.move(c.x - 80, c.y, { steps: 8 });
    await page.mouse.up();
    await settle(page);
    const after = await view(page);
    expect(after.lng).toBeGreaterThan(v.lng);
    await page.getByRole("button", { name: "ZZFIX in" }).click();
    await expect.poll(async () => (await view(page)).zoom).toBe(after.zoom + 1);
    await settle(page);
    await page.getByRole("button", { name: "ZZFIX out" }).click();
    await expect.poll(async () => (await view(page)).zoom).toBe(after.zoom);
  });
  test("[M-04] the marker is an inline picture with the given name; the map has its label", async ({ page, world }) => {
    await shop(page, world);
    await expect(page.locator(".leaflet-marker-pane svg, .leaflet-marker-pane img[src^='data:']").first()).toBeVisible();
    await expect(page.locator('.leaflet-marker-pane [aria-label="ZZFIX marker"], .leaflet-marker-pane [title="ZZFIX marker"], .leaflet-marker-pane [alt="ZZFIX marker"]').first()).toBeAttached();
    await expect(page.locator('[data-testid="shop-map"][aria-label="ZZFIX map"], [data-testid="shop-map"] [aria-label="ZZFIX map"]').first()).toBeVisible();
  });
});

const HREF = "https://www.google.com/maps/dir/?api=1&destination=1.00000%2C1.00000";
test.describe("M-05 tiles fail", () => {
  const fallback = async (page: Page, timeout: number) => {
    const f = await see(page, "map-fallback", timeout);
    await expect(f).toContainText("ZZFIX no tiles");
    await expect(page.getByText("ZZFIX Address").first()).toBeVisible();
    await expect(await see(page, "directions-link")).toHaveAttribute("href", HREF);
    await expect(page.getByRole("button", { name: "ZZFIX retry" })).toBeVisible();
  };
  test("[M-05] (positive) with tiles: directions link outside the map, no fallback", async ({ page, world }) => {
    await shop(page, world);
    await expect(await see(page, "directions-link")).toHaveAttribute("href", HREF);
    await expect(id(page, "directions-link")).toContainText("ZZFIX directions");
    expect(await page.locator(".leaflet-container [data-testid=directions-link]").count()).toBe(0);
    await absent(page, "map-fallback");
    expect(await page.evaluate(() => window.__directions)).toBe(HREF);
  });
  test("[M-05] four errors and none loaded: the fallback, with no loop; retry asks again and recovers", async ({ page, world }) => {
    world.errorsExpected = true;
    world.tileMode = "fail";
    await show(page);
    await fallback(page, 6000);
    const n = world.tiles.length;
    await page.waitForTimeout(2500);
    expect(world.tiles.length, "no request without a tap").toBe(n);
    world.tileMode = "ok";
    await page.getByRole("button", { name: "ZZFIX retry" }).click();
    await expect.poll(() => world.tiles.length).toBeGreaterThan(n);
    await expect(page.locator("img.leaflet-tile").first()).toBeVisible();
    await absent(page, "map-fallback");
  });
  test("[M-05] 8 s of silence: the fallback, not before", async ({ page, world }) => {
    world.errorsExpected = true;
    world.tileMode = "hang";
    await show(page);
    const t = Date.now();
    await page.waitForTimeout(5500);
    await absent(page, "map-fallback");
    await fallback(page, 6000);
    expect(Date.now() - t).toBeGreaterThan(6500);
    const n = world.tiles.length;
    await page.waitForTimeout(1500);
    expect(world.tiles.length).toBe(n);
  });
  test("[M-05] some tiles loaded: later errors do not remove the map", async ({ page, world }) => {
    world.errorsExpected = true;
    const b = await shop(page, world);
    await settle(page);
    world.tileMode = "fail";
    for (let i = 0; i < 3; i++) await drag(page, middle(b), -100, -40);
    await settle(page);
    await expect(container(page)).toBeVisible();
    await absent(page, "map-fallback");
  });
});

test.describe("M-06 PinPicker", () => {
  const picker = async (page: Page, w: World, patch: Partial<HarnessProps> = {}) => {
    await show(page, { show: "pin", ...patch });
    await expect(container(page)).toBeVisible();
    await expect.poll(() => w.tiles.length).toBeGreaterThan(0);
    await settle(page);
  };
  const confirmed = async (page: Page) => { await tap(page, "pin-confirm"); const c = (await calls(page, "confirm")) as { lat: number; lng: number }[]; expect(c.length).toBe(1); return c[0]!; };
  test("[M-06] a full-screen modal with its title and help", async ({ page, world }) => {
    await picker(page, world);
    const b = await boxOf(id(page, "pin-picker"));
    expect([Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]).toEqual([0, 0, 390, 844]);
    await expect(page.locator('[role="dialog"][aria-modal="true"], dialog[open]')).toBeVisible();
    for (const t of ["ZZFIX title", "ZZFIX help"]) await expect(page.getByText(t).first()).toBeVisible();
  });
  test("[M-06] starts at the value, and confirm returns the centre", async ({ page, world }) => {
    await picker(page, world, { value: { lat: 1.004, lng: 1.006 } });
    const c = await confirmed(page);
    expect(moved(c, { lat: 1.004, lng: 1.006 })).toBeLessThan(3e-4);
  });
  test("[M-06] without a value it starts at the shop", async ({ page, world }) => { await picker(page, world); expect(moved(await confirmed(page), { lat: 1, lng: 1 })).toBeLessThan(3e-4); });
  test("[M-06] after a drag, confirm returns the new centre", async ({ page, world }) => {
    await picker(page, world);
    await drag(page, middle(await boxOf(container(page))), -90, -60);
    await settle(page);
    const v = await view(page), t = await viewFromTiles(page), c = await confirmed(page);
    expect(v.lng).toBeGreaterThan(1.0001);
    expect(moved(c, v)).toBeLessThan(1e-5);
    expect(moved(c, t), "what is under the crosshair").toBeLessThan(1e-3);
  });
  test("[M-06] pinch zooms", async ({ page, world }) => {
    await picker(page, world);
    const z = (await view(page)).zoom;
    await pinch(page, middle(await boxOf(container(page))), 25, 120);
    await settle(page);
    expect((await view(page)).zoom).toBeGreaterThan(z);
  });
  test("[M-06] the location is asked for only on a tap; it recentres and does not confirm", async ({ page, world }) => {
    await picker(page, world);
    expect(await calls(page, "requestLocation")).toHaveLength(0);
    await tap(page, "use-my-location");
    await expect.poll(async () => moved(await view(page), { lat: 1.01, lng: 1.005 })).toBeLessThan(3e-4);
    expect(await calls(page, "requestLocation")).toHaveLength(1);
    expect(await calls(page, "confirm")).toHaveLength(0);
    await expect(page.getByText("ZZFIX inaccurate")).toHaveCount(0);
    expect(moved(await confirmed(page), { lat: 1.01, lng: 1.005 })).toBeLessThan(3e-4);
  });
  for (const [m, warn] of [[99, false], [100, false], [101, true], [5000, true]] as const) test(`[M-06] accuracy ${m} m: ${warn ? "warning" : "no warning"}`, async ({ page, world }) => {
    await picker(page, world, { geo: { ok: true, value: { point: { lat: 1.01, lng: 1.005 }, accuracyMeters: m } } });
    await tap(page, "use-my-location");
    await expect.poll(async () => moved(await view(page), { lat: 1.01, lng: 1.005 })).toBeLessThan(3e-4);
    await expect(page.getByText("ZZFIX inaccurate")).toHaveCount(warn ? 1 : 0);
  });
  for (const error of ["denied", "unavailable", "timeout"] as const) test(`[M-06] location ${error}: its own message, the map stays usable`, async ({ page, world }) => {
    await picker(page, world, { geo: { ok: false, error } });
    await tap(page, "use-my-location");
    await expect(page.getByText(`ZZFIX ${error}`)).toBeVisible();
    for (const other of ["denied", "unavailable", "timeout"]) if (other !== error) await expect(page.getByText(`ZZFIX ${other}`)).toHaveCount(0);
    await confirmed(page);
  });
  test("[M-06] outside the radius: the message appears, and goes when back inside", async ({ page, world }) => {
    await picker(page, world, { radiusMeters: 300, value: { lat: 1.01, lng: 1 }, geo: { ok: true, value: { point: { lat: 1.0005, lng: 1 }, accuracyMeters: 10 } } });
    await expect(page.getByText("ZZFIX outside")).toBeVisible();
    await tap(page, "use-my-location");
    await expect(page.getByText("ZZFIX outside")).toHaveCount(0);
  });
  test("[M-06] inside the radius: no such message; circle and shop marker are drawn", async ({ page, world }) => {
    await picker(page, world);
    await expect(page.locator(".leaflet-container path").first()).toBeAttached();
    await expect(page.locator(".leaflet-marker-pane > *").first()).toBeAttached();
    await expect(page.getByText("ZZFIX outside")).toHaveCount(0);
  });
  test("[M-06] tiles failing calls onTilesFailed once", async ({ page, world }) => {
    world.errorsExpected = true;
    world.tileMode = "fail";
    await show(page, { show: "pin" });
    await expect.poll(() => calls(page, "tilesFailed"), { timeout: 6000 }).toHaveLength(1);
    await page.waitForTimeout(1000);
    expect(await calls(page, "tilesFailed")).toHaveLength(1);
  });
  test("[M-06] the cancel button cancels and confirms nothing", async ({ page, world }) => {
    await picker(page, world);
    await tap(page, "pin-cancel");
    expect(await calls(page, "cancel")).toHaveLength(1);
    expect(await calls(page, "confirm")).toHaveLength(0);
  });
  test("[M-06] focus stays inside, Escape cancels, focus returns to the opener", async ({ page }) => {
    await show(page, { show: "pin", lazy: true });
    await (await see(page, "mount")).focus();
    await page.keyboard.press("Enter");
    await see(page, "pin-picker");
    const inside = () => page.evaluate(() => document.querySelector('[data-testid="pin-picker"]')!.contains(document.activeElement));
    expect(await inside(), "focus moves in").toBe(true);
    for (const key of ["Tab", "Shift+Tab"]) for (let i = 0; i < 12; i++) { await page.keyboard.press(key); expect(await inside(), `${key} ${i}`).toBe(true); }
    await page.keyboard.press("Escape");
    expect(await calls(page, "cancel")).toHaveLength(1);
    await absent(page, "pin-picker");
    await expect(id(page, "mount")).toBeFocused();
  });
  test("[M-06] the controls are at least 44 x 44", async ({ page, world }) => {
    await picker(page, world);
    for (const l of [id(page, "pin-confirm"), id(page, "pin-cancel"), id(page, "use-my-location"), page.getByRole("button", { name: "ZZFIX in" }), page.getByRole("button", { name: "ZZFIX out" })]) { const b = await boxOf(l); expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44); }
  });
});

test.describe("M-07 keyboard, size, unmount", () => {
  const focusMap = (page: Page) => container(page).focus();
  test("[M-07] arrows pan; plus and minus zoom", async ({ page, world }) => {
    await shop(page, world);
    await focusMap(page);
    const v = await view(page);
    await page.keyboard.press("ArrowRight");
    await expect.poll(async () => (await view(page)).lng).toBeGreaterThan(v.lng);
    await settle(page);
    const lat = (await view(page)).lat;
    await page.keyboard.press("ArrowUp");
    await expect.poll(async () => (await view(page)).lat).toBeGreaterThan(lat);
    await settle(page);
    await page.keyboard.press("+");
    await expect.poll(async () => (await view(page)).zoom).toBe(v.zoom + 1);
    await settle(page);
    await page.keyboard.press("-");
    await expect.poll(async () => (await view(page)).zoom).toBe(v.zoom);
  });
  test("[M-07] Tab goes through the map and out of it, both ways", async ({ page, world }) => {
    await shop(page, world);
    const inMap = () => page.evaluate(() => document.querySelector('[data-testid="shop-map"]')!.contains(document.activeElement));
    for (const [from, key, to] of [["unmount", "Tab", "after"], ["after", "Shift+Tab", "unmount"]] as const) {
      await id(page, from).focus();
      let visited = 0, i = 0;
      for (; i < 20; i++) { await page.keyboard.press(key); if (await inMap()) visited++; if (await id(page, to).evaluate((e) => e === document.activeElement)) break; }
      expect(visited).toBeGreaterThan(0);
      expect(i, `${key} reached "${to}"`).toBeLessThan(20);
    }
  });
  test("[M-07] zoom buttons and the directions link are at least 44 x 44", async ({ page, world }) => {
    await shop(page, world);
    for (const l of [page.getByRole("button", { name: "ZZFIX in" }), page.getByRole("button", { name: "ZZFIX out" }), id(page, "directions-link")]) { const b = await boxOf(l); expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44); }
  });
  for (const kind of ["shop", "pin"] as const) test(`[M-07] ${kind}: after unmounting no listener is left and no tile is asked for`, async ({ page, world }) => {
    await page.addInitScript(() => {
      const live = new Set<string>(), ids = new WeakMap<object, number>();
      let n = 0;
      const key = (t: EventTarget, type: string, f: unknown, o: unknown) => { const x = f as object; if (!ids.has(x)) ids.set(x, ++n); return `${t === window ? "window" : "document"} ${type} ${ids.get(x)} ${typeof o === "object" && o ? !!(o as AddEventListenerOptions).capture : !!o}`; };
      for (const t of [window, document] as EventTarget[]) {
        const on = t.addEventListener.bind(t), off = t.removeEventListener.bind(t);
        t.addEventListener = (type: string, f: EventListenerOrEventListenerObject | null, o?: boolean | AddEventListenerOptions) => { if (f && !(typeof o === "object" && o.once)) live.add(key(t, type, f, o)); on(type, f, o); };
        t.removeEventListener = (type: string, f: EventListenerOrEventListenerObject | null, o?: boolean | EventListenerOptions) => { if (f) live.delete(key(t, type, f, o)); off(type, f, o); };
      }
      (window as unknown as { __live: () => string[] }).__live = () => [...live].sort();
    });
    const live = () => page.evaluate(() => (window as unknown as { __live: () => string[] }).__live());
    await show(page, { show: kind, lazy: true });
    const before = await live();
    await tap(page, "mount");
    await see(page, kind === "shop" ? "shop-map" : "pin-picker");
    await expect.poll(() => world.tiles.length).toBeGreaterThan(0);
    await settle(page);
    if (kind === "shop") await tap(page, "unmount"); else await tap(page, "pin-cancel");
    await absent(page, "shop-map", "pin-picker");
    await settle(page);
    expect(await live()).toEqual(before);
    const n = world.tiles.length;
    await page.setViewportSize({ width: 700, height: 500 });
    await settle(page);
    expect(world.tiles.length).toBe(n);
  });
});

test.describe("V-01 V-02 the map", () => {
  test("[V-01] reduced motion: Leaflet's inertia, zoom and fade animation are off; a flick stops dead", async ({ page, world }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const b = await shop(page, world);
    const o = await options(page);
    expect([o.inertia, o.zoomAnimation, o.fadeAnimation]).toEqual([false, false, false]);
    await touch(page, [{ from: middle(b), to: { x: middle(b).x - 110, y: middle(b).y } }], 4, 10, 0);
    const v = await view(page);
    await settle(page);
    expect(moved(v, await view(page))).toBeLessThan(1e-9);
  });
  test("[V-01] reduced motion: the same in the pin picker", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await show(page, { show: "pin" });
    const o = await options(page);
    expect([o.inertia, o.zoomAnimation, o.fadeAnimation]).toEqual([false, false, false]);
  });
  test("[V-02] otherwise the wheel stays off and gestures are the same", async ({ page, world }) => { await shop(page, world); expect((await options(page)).wheel).toBe(false); });
});
