import { expect, type Locator, type Page } from "@playwright/test";

export const PHONES: [number, number][] = [[320, 568], [360, 640], [375, 667], [390, 844], [412, 915], [667, 375], [844, 390]];
export interface P { x: number; y: number }
/** Real touches through the browser's own input pipeline, so that scrolling and pinching are decided by the browser. */
export async function touch(page: Page, fingers: { from: P; to: P }[], steps = 12, pace = 16, hold = 60): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const at = (t: number) => fingers.map((f, id) => ({ x: f.from.x + (f.to.x - f.from.x) * t, y: f.from.y + (f.to.y - f.from.y) * t, id, radiusX: 4, radiusY: 4, force: 1 }));
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(0) });
  for (let i = 1; i <= steps; i++) { await page.waitForTimeout(pace); await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(i / steps) }); }
  await page.waitForTimeout(hold);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}
export const drag = (page: Page, from: P, dx: number, dy: number) => touch(page, [{ from, to: { x: from.x + dx, y: from.y + dy } }]);
export const pinch = (page: Page, c: P, from: number, to: number) => touch(page, [{ from: { x: c.x - from, y: c.y }, to: { x: c.x - to, y: c.y } }, { from: { x: c.x + from, y: c.y }, to: { x: c.x + to, y: c.y } }]);
export const container = (page: Page | Locator) => page.locator(".leaflet-container");
export const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY));
export async function boxOf(l: Locator): Promise<{ x: number; y: number; width: number; height: number }> { const b = await l.boundingBox(); expect(b, "the map has a box").not.toBeNull(); return b!; }
export const middle = (b: { x: number; y: number; width: number; height: number }): P => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
/** Centres the map in the viewport, so that there is page above and below it. */
export async function centreMap(page: Page): Promise<{ x: number; y: number; width: number; height: number }> {
  await container(page).first().evaluate((e) => { const r = e.getBoundingClientRect(); window.scrollTo(0, window.scrollY + r.top + r.height / 2 - window.innerHeight / 2); });
  await page.waitForTimeout(100);
  return boxOf(container(page).first());
}
export interface View { lat: number; lng: number; zoom: number }
/** Centre and zoom from where the tile pictures are: no access to the map object. Fixture tile URLs are .../{z}/{x}/{y}.png. */
export const viewFromTiles = (page: Page): Promise<View> => page.evaluate(() => {
  const box = document.querySelector(".leaflet-container")!.getBoundingClientRect();
  const all = [...document.querySelectorAll<HTMLImageElement>(".leaflet-container img.leaflet-tile")].map((i) => ({ m: /\/(\d+)\/(-?\d+)\/(-?\d+)\.png/.exec(i.src)!, r: i.getBoundingClientRect() })).filter((t) => t.m && t.r.width > 0);
  if (!all.length) throw new Error("no tile on the map");
  const zoom = Math.max(...all.map((t) => Number(t.m[1]))), { m, r } = all.find((t) => Number(t.m[1]) === zoom)!;
  const n = 2 ** zoom, x = (Number(m[2]) + (box.x + box.width / 2 - r.x) / r.width) / n, y = (Number(m[3]) + (box.y + box.height / 2 - r.y) / r.height) / n;
  return { lat: (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI, lng: x * 360 - 180, zoom };
});
