// One-off: cuts the Assam cup out of source/store/classics-poster.png into src/app/assets/hero-cup.webp (PLAN-STAGE4 1a).
// Run: node tools/cut-hero-cup.mjs [--debug <dir>]. No network: the poster is loaded as a data URL into the installed Chromium.
import { chromium } from "playwright";
import { readFileSync, writeFileSync } from "node:fs";

const dbg = process.argv.includes("--debug") ? process.argv[process.argv.indexOf("--debug") + 1] : null;
const poster = readFileSync(new URL("../source/store/classics-poster.png", import.meta.url));
const P = JSON.parse(readFileSync(new URL("./cut-hero-cup.json", import.meta.url), "utf8"));
const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent("<body></body>");
const res = await page.evaluate(async ({ url, P, debug }) => {
  const img = new Image(); img.src = url; await img.decode();
  const [X0, Y0, W, H] = P.crop;
  const src = document.createElement("canvas"); src.width = img.width; src.height = img.height;
  const sx = src.getContext("2d", { willReadFrequently: true }); sx.drawImage(img, 0, 0);
  const px = sx.getImageData(X0, Y0, W, H).data;
  const luma = (x, y) => { const i = ((y - Y0) * W + (x - X0)) * 4; return 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]; };
  // Skyline of the pearl dome: first y with >= 4 consecutive dark px, median-smoothed over 7 columns.
  const [dx0, dx1, dy0, dy1] = P.dome;
  const sky = [];
  for (let x = dx0; x <= dx1; x++) {
    let run = 0, hit = dy1;
    for (let y = dy0; y <= dy1; y++) { run = luma(x, y) < P.luma ? run + 1 : 0; if (run >= 4) { hit = y - 3; break; } }
    sky.push(hit >= dy1 ? Math.round(P.rim.cy + Math.tan((P.rim.rot * Math.PI) / 180) * (x - P.rim.cx)) : hit);
  }
  const sm = sky.map((_, i) => { const w = []; for (let k = -3; k <= 3; k++) w.push(sky[Math.min(sky.length - 1, Math.max(0, i + k))]); return w.sort((a, b) => a - b)[3]; });
  const rimY = (x) => P.rim.cy + Math.tan((P.rim.rot * Math.PI) / 180) * (x - P.rim.cx);
  const shape = (ctx, ox, oy, fill) => {
    ctx.fillStyle = fill; ctx.strokeStyle = fill;
    ctx.beginPath(); ctx.ellipse(P.rim.cx - ox, P.rim.cy - oy, P.rim.rx, P.rim.ry, (P.rim.rot * Math.PI) / 180, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); P.body.forEach(([x, y], i) => (i ? ctx.lineTo(x - ox, y - oy) : ctx.moveTo(x - ox, y - oy))); ctx.closePath(); ctx.fill();
    ctx.beginPath(); sm.forEach((y, i) => (i ? ctx.lineTo(dx0 + i - ox, y - oy) : ctx.moveTo(dx0 + i - ox, y - oy)));
    for (let x = dx1; x >= dx0; x--) ctx.lineTo(x - ox, rimY(x) - oy);
    ctx.closePath(); ctx.fill();
  };
  const mk = document.createElement("canvas"); mk.width = W; mk.height = H;
  const mx = mk.getContext("2d", { willReadFrequently: true }); mx.filter = "blur(1.5px)"; shape(mx, X0, Y0, "#fff");
  const m = mx.getImageData(0, 0, W, H).data;
  // The hand-drawn right edge runs inside the cup: past it, up to P.grow px further out, keep the pixels whose colour is the cup's
  // (milk tea has green >= blue; the pink poster and its white glow have green < blue).
  const wk = document.createElement("canvas"); wk.width = W; wk.height = H;
  const wx = wk.getContext("2d", { willReadFrequently: true });
  const half = P.body.length / 2;
  wx.fillStyle = "#fff"; wx.beginPath(); P.body.forEach(([x, y], i) => { const gx = i >= 1 && i < half + 2 ? x + P.grow : x; if (i) wx.lineTo(gx - X0, y - Y0); else wx.moveTo(gx - X0, y - Y0); }); wx.closePath(); wx.fill();
  const wm = wx.getImageData(0, 0, W, H).data;
  const keyed = document.createElement("canvas"); keyed.width = W; keyed.height = H;
  const kx = keyed.getContext("2d", { willReadFrequently: true });
  const kd = kx.createImageData(W, H);
  for (let i = 0; i < W * H; i++) {
    const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2];
    const cup = g - b > 7 || 0.299 * r + 0.587 * g + 0.114 * b < P.luma;
    kd.data[i * 4 + 3] = Math.max(m[i * 4 + 3], wm[i * 4 + 3] > 127 && cup ? 255 : 0);
  }
  kx.putImageData(kd, 0, 0);
  const sm2 = document.createElement("canvas"); sm2.width = W; sm2.height = H;
  const s2 = sm2.getContext("2d", { willReadFrequently: true }); s2.filter = "blur(1.2px)"; s2.drawImage(keyed, 0, 0);
  m.set(s2.getImageData(0, 0, W, H).data);
  const out = document.createElement("canvas"); out.width = W; out.height = H;
  const ox = out.getContext("2d", { willReadFrequently: true });
  const id = ox.createImageData(W, H);
  const ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < W * H; i++) {
    const y = Math.floor(i / W) + Y0;
    const fade = 1 - ss(P.fade[0], P.fade[1], y);
    id.data[i * 4] = px[i * 4]; id.data[i * 4 + 1] = px[i * 4 + 1]; id.data[i * 4 + 2] = px[i * 4 + 2];
    id.data[i * 4 + 3] = Math.round(m[i * 4 + 3] * fade);
  }
  ox.putImageData(id, 0, 0);
  const files = { webp: out.toDataURL("image/webp", P.quality).split(",")[1] };
  if (debug) {
    const d = document.createElement("canvas"); d.width = img.width; d.height = img.height;
    const dc = d.getContext("2d"); dc.drawImage(img, 0, 0); dc.lineWidth = 3;
    shape(dc, 0, 0, "rgba(255,0,0,0)"); // path only; outline below
    dc.strokeStyle = "red"; dc.beginPath(); dc.ellipse(P.rim.cx, P.rim.cy, P.rim.rx, P.rim.ry, (P.rim.rot * Math.PI) / 180, 0, Math.PI * 2); dc.stroke();
    dc.beginPath(); P.body.forEach(([x, y], i) => (i ? dc.lineTo(x, y) : dc.moveTo(x, y))); dc.closePath(); dc.stroke();
    dc.strokeStyle = "yellow"; dc.beginPath(); sm.forEach((y, i) => (i ? dc.lineTo(dx0 + i, y) : dc.moveTo(dx0 + i, y))); dc.stroke();
    const crop = document.createElement("canvas"); crop.width = W; crop.height = H; crop.getContext("2d").drawImage(d, X0, Y0, W, H, 0, 0, W, H);
    files.outline = crop.toDataURL("image/png").split(",")[1];
    for (const [name, col] of [["pink", "#d5106f"], ["dark", "#24100a"], ["light", "#fff8f3"]]) {
      const c = document.createElement("canvas"); c.width = W; c.height = H; const cx = c.getContext("2d");
      cx.fillStyle = col; cx.fillRect(0, 0, W, H); cx.drawImage(out, 0, 0); files[name] = c.toDataURL("image/png").split(",")[1];
    }
  }
  return files;
}, { url: "data:image/png;base64," + poster.toString("base64"), P, debug: !!dbg });
writeFileSync(new URL("../src/app/assets/hero-cup.webp", import.meta.url), Buffer.from(res.webp, "base64"));
if (dbg) for (const k of ["outline", "pink", "dark", "light"]) writeFileSync(`${dbg}/cut-${k}.png`, Buffer.from(res[k], "base64"));
await browser.close();
console.log("hero-cup.webp", Math.round(Buffer.from(res.webp, "base64").length / 1024) + " kB");
