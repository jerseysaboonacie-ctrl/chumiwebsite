// The preview build (real scripts, real draft menu, every shop fact unknown): G-06, LP-04, IM-03, B-09.
// Expected names and prices come from the golden table, never from src/content.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Menu, MenuItem, OptionGroup } from "../../src/contracts/index.ts";
import { fold, goldenFruits, goldenItems, goldenOptions, goldenSweetness, goldenTeas, goldenToppings, printedNames } from "../golden/golden.ts";
import { ROOT } from "../support/copy.ts";
import { absent, id, open, opt, optionText, see, shows, speak, tap, usable } from "./support/app.ts";
import { expect, type Page, test } from "./support/test.ts";

const menu = JSON.parse(readFileSync(join(ROOT, "src/content/menu.json"), "utf8")) as Menu;
const itemNamed = (n: string): MenuItem => { const i = menu.items.find((x) => fold(x.name.en) === fold(n)); if (!i) throw new Error(`golden mismatch: menu.json has no ${n}`); return i; };
const groupWith = (names: readonly string[]): OptionGroup => { const g = menu.optionGroups.find((x) => names.every((n) => x.options.some((o) => fold(o.label.en) === fold(n)))); if (!g) throw new Error(`golden mismatch: menu.json has no group with ${names[0]}`); return g; };
const optionId = (g: OptionGroup, n: string) => opt(g.id, g.options.find((o) => fold(o.label.en) === fold(n))!.id);
/** Whole baht only: every printed price is whole. */
const baht = (satang: number) => { if (satang % 100) throw new Error("golden prices are whole baht"); return `฿${satang / 100}`; };
const DRAFT = { kind: "preview" } as const;
const ROUTES = () => ["/", `/item/${itemNamed(goldenItems[0]!.name).id}`, "/cart", "/checkout", "/find-us", "/privacy", "/no/such/page"];
test.use({ site: DRAFT });

test.describe("G-06 the real menu on screen", () => {
  for (const g of goldenItems) test(`[G-06] ${g.name}: name and price on the menu page are the printed ones`, async ({ page }) => {
    await open(page);
    await speak(page, "en");
    const card = await see(page, `menu-item-${itemNamed(g.name).id}`), t = (await card.innerText()).replace(/\s+/g, " ");
    expect(fold(t)).toContain(fold(g.name));
    const allowed = g.variants.map((v) => v.priceSatang).filter((p) => p !== null).map(baht);
    expect((t.match(/฿[\d,.]+/g) ?? []).filter((p) => !allowed.includes(p))).toEqual([]);
    if (allowed.length) expect(t).toContain(allowed[0]!.replace(/\d+/, String(Math.min(...allowed.map((a) => Number(a.slice(1)))))));
  });
  test("[G-06] there is no other item on the menu page", async ({ page }) => {
    await open(page);
    await speak(page, "en");
    await see(page, `menu-item-${itemNamed(goldenItems[0]!.name).id}`);
    await expect(page.locator('[data-testid^="menu-item-"]')).toHaveCount(goldenItems.length);
  });
  for (const g of goldenItems) test(`[G-06] ${g.name}: every option and amount on its page is the printed one`, async ({ page }) => {
    await open(page, `/item/${itemNamed(g.name).id}`);
    await speak(page, "en");
    await see(page, optionId(groupWith(goldenSweetness.map((s) => s.name)), "50%"));
    for (const o of await page.locator('[data-testid^="option-"]').all()) {
      const t = await optionText(o);
      // The longest matching name, so that "Pudding" is not taken for another topping.
      const hit = goldenOptions.filter((x) => fold(t).includes(fold(x.name))).sort((a, b) => b.name.length - a.name.length)[0];
      expect(hit, `"${t}" is a printed option`).toBeTruthy();
      expect((t.match(/฿[\d,.]+/g) ?? []).filter((p) => p !== baht(hit!.deltaSatang))).toEqual([]);
      if (hit!.deltaSatang > 0) expect(t).toContain(baht(hit!.deltaSatang));
    }
  });
  test("[G-06] Craft Tea shows each taste and no benefit, in both languages", async ({ page }) => {
    await open(page, `/item/${itemNamed(printedNames.craft).id}`);
    await speak(page, "en");
    for (const t of goldenTeas) expect(await optionText(await see(page, optionId(groupWith(goldenTeas.map((x) => x.name)), t.name)))).toMatch(new RegExp(t.taste, "i"));
    const en = (await page.locator("body").innerText());
    expect(en).not.toMatch(/\bbenefit|\bdigest|\bstress|\benergy|\bmetaboli|\bhealth/i);
    for (const t of goldenTeas) expect(fold(en)).not.toContain(fold(t.benefit));
    await speak(page, "th");
    expect(await page.locator("body").innerText()).not.toMatch(/ประโยชน์|สรรพคุณ|ย่อยอาหาร|เครียด|พลังงาน|เผาผลาญ|สุขภาพ/);
  });
  test("[G-06] Lychee Tea says ask the shop, has no price, one picture, and cannot be added", async ({ page }) => {
    const lychee = itemNamed(printedNames.lychee).id;
    await open(page);
    await speak(page, "en");
    const card = await see(page, `menu-item-${lychee}`);
    await expect(card).toContainText(/ask the shop/i);
    await expect(card).not.toContainText("฿");
    await expect(card.locator("img")).toHaveCount(1);
    await expect(page.locator(`a.strip-card[href$="/item/${lychee}"] img`).first()).toBeVisible();
    await expect(page.locator(".strip .card-none")).toHaveCount(0);
    await open(page, `/item/${lychee}`);
    await expect(page.locator("body")).toContainText(/ask the shop/i);
    expect(await usable(id(page, "add-to-cart"))).toBe(false);
  });
  test("[G-06] oat milk is offered nowhere, and pudding is only a topping", async ({ page }) => {
    for (const g of goldenItems) { await open(page, `/item/${itemNamed(g.name).id}`); await speak(page, "en"); await see(page, optionId(groupWith(goldenToppings.map((t) => t.name)), "PUDDING")); expect(await page.locator("body").innerText()).not.toMatch(/oat milk/i); }
  });
});

test.describe("LP-04 the live price on the real menu, with ordering off", () => {
  test.use({ site: { kind: "preview", shop: { name: null } } });
  test.setTimeout(60_000);
  for (const g of goldenItems) for (const v of g.variants) if (v.priceSatang !== null) test(`[LP-04] ${g.name}${v.label ? ` / ${v.label}` : ""}: the price with each add-on is the golden price`, async ({ page }) => {
    const item = itemNamed(g.name), price = v.priceSatang!;
    await open(page, "/");
    await see(page, "ordering-off");
    await open(page, `/item/${item.id}`);
    await speak(page, "en");
    if (v.label) await tap(page, `variant-${item.variants.find((x) => x.label && fold(x.label.en) === fold(v.label!))!.id}`);
    await shows(page, "item-price", baht(price));
    if (g.name === printedNames.craft) for (const t of goldenTeas) { await tap(page, optionId(groupWith(goldenTeas.map((x) => x.name)), t.name)); await shows(page, "item-price", baht(price)); }
    if (g.name === printedNames.fruit) for (const f of goldenFruits) { await tap(page, optionId(groupWith(goldenFruits.map((x) => x.name)), f.name)); await shows(page, "item-price", baht(price)); }
    for (const s of goldenSweetness) { await tap(page, optionId(groupWith(goldenSweetness.map((x) => x.name)), s.name)); await shows(page, "item-price", baht(price)); }
    const tops = groupWith(goldenToppings.map((t) => t.name));
    let sum = price;
    for (const t of goldenToppings) { await tap(page, optionId(tops, t.name)); await shows(page, "item-price", baht(price + t.deltaSatang)); await tap(page, optionId(tops, t.name)); await shows(page, "item-price", baht(price)); }
    for (const t of goldenToppings) { await tap(page, optionId(tops, t.name)); sum += t.deltaSatang; }
    await shows(page, "item-price", baht(sum));
    await expect(id(page, "add-to-cart")).toBeDisabled();
  });
});

test.describe("IM-03 pictures", () => {
  test("[IM-03] every picture has alt=\"\", is loaded, and the note about toppings is visible", async ({ page }) => {
    for (const lang of ["th", "en"] as const) {
      await open(page);
      await speak(page, lang);
      await see(page, "item-picture");
      const imgs = page.locator("img");
      expect(await imgs.count()).toBeGreaterThan(5);
      for (const i of await imgs.all()) { if (!(await i.isVisible())) continue; await i.scrollIntoViewIfNeeded(); await expect(i).toHaveAttribute("alt", ""); await expect.poll(() => i.evaluate((e) => (e as HTMLImageElement).naturalWidth)).toBeGreaterThan(40); }
      await expect(page.getByText(lang === "en" ? /picture.*topping|photo.*topping/i : /(ภาพ|รูป).*(ท็อปปิ้ง|ท้อปปิ้ง|เครื่องเคียง|ไข่มุก)/).first()).toBeVisible();
    }
  });
  test("[IM-03] a picture that cannot be loaded shows no broken image", async ({ page, world }) => {
    world.errorsExpected = true;
    await open(page);
    await see(page, "item-picture");
    await page.route("**/*.png", (r) => r.fulfill({ status: 404, body: "" }));
    await page.reload();
    await see(page, "lang-switch");
    await expect(page.locator("[data-testid=intro]")).not.toBeAttached({ timeout: 4500 });
    await page.waitForTimeout(800);
    expect(await page.locator("img").evaluateAll((all) => all.filter((e) => e.getClientRects().length > 0 && (e as HTMLImageElement).complete && (e as HTMLImageElement).naturalWidth === 0).map((e) => e.outerHTML))).toEqual([]);
  });
});

for (const [kind, name] of [["preview", "preview"], ["final", "final"]] as const) test.describe(`E-15 ${name}`, () => {
  test.use({ site: { kind } });
  for (const lang of ["th", "en"] as const) test(`[E-15] ${name}, ${lang}: every fact is unset and nothing is invented on any route`, async ({ page, world }) => {
    test.setTimeout(60_000);
    for (const r of ROUTES()) {
      await open(page, r);
      await speak(page, lang);
      await absent(page, "qr", "qr-save", "pay-promptpay", "fulfilment-delivery", "stamps", "use-reward", "shop-map", "directions-link");
      expect(await page.locator('a[href^="mailto:"], a[href*="facebook"], a[href*="instagram"], a[href^="tel:"], a[href*="line.me"], a[href*="lin.ee"]').count()).toBe(0);
      const t = (await page.locator("body").innerText()).replace(/\s+/g, " ");
      expect(t).not.toMatch(/\b(review|rating|stars?\b|popular|favou?rite|award)/i);
      expect(t).not.toMatch(/รีวิว|คะแนน/);
      expect(t).not.toMatch(/\b(open now|closed now)\b|เปิดอยู่|ปิดอยู่|เปิดแล้ว/i);
    }
    await open(page, "/find-us");
    const s = await (await see(page, "open-state")).innerText();
    expect(s).toMatch(lang === "en" ? /[A-Za-z]{3}/ : /[ก-๛]{3}/);
    expect(s).not.toMatch(/\d/);
    expect(world.tiles).toEqual([]);
    expect(world.line).toEqual([]);
  });
});
// CONTRACTS 3.3 Placeholders: tiles configured, location unknown. ZZFIX may not be in a production build, so the address is another .invalid one.
const TILES = { map: { urlTemplate: "https://tiles.invalid/t/{z}/{x}/{y}.png", attribution: [{ label: "Sample tiles", url: "https://tiles.invalid/copyright" }], minZoom: 3, maxZoom: 19 } };
test.describe("E-10 tiles without a location, preview", () => {
  test.use({ site: { kind: "preview", shop: TILES } });
  test("[E-10] preview: no map, no tile, no directions, location coming soon", async ({ page, world }) => {
    await open(page, "/find-us");
    await speak(page, "en");
    // CONTRACTS 0.15 d: no map without a location, in any build: a "coming soon" panel, no Leaflet, no tile.
    await expect(page.locator("body")).toContainText(/location coming soon/i);
    await absent(page, "shop-map", "directions-link");
    await expect(page.locator(".leaflet-container")).toHaveCount(0);
    expect(await page.locator('a[href*="google.com/maps"]').count()).toBe(0);
    expect(world.tiles).toEqual([]);
  });
});
test.describe("E-10 tiles without a location, final", () => {
  test.use({ site: { kind: "final", shop: TILES } });
  test("[E-10] final: no map at all", async ({ page, world }) => {
    await open(page, "/find-us");
    await see(page, "open-state");
    await absent(page, "shop-map", "directions-link");
    await expect(page.locator(".leaflet-container")).toHaveCount(0);
    expect(world.tiles).toEqual([]);
  });
});

const banner = async (page: Page) => {
  const b = await see(page, "preview-banner"), t = await b.innerText();
  expect(t).toMatch(/[ก-๛]{3}/);
  expect(t).toMatch(/preview/i);
  return b;
};
test.describe("B-09 the preview banner", () => {
  for (const i of [0, 1, 2, 3, 4, 5, 6]) test(`[B-09] preview, route ${i + 1} of 7: in Thai and English together, after a language switch too, and it cannot be dismissed`, async ({ page }) => {
    await open(page, ROUTES()[i]!);
    const b = await banner(page), before = await b.innerText();
    await expect(b.locator("button, a, input, summary, [role=button], [onclick]")).toHaveCount(0);
    await b.click({ force: true });
    await page.keyboard.press("Escape");
    expect(await (await banner(page)).innerText()).toBe(before);
    await speak(page, "en");
    expect(await (await banner(page)).innerText()).toBe(before);
    await page.reload();
    await banner(page);
  });
  test.describe("approved menu", () => {
    test.use({ site: { kind: "preview", menu: { ownerApprovedOn: "2026-01-02" } } });
    test("[B-09] preview: the banner is there even when the menu is approved", async ({ page }) => { await open(page); await banner(page); await see(page, `menu-item-${itemNamed("ASSAM MILK TEA").id}`); });
  });
});
