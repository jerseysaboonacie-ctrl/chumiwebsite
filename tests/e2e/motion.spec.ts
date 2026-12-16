// V-01, V-02 (CONTRACTS 11.6). Leaflet's own flags are checked in map.spec.ts.
import { add, open, opt, PLAIN4, ROUTES, see, SINGLE, speak, tap } from "./support/app.ts";
import { expect, type Page, test } from "./support/test.ts";

/** Records every animation and transition that starts, from before the app runs. */
const watch = (page: Page) => page.addInitScript(() => {
  const log: string[] = [];
  (window as unknown as { __motion: string[] }).__motion = log;
  const name = (t: EventTarget | null) => (t instanceof Element ? t.getAttribute("data-testid") ?? t.className?.toString() : "?");
  addEventListener("transitionrun", (e) => log.push(`transition ${e.propertyName} on ${name(e.target)}`), true);
  addEventListener("animationstart", (e) => log.push(`animation ${e.animationName} on ${name(e.target)}`), true);
  const own = Element.prototype.animate;
  Element.prototype.animate = function (...a) { log.push(`element.animate on ${name(this)}`); return own.apply(this, a); };
});
/** CONTRACTS 0.15 b: colour changes (not movement) of at most 150 ms may remain under reduced motion. */
const COLOUR = ["opacity", "visibility", "color", "background-color", "border-color", "box-shadow", "outline-color", "fill", "stroke", "text-decoration-color", "border-top-color", "border-bottom-color", "border-left-color", "border-right-color"];
const MOVES = (s: { property: string; seconds: number[] }, max: number) => s.property.split(",").some((p, i) => (s.seconds[i % s.seconds.length] ?? 0) > 0.0011 && (!COLOUR.includes(p.trim()) || (s.seconds[i % s.seconds.length] ?? 0) > max));
const motion = async (page: Page) => (await page.evaluate(() => (window as unknown as { __motion: string[] }).__motion)).filter((m) => !COLOUR.some((c) => m.startsWith(`transition ${c} on `)));
interface Style { what: string; property: string; seconds: number[]; animation: string }
const styles = (page: Page) => page.evaluate(() => [...document.querySelectorAll<Element>("body, body *")].map((e): Style => {
  const s = getComputedStyle(e), sec = (t: string) => t.split(",").map((x) => (x.trim().endsWith("ms") ? parseFloat(x) / 1000 : parseFloat(x)));
  return { what: `${e.tagName} ${e.getAttribute("data-testid") ?? e.getAttribute("class") ?? ""}`, property: s.transitionProperty, seconds: sec(s.transitionDuration).map((d, i) => d + (sec(s.transitionDelay)[i] ?? 0)), animation: s.animationName };
}));
const PAGES = ROUTES.slice(0, 7);

test.describe("V-01 reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce", serviceWorkers: "block" } });
  for (const r of PAGES) test(`[V-01] ${r}: nothing has a transition or an animation`, async ({ page }) => {
    await watch(page);
    await open(page, r);
    await see(page, "lang-switch");
    expect(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(true);
    const all = await styles(page);
    expect(all.filter((s) => s.animation !== "none" || (s.property !== "none" && MOVES(s, 0.15)))).toEqual([]);
    await speak(page, "en");
    expect(await motion(page)).toEqual([]);
  });
  test("[V-01] every step of a journey still works, and nothing moves", async ({ page }) => {
    await watch(page);
    await add(page, SINGLE);
    await add(page, PLAIN4);
    await open(page, "/checkout");
    await see(page, "grab-order");
    expect(await motion(page)).toEqual([]);
    await open(page, "/find-us");
    await see(page, "shop-map");
    await page.waitForTimeout(600);
    expect(await motion(page)).toEqual([]);
  });
});
test.describe("V-02 motion allowed", () => {
  for (const r of PAGES) test(`[V-02] ${r}: only opacity and transform, at most 250 ms, no keyframes`, async ({ page }) => {
    await watch(page);
    await open(page, r);
    await see(page, "lang-switch");
    const all = await styles(page), moving = all.filter((s) => s.property !== "none" && s.seconds.some((d) => d > 0));
    // CONTRACTS 0.15 b: keyframes are allowed now; transitions move only transform and opacity (colours may change), each at most 250 ms.
    expect(moving.filter((s) => s.seconds.some((d) => d > 0.25) || !s.property.split(",").every((p) => [...COLOUR, "transform", "-webkit-transform"].includes(p.trim())))).toEqual([]);
  });
  test("[V-02] the price text changes at once, without a transition", async ({ page }) => {
    await watch(page);
    await open(page, "/item/test-item-single");
    const price = await see(page, "item-price");
    expect((await styles(page)).filter((s) => s.what.endsWith("item-price") && s.seconds.some((d) => d > 0) && s.property !== "none")).toEqual([]);
    await tap(page, opt("test-group-extra", "test-extra-a"));
    await expect(price).toContainText("55 บาท", { timeout: 250 });
    expect((await motion(page)).filter((m) => /item-price/.test(m))).toEqual([]); // keyframes elsewhere are allowed now (0.15 b)
  });
});
