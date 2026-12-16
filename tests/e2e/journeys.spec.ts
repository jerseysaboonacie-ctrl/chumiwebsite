// E-03, E-07 builder, E-09, E-13, E-14, E-18: the menu and the cart, on fixture content. Ordering itself is on Grab (grab.spec.ts).
import { absent, add, fill, HIGH, id, langOf, literal, LOW, open, opt, see, shows, SINGLE, speak, tap } from "./support/app.ts";
import { expect, type Page, test } from "./support/test.ts";

const toGrab = async (page: Page) => { await open(page, "/checkout"); await see(page, "grab-order"); };

test.describe("E-03 closed", () => {
  test.use({ now: "2026-12-06T12:00:05+07:00" }); // a Sunday; next opening Monday 10:00
  test("[E-03] closed shop: the menu shows, ordering is off with the reason and the next opening", async ({ page }) => {
    await open(page);
    await see(page, "menu-item-test-item-single");
    const off = await see(page, "ordering-off");
    await expect(off).toContainText(literal("th", "checkout.off.closed"));
    await expect(off).toContainText("10:00");
    await open(page, "/item/test-item-single");
    await tap(page, opt(...LOW));
    await shows(page, "item-price", "45 บาท");
    await expect(id(page, "add-to-cart")).toBeDisabled();
  });
  test.describe("allow", () => {
    test.use({ site: { kind: "e2e", shop: { orderingWhenClosed: "allow" } } });
    test("[E-03] closed, but the setting allows orders", async ({ page }) => { await add(page, SINGLE); await absent(page, "ordering-off"); await toGrab(page); });
  });
  test.describe("null", () => {
    test.use({ site: { kind: "e2e", shop: { orderingWhenClosed: null } } });
    test("[E-03] closed and the setting is unknown: treated as block", async ({ page }) => { await open(page); await see(page, "menu-item-test-item-single"); await see(page, "ordering-off"); });
  });
});
test.describe("E-03 closing while the page is open", () => {
  test.use({ now: "2026-12-01T19:59:00+07:00" });
  test("[E-03] at the closing instant ordering goes off without a reload", async ({ page }) => {
    await add(page, SINGLE);
    await open(page);
    await see(page, "menu-item-test-item-single");
    await absent(page, "ordering-off");
    await page.clock.fastForward(90_000);
    await see(page, "ordering-off");
  });
});

test("[E-07] language switch on the builder keeps the choices, the price, the route and the scroll", async ({ page }) => {
  await open(page, "/item/test-item-sizes");
  await tap(page, "variant-test-var-l");
  await tap(page, opt(...HIGH));
  await tap(page, opt("test-group-extra", "test-extra-b"));
  await fill(page, "qty", "2");
  await shows(page, "item-price", "157.50 บาท");
  await speak(page, "en");
  await shows(page, "item-price", "฿157.50");
  await expect(page).toHaveURL(/\/item\/test-item-sizes$/);
  await expect(id(page, "qty")).toHaveValue("2");
  await speak(page, "th");
  await shows(page, "item-price", "157.50 บาท");
});
test.describe("E-09 hours unset", () => {
  test.use({ site: { kind: "e2e", shop: { hours: null } } });
  for (const now of ["2026-12-01T12:00:05+07:00", "2026-12-06T03:00:05+07:00"]) test.describe(now, () => {
    test.use({ now });
    test(`[E-09] ${now}: no open or closed claim, ordering works`, async ({ page }) => {
      await open(page, "/find-us");
      await speak(page, "en");
      const t = (await (await see(page, "open-state")).innerText()).toLowerCase();
      expect(t).toMatch(/unknown|not (yet )?(set|available|given|known)|coming soon|do not have/);
      expect(t).not.toMatch(/\b(open now|we are open|is open|closed|opens at|closes at)\b|\d{1,2}:\d\d/);
      await add(page, SINGLE);
      await absent(page, "ordering-off");
      await toGrab(page);
      expect(await langOf(page)).toBe("en");
    });
  });
});

for (const timezoneId of ["America/Los_Angeles", "Asia/Bangkok", "Pacific/Kiritimati"]) test.describe(`E-13 ${timezoneId}`, () => {
  test.use({ timezoneId });
  for (const [now, off] of [["2026-12-01T09:58:00+07:00", true], ["2026-12-01T10:00:00+07:00", false], ["2026-12-06T01:30:05+07:00", false], ["2026-12-06T02:00:00+07:00", true]] as const) test.describe(now, () => {
    test.use({ now });
    test(`[E-13] ${timezoneId}, ${now}: ${off ? "closed" : "open"}`, async ({ page }) => {
      await open(page);
      await see(page, "menu-item-test-item-single");
      if (off) { await see(page, "ordering-off"); return; }
      await absent(page, "ordering-off");
      await add(page, SINGLE);
    });
  });
});

const editStored = (page: Parameters<typeof open>[0], what: string, from: RegExp, to: string) => page.evaluate(([k, f, t]) => {
  const before = localStorage.getItem(k!)!, after = before.replace(new RegExp(f!, "g"), t!);
  if (after === before) throw new Error(`nothing to edit in ${before}`);
  localStorage.setItem(k!, after);
}, [`chumi:${what}:test`, from.source, to]);
test("[E-14] an edited seen price never changes the total", async ({ page }) => {
  await add(page, SINGLE);
  await editStored(page, "cart", /"seenUnitSatang":5500/, '"seenUnitSatang":100');
  await open(page, "/cart");
  await see(page, "price-changed");
  await tap(page, "accept-prices");
  await shows(page, "cart-subtotal", "55 บาท");
  await toGrab(page);
});
for (const [name, seen, old] of [["up", 4000, "40 บาท"], ["down", 6000, "60 บาท"]] as const) test(`[E-18] the price went ${name} since carting: old and new are shown, checkout is blocked until accepted`, async ({ page }) => {
  await add(page, { item: "test-item-single", options: [LOW] });
  await editStored(page, "cart", /"seenUnitSatang":4500/, `"seenUnitSatang":${seen}`);
  await open(page, "/checkout");
  await see(page, "lang-switch");
  await absent(page, "grab-order");
  await open(page, "/cart");
  await shows(page, "price-changed", old);
  await shows(page, "price-changed", "45 บาท");
  await tap(page, "accept-prices");
  await absent(page, "price-changed");
  await shows(page, "cart-subtotal", "45 บาท");
  await toGrab(page);
});
test("[E-18] removing the changed line unblocks checkout", async ({ page }) => {
  await add(page, { item: "test-item-single", options: [LOW] });
  await add(page, { item: "test-item-plain" });
  await editStored(page, "cart", /"seenUnitSatang":4500/, '"seenUnitSatang":4000');
  await open(page, "/cart");
  await see(page, "price-changed");
  const line = page.locator('[data-testid^="cart-line-"]').filter({ hasText: "ZZFIX เดี่ยว" });
  await line.getByTestId("qty").fill("0");
  await line.getByTestId("qty").press("Tab");
  await absent(page, "price-changed");
  await shows(page, "cart-subtotal", "25.50 บาท");
  await toGrab(page);
});
test("[E-18] an item that no longer exists blocks checkout until it is removed", async ({ page }) => {
  await add(page, { item: "test-item-plain" });
  await add(page, { item: "test-item-single", options: [LOW] });
  await editStored(page, "cart", /"itemId":"test-item-plain"/, '"itemId":"test-item-gone"');
  await open(page, "/cart");
  await see(page, "cart-subtotal");
  await open(page, "/checkout");
  await see(page, "lang-switch");
  await absent(page, "grab-order");
  await open(page, "/cart");
  await tap(page, "accept-prices");
  await shows(page, "cart-subtotal", "45 บาท");
  await toGrab(page);
});
