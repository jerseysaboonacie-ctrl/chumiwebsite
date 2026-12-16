// LP-01 to LP-03 on fixture content. Every price here is written by hand from tests/fixtures/content/menu.json. (LP-04: preview.spec.ts)
import { absent, HIGH, LOW, fill, id, literal, open, opt, see, shows, speak, tap, usable } from "./support/app.ts";
import { expect, type Page, test } from "./support/test.ts";

const item = async (page: Page, name: string) => { await open(page, "/"); await tap(page, `menu-item-${name}`); await expect(page).toHaveURL(new RegExp(`/item/${name}$`)); await see(page, "item-price"); };
const price = (page: Page, t: string) => shows(page, "item-price", t);
const opened = (page: Page) => page.evaluate(() => { (window as unknown as { mark?: number }).mark = 1; });
const notReloaded = async (page: Page) => expect(await page.evaluate(() => (window as unknown as { mark?: number }).mark)).toBe(1);

test("[LP-01] one variant: base price, then each option and the quantity change it at once", async ({ page }) => {
  await item(page, "test-item-single");
  await opened(page);
  await price(page, "45 บาท");
  await tap(page, opt(...LOW)); await price(page, "45 บาท");
  await tap(page, opt(...HIGH)); await price(page, "48 บาท");
  await tap(page, opt("test-group-extra", "test-extra-a")); await price(page, "58 บาท");
  await tap(page, opt("test-group-extra", "test-extra-b")); await price(page, "73.50 บาท");
  await fill(page, "qty", "3"); await price(page, "220.50 บาท");
  await tap(page, opt("test-group-extra", "test-extra-a")); await price(page, "190.50 บาท");
  await tap(page, opt("test-group-extra", "test-extra-zero")); await price(page, "190.50 บาท");
  await fill(page, "qty", "1"); await price(page, "63.50 บาท");
  await fill(page, "qty", "99"); await price(page, "6,286.50 บาท");
  await notReloaded(page);
});
test("[LP-01] variants: each one changes the price", async ({ page }) => {
  await item(page, "test-item-sizes");
  await opened(page);
  for (const [v, t] of [["s", "40 บาท"], ["m", "50 บาท"], ["l", "60.25 บาท"], ["s", "40 บาท"]] as const) { await tap(page, `variant-test-var-${v}`); await price(page, t); }
  await tap(page, "variant-test-var-l");
  await tap(page, opt("test-group-swap", "test-swap-one")); await price(page, "80.25 บาท");
  await fill(page, "qty", "2"); await price(page, "160.50 บาท");
  await tap(page, opt(...HIGH)); await price(page, "166.50 บาท");
  await notReloaded(page);
});
test("[LP-01] in English the price is in the other format", async ({ page }) => {
  await item(page, "test-item-single");
  await speak(page, "en");
  await price(page, "฿45");
  await tap(page, opt("test-group-extra", "test-extra-b")); await price(page, "฿60.50");
  await fill(page, "qty", "20"); await price(page, "฿1,210");
});
test("[LP-01] an item with several variants has none chosen at first", async ({ page }) => {
  await item(page, "test-item-sizes");
  for (const v of ["s", "m", "l"]) { const l = await see(page, `variant-test-var-${v}`); expect(await l.evaluate((e) => !!e.querySelector("input:checked") || (e as HTMLInputElement).checked === true || e.getAttribute("aria-checked") === "true" || e.getAttribute("aria-pressed") === "true")).toBe(false); }
  await expect(id(page, "add-to-cart")).toBeDisabled();
});
test("[LP-01] unavailable and unpriced things stay visible and cannot be chosen", async ({ page }) => {
  await item(page, "test-item-sizes");
  await tap(page, "variant-test-var-m"); await price(page, "50 บาท");
  for (const t of ["variant-test-var-off", "variant-test-var-null", opt("test-group-extra", "test-extra-off"), opt("test-group-extra", "test-extra-null")]) {
    await see(page, t);
    await id(page, t).click({ force: true });
    await price(page, "50 บาท");
  }
});
for (const n of ["off", "null", "dead"]) test(`[LP-01] item test-item-${n} is shown on the menu, marked, and cannot be added`, async ({ page }) => {
  await open(page);
  const card = await see(page, `menu-item-test-item-${n}`);
  expect(await card.evaluate((e) => !!e.querySelector('[data-testid="item-unavailable"]') || !!e.closest("li,article,section")?.querySelector('[data-testid="item-unavailable"]'))).toBe(true);
  await open(page, `/item/test-item-${n}`);
  await see(page, "item-unavailable");
  expect(await usable(id(page, "add-to-cart"))).toBe(false);
});
test("[LP-01] a quantity outside 1 to 99 is never added", async ({ page }) => {
  await item(page, "test-item-plain");
  await price(page, "25.50 บาท");
  for (const q of ["0", "100", "-1"]) { await fill(page, "qty", q); if (await usable(id(page, "add-to-cart"))) { await expect(id(page, "qty"), `${q} was put back into range`).not.toHaveValue(q); } }
});

for (const lang of ["th", "en"] as const) test(`[LP-02] ${lang}: a missing required choice keeps the price so far, blocks adding and names the group`, async ({ page }) => {
  await item(page, "test-item-two");
  await speak(page, lang);
  const p = (b: string) => price(page, lang === "th" ? `${b} บาท` : `฿${b}`);
  await p("30");
  const button = await see(page, "add-to-cart"), [level, two] = lang === "th" ? ["ZZFIX ระดับ", "ZZFIX เลือกสอง"] : ["ZZFIX Level", "ZZFIX Two"];
  await expect(button).toBeDisabled();
  for (const g of [level, two]) await expect(page.getByText(g).first()).toBeVisible();
  await expect(page.getByText(literal(lang, "item.error.too_few")).first()).toBeVisible();
  await tap(page, opt("test-group-two", "test-two-a")); await p("35");
  await expect(button).toBeDisabled();
  await tap(page, opt("test-group-two", "test-two-b")); await p("42");
  await expect(button).toBeDisabled();
  await tap(page, opt(...LOW)); await p("42");
  await expect(button).toBeEnabled();
  await button.click();
  await tap(page, "cart-link");
  await shows(page, "cart-subtotal", lang === "th" ? "42 บาท" : "฿42");
});
test("[LP-02] one more than the maximum cannot be added", async ({ page }) => {
  await item(page, "test-item-single");
  await tap(page, opt(...LOW));
  for (const o of ["test-extra-a", "test-extra-b"]) await tap(page, opt("test-group-extra", o));
  await price(page, "70.50 บาท");
  await id(page, opt("test-group-extra", "test-extra-zero")).click({ force: true });
  const kept = await id(page, "item-price").textContent();
  expect((await id(page, "add-to-cart").isDisabled()) || /70\.50/.test(kept ?? "")).toBe(true);
});

test("[LP-03] changing the variant drops options that no longer apply; the cart line equals the price shown", async ({ page }) => {
  await item(page, "test-item-sizes");
  await tap(page, "variant-test-var-l");
  await tap(page, opt(...LOW));
  await tap(page, opt("test-group-extra", "test-extra-b"));
  await tap(page, opt("test-group-swap", "test-swap-one")); await price(page, "95.75 บาท");
  await fill(page, "qty", "2"); await price(page, "191.50 บาท");
  await tap(page, "variant-test-var-s"); await price(page, "111 บาท");
  await absent(page, opt("test-group-swap", "test-swap-one"));
  await tap(page, "variant-test-var-m"); await price(page, "131 บาท");
  await tap(page, "variant-test-var-s"); await price(page, "111 บาท");
  await tap(page, "add-to-cart");
  await tap(page, "cart-link");
  const line = page.locator('[data-testid^="cart-line-"]');
  await expect(line).toHaveCount(1);
  await expect(line).toContainText("111 บาท");
  await expect(line).not.toContainText("ZZFIX เปลี่ยน");
  await shows(page, "cart-subtotal", "111 บาท");
  await line.getByTestId("qty").fill("3");
  await line.getByTestId("qty").press("Tab");
  await shows(page, "cart-subtotal", "166.50 บาท");
});
