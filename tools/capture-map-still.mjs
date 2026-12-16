// One-off: saves the OSM tiles around the shop as src/app/assets/map-still.jpg (CONTRACTS 0.18 c). Run: node tools/capture-map-still.mjs
import { chromium } from "playwright";
import { readFileSync } from "node:fs";

const shop = JSON.parse(readFileSync(new URL("../src/content/shop.json", import.meta.url), "utf8"));
const { lat, lng } = { lat: 13.8877101, lng: 100.52237 };
const template = shop.map.urlTemplate;
const Z = 16, W = 1600, H = 1000, T = 256, COLS = 4, ROWS = 3;
const n = 2 ** Z;
const fx = ((lng + 180) / 360) * n;
const r = (lat * Math.PI) / 180;
const fy = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n;
const cx = Math.floor(fx), cy = Math.floor(fy);
// Pixel position of the shop inside the centre tile, then every tile is placed so the shop sits at (W/2, H/2).
const ox = W / 2 - (fx - cx) * T, oy = H / 2 - (fy - cy) * T;
const tiles = [];
for (let dx = -COLS; dx <= COLS; dx++) for (let dy = -ROWS; dy <= ROWS; dy++) {
  const url = template.replace("{z}", String(Z)).replace("{x}", String(cx + dx)).replace("{y}", String(cy + dy));
  tiles.push(`<img src="${url}" style="position:absolute;left:${ox + dx * T}px;top:${oy + dy * T}px;width:${T}px;height:${T}px" referrerpolicy="strict-origin-when-cross-origin">`);
}
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H } });
await page.route("**/*", (route) => route.continue({ headers: { ...route.request().headers(), referer: "https://chumi.example/" } }));
await page.setContent(`<body style="margin:0;overflow:hidden;position:relative;width:${W}px;height:${H}px;background:#ddd">${tiles.join("")}</body>`);
await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 60000 });
await page.screenshot({ path: new URL("../src/app/assets/map-still.jpg", import.meta.url).pathname, type: "jpeg", quality: 76 });
await browser.close();
console.log("saved", W, H, "z" + Z);
