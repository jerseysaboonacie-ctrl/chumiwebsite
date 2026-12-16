// Stage 4 (PLAN-STAGE4): hero cup (S4-1..3), menu bands (S4-7..9), clean-up (S4-10..12). The click sound is in tests/unit/app/sound.test.ts (S4-4..6).
import { open, see, speak } from "./support/app.ts";
import { expect, type Page, test } from "./support/test.ts";

const INTRO = "[data-testid=intro]";
test.use({ site: { kind: "preview" } });

async function ready(page: Page, width: number, height = 900): Promise<void> {
  await page.setViewportSize({ width, height });
  await open(page);
  await speak(page, "en");
  await expect(page.locator(INTRO)).not.toBeAttached({ timeout: 5000 });
  await page.waitForTimeout(1200);
}
/** Relative luminance of a computed "rgb(...)" / "rgba(...)" colour, and the WCAG ratio of two. */
const PAGE_MATH = `(() => {
  const rgb = (c) => { const m = c.match(/[\\d.]+/g).map(Number); return m.slice(0, 3); };
  const lum = (c) => { const [r, g, b] = rgb(c).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  return { rgb, lum, ratio };
})()`;

test.describe("hero", () => {
  for (const width of [320, 390, 768, 1280, 1440]) test(`[S4-1] ${width} wide: the whole cup picture lies inside the hero and the viewport`, async ({ page }) => {
    await ready(page, width);
    const [img, hero, nat] = await Promise.all([
      page.locator(".hero-place img").first().boundingBox(),
      page.locator(".hero").first().boundingBox(),
      page.locator(".hero-place img").first().evaluate((i: HTMLImageElement) => i.naturalWidth),
    ]);
    expect(nat).toBeGreaterThanOrEqual(700);
    expect(img!.x).toBeGreaterThanOrEqual(-0.5);
    expect(img!.x + img!.width).toBeLessThanOrEqual(width + 0.5);
    expect(img!.x).toBeGreaterThanOrEqual(hero!.x - 0.5);
    expect(img!.x + img!.width).toBeLessThanOrEqual(hero!.x + hero!.width + 0.5);
    expect(img!.y).toBeGreaterThanOrEqual(hero!.y - 0.5);
    expect(img!.y + img!.height).toBeLessThanOrEqual(hero!.y + hero!.height + 0.5);
  });
  test("[S4-2] 4 to 8 decorative pearls inside the hero; none animates with reduced motion", async ({ page }) => {
    await ready(page, 1280);
    const n = await page.locator(".hero-pearl").count();
    expect(n).toBeGreaterThanOrEqual(4);
    expect(n).toBeLessThanOrEqual(8);
    expect(await page.locator(".hero-pearl").evaluateAll((l) => l.every((e) => !!e.closest(".hero")))).toBe(true);
    await page.emulateMedia({ reducedMotion: "reduce" });
    const names = await page.locator(".hero-pearl").evaluateAll((l) => l.map((e) => getComputedStyle(e).animationName));
    expect(names.every((x) => x === "none"), names.join()).toBe(true);
  });
  for (const width of [390, 1280]) test(`[S4-3] ${width} wide: the cup covers no hero button, and there is one h1`, async ({ page }) => {
    await ready(page, width);
    for (const b of await page.locator(".hero-cta").locator("button, a").all()) {
      const hit = await b.evaluate((e) => { const r = e.getBoundingClientRect(); const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!t && (t === e || e.contains(t)); });
      expect(hit).toBe(true);
    }
    await expect(page.locator("h1")).toHaveCount(1);
  });
});

test.describe("menu bands", () => {
  test("[S4-7] five bands with distinct colours; every title reads on its band", async ({ page }) => {
    await ready(page, 1280);
    const bands = await page.locator(".cat[data-cat]").evaluateAll((l, math) => {
      const m = eval(math) as { ratio: (a: string, b: string) => number };
      return l.map((e) => { const bg = getComputedStyle(e, "::before").backgroundColor; const fg = getComputedStyle(e.querySelector(".cat-title")!).color; return { bg, ratio: m.ratio(fg, bg) }; });
    }, PAGE_MATH);
    expect(bands).toHaveLength(5);
    expect(new Set(bands.map((b) => b.bg)).size).toBe(5);
    for (const b of bands) expect(b.ratio, b.bg).toBeGreaterThanOrEqual(4.5);
  });
  for (const width of [390, 1280]) test(`[S4-8] ${width} wide: cards keep the title's left edge, single items fill the band, no sideways scroll`, async ({ page }) => {
    await ready(page, width);
    const rows = await page.locator(".cat[data-cat]").evaluateAll((l) => l.map((e) => {
      const title = e.querySelector(".cat-title")!.getBoundingClientRect(), first = e.querySelector(".cat-cards li")!.getBoundingClientRect(), cat = e.getBoundingClientRect();
      const lis = e.querySelectorAll(".cat-cards li");
      return { cat: e.getAttribute("data-cat"), dx: first.left - title.left, single: lis.length === 1, share: lis[0]!.getBoundingClientRect().width / cat.width };
    }));
    for (const r of rows) {
      expect(Math.abs(r.dx), `${r.cat} first card vs title`).toBeLessThanOrEqual(40);
      if (r.single) expect(r.share, `${r.cat} single item`).toBeGreaterThanOrEqual(0.9);
    }
    expect(rows.some((r) => r.single)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
  test("[S4-9] every price reads on its card, and a click on Craft Tea still opens it", async ({ page }) => {
    await ready(page, 1280);
    const ratios = await page.locator(".card-price").evaluateAll((l, math) => {
      const m = eval(math) as { ratio: (a: string, b: string) => number };
      return l.map((e) => {
        let p: Element | null = e, bg = "rgba(0, 0, 0, 0)";
        while (p) { bg = getComputedStyle(p).backgroundColor; if (!/rgba\(.*, 0\)$|transparent/.test(bg)) break; p = p.parentElement; }
        return m.ratio(getComputedStyle(e).color, bg);
      });
    }, PAGE_MATH);
    expect(ratios.length).toBeGreaterThan(5);
    for (const r of ratios) expect(r).toBeGreaterThanOrEqual(4.5);
    const card = await see(page, "menu-item-craft-tea");
    await card.scrollIntoViewIfNeeded();
    await card.click();
    await expect(page).toHaveURL(/\/item\/craft-tea$/);
  });
});

test.describe("clean-up", () => {
  test("[S4-10] at 1280 the six strip cards fill the strip", async ({ page }) => {
    await ready(page, 1280);
    const { span, strip, n } = await page.locator(".strip").evaluate((s) => {
      const cards = [...s.querySelectorAll(".strip-card")].map((c) => c.getBoundingClientRect());
      return { n: cards.length, span: Math.max(...cards.map((c) => c.right)) - Math.min(...cards.map((c) => c.left)), strip: s.getBoundingClientRect().width };
    });
    expect(n).toBe(6);
    expect(span / strip).toBeGreaterThanOrEqual(0.95);
  });
  test("[S4-11] at 390 the two store photos sit side by side", async ({ page }) => {
    await ready(page, 390);
    const imgs = page.locator(".store-photos img");
    await imgs.first().scrollIntoViewIfNeeded();
    const [a, b] = await Promise.all([imgs.nth(0).boundingBox(), imgs.nth(1).boundingBox()]);
    expect(Math.abs(a!.y - b!.y)).toBeLessThanOrEqual(2);
    expect(a!.width).toBeGreaterThanOrEqual(150);
    expect(b!.width).toBeGreaterThanOrEqual(150);
  });
  test("[S4-12] at 1280 the club form is as wide as the stamp card ", async ({ page }) => {
    await ready(page, 1280);
    const [input, card] = await Promise.all([page.locator(".club-form .input").first().boundingBox(), page.locator(".club-card").boundingBox()]);
    expect(Math.abs(input!.width - card!.width)).toBeLessThanOrEqual(2);
  });
});
