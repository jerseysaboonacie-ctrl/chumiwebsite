// Stage 3 (PLAN-STAGE3.md): the intro (S3-4..6), the strip cup (S3-7), the map (S3-8..10). S3-1..3 are in pictures.test.ts, final-build.spec.ts and preview.spec.ts.
import { PNG } from "pngjs";
import { id, open, see, speak, text, type Lang } from "./support/app.ts";
import { expect, type Page, test } from "./support/test.ts";

const INTRO = '[data-testid=intro]';
const TILES = { urlTemplate: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", attribution: [{ label: "© OpenStreetMap contributors", url: "https://www.openstreetmap.org/copyright" }], minZoom: 3, maxZoom: 19 };
const SHOP = { location: { lat: 13.8877101, lng: 100.52237 }, map: TILES, address: { th: "ที่อยู่ตัวอย่าง", en: "Sample address" } };
const grey = (() => { const p = new PNG({ width: 256, height: 256 }); p.data.fill(0xcc); return PNG.sync.write(p); })();
const OSM = "https://tile.openstreetmap.org/**";

test.use({ site: { kind: "preview" } });

test.describe("intro", () => {
  test("[S3-4] a fresh load of the main page plays the intro, which never takes input, and then leaves one visible h1", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const intro = page.locator(INTRO);
    await expect(intro).toBeAttached({ timeout: 1000 });
    await expect(intro).toHaveAttribute("aria-hidden", "true");
    expect(await intro.evaluate((e) => getComputedStyle(e).pointerEvents)).toBe("none");
    await expect(intro).not.toBeAttached({ timeout: 4200 });
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("h1")).toBeVisible();
  });
  test("[S3-5] no intro on /counter, on an item page, or with reduced motion", async ({ page, browser }) => {
    for (const path of ["/counter", "/item/assam-milk-tea"]) {
      await page.goto(path, { waitUntil: "domcontentloaded" });
      await expect(page.locator(INTRO)).toHaveCount(0);
      await page.waitForTimeout(300);
      await expect(page.locator(INTRO)).toHaveCount(0);
    }
    const ctx = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block" });
    const p = await ctx.newPage();
    await p.goto(new URL("/", page.url()).href, { waitUntil: "domcontentloaded" });
    await expect(p.locator(INTRO)).toHaveCount(0);
    await p.waitForTimeout(300);
    await expect(p.locator(INTRO)).toHaveCount(0);
    await ctx.close();
  });
  test("[S3-6] a tap during the intro skips it and still reaches its target", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.locator(INTRO)).toBeAttached();
    await page.waitForTimeout(200);
    const box = await page.locator('.hero-cta a[href="/find-us"]').first().boundingBox();
    expect(box, "the hero Find us link is laid out").not.toBeNull();
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await expect(page.locator(INTRO)).not.toBeAttached({ timeout: 400 });
    await expect(page).toHaveURL(/\/find-us$/);
  });
});

test.describe("strip", () => {
  for (const lang of ["en", "th"] as Lang[]) for (const width of [320, 390, 1280]) test(`[S3-7] ${lang} ${width} wide: the strip cup is below its tag and above its name`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await open(page);
    await speak(page, lang);
    await expect(page.locator(INTRO)).not.toBeAttached({ timeout: 4500 });
    const cards = page.locator("a.strip-card");
    const n = await cards.count();
    expect(n).toBeGreaterThan(2);
    for (let i = 0; i < n; i++) {
      const c = cards.nth(i);
      await c.scrollIntoViewIfNeeded();
      await page.waitForTimeout(450);
      const [card, tag, name, cup] = await Promise.all([c.boundingBox(), c.locator(".strip-tag").boundingBox(), c.locator(".strip-name").boundingBox(), c.locator(".strip-cup img").first().boundingBox()]);
      const where = `card ${i}`;
      expect(cup!.height, where).toBeGreaterThanOrEqual(130);
      expect(cup!.y + 0.06 * cup!.height, `${where}: cup clear of the tag`).toBeGreaterThanOrEqual(tag!.y + tag!.height + 4);
      expect(cup!.y + 0.94 * cup!.height, `${where}: cup clear of the name`).toBeLessThanOrEqual(name!.y - 2);
      expect(cup!.y, where).toBeGreaterThanOrEqual(card!.y - 0.5);
      expect(cup!.y + cup!.height, where).toBeLessThanOrEqual(card!.y + card!.height + 0.5);
      expect(cup!.x, where).toBeGreaterThanOrEqual(card!.x - 0.5);
      expect(cup!.x + cup!.width, where).toBeLessThanOrEqual(card!.x + card!.width + 0.5);
    }
  });
});

test.describe("map", () => {
  test.use({ site: { kind: "preview", shop: SHOP }, viewport: { width: 390, height: 844 } });
  const tiles = async (page: Page, mode: { v: "ok" | "fail" | "hang" }) => {
    await page.route(OSM, (r) => (mode.v === "ok" ? r.fulfill({ contentType: "image/png", body: grey }) : mode.v === "fail" ? r.abort("failed") : undefined));
  };
  const toMap = async (page: Page) => { await open(page, "/find-us"); await speak(page, "en"); await page.locator(".findus-map").scrollIntoViewIfNeeded(); };

  test("[S3-8] with tiles refused the saved picture, pin, attribution and retry show, directions stay, and retry brings the tiles back", async ({ page, world }) => {
    world.errorsExpected = true;
    const mode = { v: "fail" as "ok" | "fail" | "hang" };
    await tiles(page, mode);
    await toMap(page);
    const fb = await see(page, "map-fallback", 15_000);
    await expect.poll(() => fb.locator("img.chumi-map-still").evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
    await expect(fb.locator(".chumi-map-still-pin")).toBeVisible();
    await expect(fb.locator('a[href="https://www.openstreetmap.org/copyright"]')).toBeVisible();
    const retry = fb.getByRole("button", { name: text("en", "map.retryLive") });
    await expect(retry).toBeVisible();
    await expect(id(page, "directions-link")).toBeVisible();
    expect(await id(page, "directions-link").evaluate((e) => !e.closest("[data-testid=map-fallback]"))).toBe(true);
    mode.v = "ok";
    await retry.click();
    await expect(page.locator("img.leaflet-tile").first()).toBeVisible({ timeout: 8000 });
    await expect(id(page, "map-fallback")).toHaveCount(0);
  });

  test("[S3-9] the 8 s wait counts only visible time", async ({ page, world }) => {
    test.setTimeout(60_000);
    world.errorsExpected = true;
    await tiles(page, { v: "hang" });
    await page.addInitScript(() => {
      const w = window as unknown as { __vis: string };
      w.__vis = "visible";
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => w.__vis });
    });
    await open(page, "/find-us");
    await speak(page, "en");
    const flip = (v: string) => page.evaluate((s) => { (window as unknown as { __vis: string }).__vis = s; document.dispatchEvent(new Event("visibilitychange")); }, v);
    await flip("hidden");
    await page.locator(".findus-map").scrollIntoViewIfNeeded();
    await page.waitForTimeout(9000);
    await expect(id(page, "map-fallback")).toHaveCount(0);
    const t0 = Date.now();
    await flip("visible");
    await see(page, "map-fallback", 12_000);
    const took = Date.now() - t0;
    expect(took).toBeGreaterThanOrEqual(7000);
    expect(took).toBeLessThanOrEqual(10_000);
  });

  test("[S3-10] themed tiles, recentre, and the pin card", async ({ page }) => {
    await tiles(page, { v: "ok" });
    await toMap(page);
    await expect(page.locator(".chumi-map-area[data-settled]")).toBeAttached({ timeout: 10_000 });
    await expect(page.locator("img.leaflet-tile").first()).toBeVisible();
    expect(await page.locator(".leaflet-tile-pane").evaluate((e) => getComputedStyle(e).filter)).not.toBe("none");
    expect(await page.locator(".leaflet-marker-pane").evaluate((e) => getComputedStyle(e).filter)).toBe("none");
    await page.waitForTimeout(1200);
    const centre = async () => { const b = (await page.locator(".chumi-map-pin").boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    const before = await centre();
    await page.locator(".chumi-map-canvas").focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(500);
    const panned = await centre();
    expect(Math.hypot(panned.x - before.x, panned.y - before.y)).toBeGreaterThan(20);
    const back = page.getByRole("button", { name: text("en", "map.recentre") });
    const b = (await back.boundingBox())!;
    expect(b.width).toBeGreaterThanOrEqual(44);
    expect(b.height).toBeGreaterThanOrEqual(44);
    await back.click();
    await page.waitForTimeout(1000);
    const after = await centre();
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThanOrEqual(6);
    const pinBtn = page.locator(".chumi-map-pin-btn");
    await pinBtn.click();
    const card = page.locator(".chumi-map-card");
    await expect(card).toBeVisible();
    await expect(card.locator("img")).toBeVisible();
    await expect(card.locator('a[href^="https://www.google.com/maps/dir/"]')).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(card).toHaveCount(0);
    await expect(pinBtn).toBeFocused();
  });
});
