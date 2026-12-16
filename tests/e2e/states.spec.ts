// E-06, E-10, E-12, E-16, E-17, E-19, E-20: pages and states on fixture content.
import { absent, add, id, open, plant, ROUTES, see, shows, SINGLE, speak, tap } from "./support/app.ts";
import { boxOf, centreMap, container, drag, middle, pinch, scrollY, viewFromTiles } from "./support/map.ts";
import { expect, type Page, test } from "./support/test.ts";

const DIRECTIONS = "https://www.google.com/maps/dir/?api=1&destination=1.00000%2C1.00000";

test.describe("E-06 find-us on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  const map = async (page: Page) => { await open(page, "/find-us"); await see(page, "shop-map"); await expect(page.locator("img.leaflet-tile").first()).toBeVisible(); return centreMap(page); };
  const H = 844, DRAG = 100, ROOM = 120;
  // The map pane's own offset: unchanged when the page scrolls, changed when the map is dragged.
  const pane = (page: Page) => page.evaluate(() => (document.querySelector(".leaflet-map-pane") as HTMLElement).style.transform);
  const range = (page: Page) => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
  /** Otherwise "the page did not move" would say nothing. */
  async function pageCouldMove(page: Page): Promise<void> {
    const y = await scrollY(page);
    expect(y, "the page can still scroll back up").toBeGreaterThan(ROOM);
    expect((await range(page)) - y, "the page can still scroll down").toBeGreaterThan(ROOM);
  }
  test("[E-06] one-finger drag scrolls the page and not the map (two-finger mode, CONTRACTS 0.15 e)", async ({ page }) => {
    for (const dy of [-DRAG, DRAG]) {
      const b = await map(page);
      await pageCouldMove(page);
      const y = await scrollY(page), v = await pane(page);
      await drag(page, middle(b), -90, dy);
      await page.waitForTimeout(500);
      expect(await pane(page), "the map did not move").toBe(v);
      expect(Math.sign(y - (await scrollY(page)))).toBe(Math.sign(dy));
    }
  });
  test("[E-06] pinch zooms, and the page does not move", async ({ page }) => {
    const b = await map(page), z = (await viewFromTiles(page)).zoom;
    await pageCouldMove(page);
    const y = await scrollY(page);
    await pinch(page, middle(b), 25, 110);
    await expect.poll(async () => (await viewFromTiles(page)).zoom).toBeGreaterThan(z);
    expect(await scrollY(page)).toBe(y);
  });
  // The page is put where there is page on that side of the map; the point comes from where the map then is.
  // Every drag is a full 100 px, in a direction in which the finger and the page both have room (see M-02).
  for (const side of ["below", "above"] as const) test(`[E-06] the page scrolls from ${side} the map`, async ({ page }) => {
    const first = await map(page), max = await range(page), top = first.y + (await scrollY(page));
    if (side === "above") await page.evaluate((v) => window.scrollTo(0, v), Math.min(max, Math.max(0, top - 240)));
    if (side === "below") await page.evaluate((v) => window.scrollTo(0, v), Math.min(max, Math.max(0, top + first.height - H / 2)));
    await page.waitForTimeout(150);
    const b = await boxOf(container(page)), start = await scrollY(page), v = await pane(page), mid = middle(b);
    expect(b.height).toBeLessThanOrEqual(H * 0.6 + 0.5);
    const at = { "left of": { x: b.x - 16, y: mid.y }, "right of": { x: b.x + b.width + 16, y: mid.y }, above: { x: mid.x, y: b.y - 40 }, below: { x: mid.x, y: b.y + b.height + 40 } }[side];
    if (side === "above") expect(b.y, "harness: page above the map in view").toBeGreaterThan(60);
    if (side === "below") expect(H - b.y - b.height, "harness: page below the map in view").toBeGreaterThan(60);
    const under = await page.evaluate(([x, y]) => {
      const e = document.elementFromPoint(x!, y!);
      const stuck = (n: Element | null): boolean => n !== null && (["fixed", "sticky"].includes(getComputedStyle(n).position) || stuck(n.parentElement));
      return { there: e !== null, map: e?.closest(".leaflet-container") != null, stuck: stuck(e) };
    }, [at.x, at.y]);
    expect(under, "harness: the finger lands on the page itself, off the map").toEqual({ there: true, map: false, stuck: false });
    const way = [-1, 1].find((d) => at.y + d * DRAG >= 5 && at.y + d * DRAG <= H - 5 && (d === -1 ? max - start : start) > ROOM);
    expect(way, `the page has more than ${ROOM} px to scroll here (at ${start} of ${max})`).toBeDefined();
    await drag(page, at, 0, way! * DRAG);
    await page.waitForTimeout(400);
    expect(-way! * ((await scrollY(page)) - start), "the page moved with the finger").toBeGreaterThan(20);
    expect(await pane(page), "the map did not").toBe(v);
  });
  test("[E-06] the directions link opens Google Maps at the shop", async ({ page, world }) => {
    await map(page);
    const l = await see(page, "directions-link");
    await expect(l).toHaveAttribute("href", DIRECTIONS);
    await l.click();
    await expect.poll(() => world.maps).toEqual([DIRECTIONS]);
  });
});

test.describe("E-10 location unset", () => {
  test.use({ site: { kind: "e2e", shop: { location: null } } });
  test("[E-10] no tiles, marker or directions; no delivery and no pickup", async ({ page, world }) => {
    await open(page, "/find-us");
    await see(page, "open-state");
    await absent(page, "shop-map", "directions-link");
    await expect(page.locator(".leaflet-container")).toHaveCount(0);
    expect(await page.locator('a[href*="google.com/maps"]').count()).toBe(0);
    expect(world.tiles).toEqual([]);
    await open(page, "/");
    await see(page, "menu-item-test-item-single");
  });
});
test.describe("E-10 map config unset", () => {
  test.use({ site: { kind: "e2e", shop: { map: null } } });
  test("[E-10] address and directions link, no tiles", async ({ page, world }) => {
    await open(page, "/find-us");
    await expect(await see(page, "directions-link")).toHaveAttribute("href", DIRECTIONS);
    await expect(page.getByText("ZZFIX ที่อยู่").first()).toBeVisible();
    await expect(page.locator(".leaflet-container")).toHaveCount(0);
    expect(world.tiles).toEqual([]);
  });
});

test.describe("E-12 the device's storage", () => {
  for (const [what, value] of [["cart", "{broken"], ["orders", '{"v":1,"data":7}'], ["loyalty", '{"v":1,"data":7}']] as const) test(`[E-12] corrupt ${what}: told, starts empty, and ordering works`, async ({ page }) => {
    await plant(page, { [`chumi:${what}:test`]: value });
    await open(page);
    await see(page, "storage-notice");
    expect(await page.evaluate((k) => localStorage.getItem(k), `chumi:${what}:test`), "reading changes nothing").toBe(value);
    await add(page, SINGLE);
    await open(page, "/checkout");
    await see(page, "grab-order");
  });
  for (const what of ["cart", "orders"]) test(`[E-12] a newer version of ${what} is not read or overwritten, and a reload is asked for`, async ({ page }) => {
    const value = '{"v":2,"data":{"future":true}}';
    await plant(page, { [`chumi:${what}:test`]: value });
    await open(page, "/item/test-item-plain");
    await speak(page, "en");
    await expect(await see(page, "storage-notice")).toContainText(/reload|refresh/i);
    await tap(page, "add-to-cart");
    await page.waitForTimeout(200);
    expect(await page.evaluate((k) => localStorage.getItem(k), `chumi:${what}:test`)).toBe(value);
  });
  for (const how of ["missing", "full"]) test(`[E-12] storage ${how}: a notice says the cart is lost when the tab closes; ordering works`, async ({ page }) => {
    await page.addInitScript((h) => {
      if (h === "missing") Object.defineProperty(window, "localStorage", { get() { throw new DOMException("no", "SecurityError"); } });
      else Storage.prototype.setItem = () => { throw new DOMException("full", "QuotaExceededError"); };
    }, how);
    await open(page, "/item/test-item-plain");
    await tap(page, "add-to-cart");
    await see(page, "storage-notice");
    await tap(page, "cart-link");
    await shows(page, "cart-subtotal", "25.50 บาท");
    await page.locator('a[href$="/checkout"]').first().click({ timeout: 4000 });
    await see(page, "grab-order");
    await see(page, "storage-notice");
  });
  test("[E-12] clear-my-data asks first, says it affects nothing elsewhere, then removes every chumi: key and nothing else", async ({ page }) => {
    await plant(page, { "chumi:orders:final": '{"v":9,"data":1}', "chumi:cart:preview": "x", other: "keep" });
    await add(page, SINGLE);
    await open(page, "/privacy");
    await speak(page, "en");
    await tap(page, "clear-data");
    const c = await see(page, "clear-confirm");
    await expect(page.locator("body")).toContainText(/does not affect/i);
    expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("chumi:")).length)).toBeGreaterThan(2);
    await c.click();
    await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("chumi:") && !k.startsWith("chumi:lang:")))).toEqual([]);
    expect(await page.evaluate(() => localStorage.getItem("other"))).toBe("keep");
    await open(page, "/cart");
    await see(page, "lang-switch");
    await expect(page.locator('[data-testid^="cart-line-"]')).toHaveCount(0);
  });
});

test.describe("E-16 routes", () => {
  for (const r of ROUTES) test(`[E-16] ${r} loads directly`, async ({ page }) => { await open(page, r); await see(page, "lang-switch"); await expect(page.locator("h1")).toHaveCount(1); });
  test("[E-16] an unknown path shows the in-app not-found page, on the same address", async ({ page }) => {
    await open(page, "/no/such/page");
    await see(page, "lang-switch");
    await expect(page).toHaveURL(/\/no\/such\/page$/);
    await absent(page, "menu-item-test-item-single");
  });
});

// Every other test also fails on a console error, an unhandled rejection or an unexpected request (support/test.ts). This is the longest journey.
test("[E-17] one journey through every page and state, both languages: no console error, rejection or unexpected request", async ({ page, world }) => {
  test.setTimeout(60_000);
  for (const r of ROUTES) { await open(page, r); await speak(page, "en"); await speak(page, "th"); }
  await add(page, SINGLE);
  await open(page, "/checkout");
  await see(page, "grab-order");
  expect(world.unexpected).toEqual([]);
  expect(world.errors).toEqual([]);
});

const FX = "tests/fixtures/content";
const BROKEN: [string, Record<string, string>][] = [
  ["menu.json with an unknown key", { [`${FX}/menu.json`]: '{"schemaVersion":1,"ownerApprovedOn":null,"categories":[],"optionGroups":[],"items":[],"image":"x"}' }],
  ["shop.json of another version", { [`${FX}/shop.json`]: '{"schemaVersion":2}' }],
  ["strings without translations", { "src/content/strings.th.json": '{"only.one":"ก"}' }],
];
for (const [name, files] of BROKEN) test.describe(name, () => {
  test.use({ site: { kind: "e2e", files } });
  test(`[E-19] ${name}: only the bilingual failure screen`, async ({ page, world }) => {
    world.errorsExpected = true;
    expect((await page.goto("/"))?.status()).toBe(200);
    const b = id(page, "boot-failure");
    await expect(b, 'test id "boot-failure" missing').toBeVisible();
    const t = await b.innerText();
    expect(t).toMatch(/[ก-๛]{4}/);
    expect(t).toMatch(/[A-Za-z]{4}/);
    await absent(page, "menu-item-test-item-single", "cart-link", "lang-switch");
    expect(await page.locator("body").innerText()).not.toMatch(/undefined|only\.one|shape|schemaVersion/);
  });
});
test("[E-19] (positive) with good content the failure screen is hidden", async ({ page }) => { await open(page); await see(page, "menu-item-test-item-single"); await expect(id(page, "boot-failure")).toBeHidden(); });

test.describe("E-20 the accessibility floor", () => {
  test.use({ viewport: { width: 320, height: 640 } });
  const labelled = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLInputElement>("input:not([type=hidden]), select, textarea, button, a[href]")].filter((e) => e.getClientRects().length > 0)
    .filter((e) => { const own = ["BUTTON", "A"].includes(e.tagName) ? (e.textContent ?? "").trim() || e.querySelector("[aria-label], title, img[alt]:not([alt=''])") : e.labels && e.labels.length > 0; return !own && !e.getAttribute("aria-label") && !e.getAttribute("aria-labelledby"); }).map((e) => e.outerHTML.slice(0, 120)));
  for (const lang of ["th", "en"] as const) for (const r of ROUTES) test(`[E-20] ${lang} ${r}: one h1, everything labelled, no sideways scroll at 320 px`, async ({ page }) => {
    if (r === "/cart" || r === "/checkout") await add(page, SINGLE);
    await open(page, r);
    await speak(page, lang);
    await expect(page.locator("h1")).toHaveCount(1);
    expect(await labelled(page)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });
  test("[E-20] checkout with items, after a failed copy: the text box is named and nothing is unlabelled", async ({ page }) => {
    await page.addInitScript(() => { Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("no")) }, configurable: true }); });
    await add(page, SINGLE);
    await open(page, "/checkout");
    await tap(page, "grab-order");
    await see(page, "copy-fallback");
    expect(await labelled(page)).toEqual([]);
    await expect(id(page, "copy-fallback")).toHaveAccessibleName(/\S/);
  });
});
