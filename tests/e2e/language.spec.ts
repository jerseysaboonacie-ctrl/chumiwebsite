// I-04, I-05: every route and state in both languages. Fixture content.
import { add, keys, langOf, open, PLAIN4, plant, ROUTES, see, SINGLE, speak, tap, visibleText } from "./support/app.ts";
import { expect, type Page, test } from "./support/test.ts";

/** The Thai block from the first letter on, without the baht sign: CONTRACTS 1 asks for "฿1,234" in English. */
const THAI = /[\u0e01-\u0e3e\u0e40-\u0e5b]/;
test("[I-04] (control) the baht sign alone is not Thai text; every other Thai character is", () => {
  for (const ok of ["฿45", "฿1,234", "฿60.50", "+฿10", "ZZFIX Single ฿45", "A-Z 0-9 · – “x”"]) expect(THAI.test(ok), ok).toBe(false);
  for (const bad of ["45 บาท", "ๆ", "๑", "ฯ", "ะ", "ิ", "ู", "เ", "่", "์", "ๅ", "๛", "฿45 บาท", "Total ก", "฿๔๕"]) expect(THAI.test(bad), bad).toBe(true);
  for (let c = 0x0e01; c <= 0x0e5b; c++) expect(THAI.test(String.fromCharCode(c)), `U+0${c.toString(16)}`).toBe(c !== 0x0e3f);
});
async function clean(page: Page, lang: "th" | "en"): Promise<void> {
  await speak(page, lang);
  const texts = await visibleText(page), dotted = keys().filter((k) => k.includes("."));
  expect(dotted.length).toBeGreaterThan(20);
  const own = await visibleText(page, "[data-none]");
  expect(own.join(" ").length).toBeGreaterThan(10);
  expect(own.filter((t) => dotted.some((k) => new RegExp(`(?<![\\w.])${k.replaceAll(".", "\\.")}(?![\\w.])`).test(t))), "raw key").toEqual([]);
  expect(own.filter((t) => /\bundefined\b|\bnull\b|\[object|\bNaN\b|\{[a-zA-Z]+\}/.test(t)), "leaked value").toEqual([]);
  if (lang === "en") expect(texts.filter((t) => THAI.test(t)), "Thai in English mode").toEqual([]);
  else expect(texts.some((t) => THAI.test(t))).toBe(true);
}
for (const lang of ["th", "en"] as const) test.describe(lang, () => {
  for (const r of ROUTES) test(`[I-04] ${lang} ${r}`, async ({ page }) => { await open(page, r); await clean(page, lang); });
  test(`[I-04] ${lang} cart and checkout with lines`, async ({ page }) => {
    await add(page, SINGLE);
    await add(page, { ...PLAIN4, qty: 2 });
    await open(page, "/cart");
    await clean(page, lang);
    await open(page, "/checkout");
    await see(page, "grab-order");
    await clean(page, lang);
  });
  test(`[I-04] ${lang} clearing data`, async ({ page }) => {
    await add(page, PLAIN4);
    await open(page, "/privacy");
    await tap(page, "clear-data");
    await see(page, "clear-confirm");
    await clean(page, lang);
  });
  test(`[I-04] ${lang} storage notice and a changed price`, async ({ page }) => {
    await plant(page, { "chumi:orders:test": "{broken" });
    await add(page, { item: "test-item-plain" });
    await page.evaluate(() => localStorage.setItem("chumi:cart:test", localStorage.getItem("chumi:cart:test")!.replace('"seenUnitSatang":2550', '"seenUnitSatang":2000')));
    await open(page, "/cart");
    await see(page, "storage-notice");
    await see(page, "price-changed");
    await clean(page, lang);
  });
  test.describe("closed", () => {
    test.use({ now: "2026-12-06T12:00:05+07:00" });
    test(`[I-04] ${lang} closed shop`, async ({ page }) => { await open(page); await see(page, "ordering-off"); await clean(page, lang); await open(page, "/find-us"); await clean(page, lang); });
  });
  test.describe("unset", () => {
    test.use({ site: { kind: "e2e", shop: { hours: null, lineAccountId: null, promptPay: null, map: null, phone: null, "delivery.fee": null } } });
    test(`[I-04] ${lang} unknown facts`, async ({ page }) => { for (const r of ["/", "/find-us", "/privacy"]) { await open(page, r); await clean(page, lang); } await add(page, SINGLE); await open(page, "/checkout"); await see(page, "grab-order"); await clean(page, lang); });
  });
});
test("[I-04] menu names follow the language; English names are allowed in Thai mode only as printed names", async ({ page }) => {
  await open(page);
  const card = await see(page, "menu-item-test-item-single");
  await expect(card).toContainText("ZZFIX เดี่ยว");
  await speak(page, "en");
  await expect(card).toContainText("ZZFIX Single");
  await expect(card).not.toContainText("เดี่ยว");
});

test("[I-05] html lang and title change with the switch", async ({ page }) => {
  await open(page);
  await see(page, "lang-switch");
  expect(await langOf(page)).toBe("th");
  const th = await page.title();
  await speak(page, "en");
  const en = await page.title();
  expect(en).not.toBe("");
  expect(en).not.toMatch(THAI);
  expect(th).toMatch(THAI);
  await speak(page, "th");
  expect(await page.title()).toBe(th);
});
test("[I-05] the choice survives a reload and a direct load of another route", async ({ page }) => {
  await open(page);
  await speak(page, "en");
  await page.reload();
  await see(page, "lang-switch");
  expect(await langOf(page)).toBe("en");
  await open(page, "/privacy");
  await see(page, "lang-switch");
  expect(await langOf(page)).toBe("en");
});
for (const bad of ['{"v":1,"data":"de"}', "x", '{"v":9,"data":"en"}']) test(`[I-05] a stored language ${bad} falls back to Thai`, async ({ page }) => {
  await plant(page, { "chumi:lang:test": bad });
  await open(page);
  await see(page, "lang-switch");
  expect(await langOf(page)).toBe("th");
});
test.describe("English browser", () => {
  test.use({ locale: "en-US" });
  test("[I-05] without a saved choice the language is Thai, whatever the browser says", async ({ page }) => { await open(page); await see(page, "lang-switch"); expect(await langOf(page)).toBe("th"); });
});
test("[I-05] the switch is on every route", async ({ page }) => { for (const r of ROUTES) { await open(page, r); await see(page, "lang-switch"); } });
