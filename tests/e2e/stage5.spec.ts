// Stage 5 (PLAN-STAGE5): the long intro (S5-1..3) and the scroll-ins (S5-4..6).
import { open, speak, text } from "./support/app.ts";
import { expect, type Page, test } from "./support/test.ts";

const INTRO = "[data-testid=intro]";
test.use({ site: { kind: "preview" } });

async function afterIntro(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page);
  await expect(page.locator(INTRO)).not.toBeAttached({ timeout: 5000 });
  await page.waitForTimeout(1200);
}

test.describe("intro", () => {
  test("[S5-1] the intro is slower but capped, then one h1", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const t0 = Date.now();
    await open(page);
    await expect(page.locator(INTRO)).toBeAttached();
    await page.waitForTimeout(2000);
    await expect(page.locator(INTRO)).toBeAttached();
    await expect(page.locator(INTRO)).not.toBeAttached({ timeout: 3000 });
    const d = Date.now() - t0;
    expect(d).toBeGreaterThanOrEqual(2800);
    expect(d).toBeLessThanOrEqual(4600); // t0 is before page load; the app cap is 3600 ms after mount
    await expect(page.locator("h1:visible")).toHaveCount(1);
  });
  test("[S5-2] a key press skips the intro at once", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await open(page);
    await expect(page.locator(INTRO)).toBeAttached();
    await page.waitForTimeout(1200);
    await page.keyboard.press("Shift");
    await expect(page.locator(INTRO)).not.toBeAttached({ timeout: 400 });
    expect(await page.evaluate(() => document.documentElement.hasAttribute("data-intro"))).toBe(false);
    expect(await page.locator(".hero-place").first().evaluate((e) => getComputedStyle(e).animationPlayState)).toBe("running");
  });
  test("[S5-3] the intro moves only allowed properties and ends by 3600 ms", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await open(page);
    await expect(page.locator(INTRO)).toBeAttached();
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => {
      const ok = new Set(["transform", "opacity", "clipPath", "filter", "offset", "easing", "composite", "computedOffset"]);
      const bad = new Set<string>(); let late = 0, n = 0;
      for (const a of document.getAnimations()) {
        const t = (a.effect as KeyframeEffect | null)?.target ?? null;
        if (!t || !t.closest(".intro")) continue;
        n++;
        for (const k of (a.effect as KeyframeEffect).getKeyframes()) for (const p of Object.keys(k)) if (!ok.has(p)) bad.add(p);
        const ct = a.effect!.getComputedTiming();
        if (Number.isFinite(ct.endTime as number) && (ct.endTime as number) > 3600) late++;
      }
      return { n, bad: [...bad], late };
    });
    expect(r.n).toBeGreaterThan(5);
    expect(r.bad).toEqual([]);
    expect(r.late).toBe(0);
  });
});

test.describe("scroll-ins", () => {
  test("[S5-4] a scroll reveal plays and lands", async ({ page }) => {
    await afterIntro(page);
    await speak(page, "en");
    const card = page.locator(".cat-cards > li").first();
    // the first card below the fold
    const li = page.locator(".cat-cards > li").filter({ has: page.locator("xpath=.") });
    const idx = await li.evaluateAll((l) => l.findIndex((e) => e.getBoundingClientRect().top > innerHeight));
    expect(idx).toBeGreaterThanOrEqual(0);
    const target = li.nth(idx);
    await expect(target).toHaveAttribute("data-reveal-state", "wait");
    expect(await target.evaluate((e) => getComputedStyle(e).opacity)).toBe("0");
    await target.scrollIntoViewIfNeeded();
    await expect(target).toHaveAttribute("data-reveal-state", "done", { timeout: 1600 });
    const s = await target.evaluate((e) => ({ o: getComputedStyle(e).opacity, t: getComputedStyle(e).transform }));
    expect(s).toEqual({ o: "1", t: "none" });
    void card;
    const h2 = page.locator("[data-section=menu] h2").first();
    expect(await h2.locator(".rv-w").count()).toBeGreaterThan(0);
    await expect(page.getByRole("heading", { level: 2, name: text("en", "menu.heading") })).toBeVisible();
    const photo = page.locator(".rv-photo").first();
    await photo.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1600);
    const p = await photo.evaluate((e) => ({ c: getComputedStyle(e).clipPath, t: getComputedStyle(e.querySelector("img")!).transform }));
    expect(p.c === "none" || /^inset\(0(px|%)/.test(p.c), p.c).toBe(true);
    expect(p.t).toBe("none");
  });
  test("[S5-5a] without IntersectionObserver everything is visible", async ({ page }) => {
    await page.addInitScript(() => { delete (window as unknown as Record<string, unknown>).IntersectionObserver; });
    await afterIntro(page);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(300);
    expect(await page.locator("[data-reveal-state=wait]").count()).toBe(0);
    const hidden = await page.locator("[data-reveal]").evaluateAll((l) => l.filter((e) => getComputedStyle(e).opacity !== "1").length);
    expect(hidden).toBe(0);
  });
  test.describe("reduced motion", () => {
    test.use({ contextOptions: { reducedMotion: "reduce", serviceWorkers: "block" } });
    test("[S5-5b] no intro, no transform on reveals", async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await open(page);
      await expect(page.locator(INTRO)).toHaveCount(0);
      const card = page.locator(".cat-cards > li").last();
      await card.scrollIntoViewIfNeeded();
      for (let i = 0; i < 5; i++) {
        expect(await card.evaluate((e) => getComputedStyle(e).transform)).toBe("none");
        await page.waitForTimeout(40);
      }
      const ts = await page.locator(".rv-w > span").evaluateAll((l) => l.map((e) => getComputedStyle(e).transform));
      expect(ts.length).toBeGreaterThan(0);
      expect(ts.every((t) => t === "none")).toBe(true);
    });
    test("[S5-6b] no parallax", async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await open(page);
      await page.evaluate(() => window.scrollTo(0, 400));
      await page.waitForTimeout(300);
      expect(await page.locator(".hero-stage").first().evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).m42)).toBe(0);
    });
  });
  test("[S5-6a] native scroll, parallax present", async ({ page }) => {
    await afterIntro(page);
    const y0 = await page.evaluate(() => scrollY);
    await page.mouse.move(640, 450);
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => scrollY) - y0).toBeGreaterThanOrEqual(560);
    await page.evaluate(() => window.scrollTo(0, 400));
    await page.waitForTimeout(300);
    expect(await page.locator(".hero-stage").first().evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).m42)).toBeGreaterThan(0);
  });
});
