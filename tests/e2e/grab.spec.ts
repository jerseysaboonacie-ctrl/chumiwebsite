// D-13: checkout hands off to GrabFood. app.grab.com is stubbed in support/test.ts; nothing leaves the machine.
import { absent, add, clipboard, id, open, see, SINGLE, speak, stored, text, visibleText, type Lang } from "./support/app.ts";
import { expect, test } from "./support/test.ts";

const GRAB = "https://app.grab.com/s/TF5QDukv";
const EXPECTED: Record<Lang, string> = {
  en: "1 × ZZFIX Single (ZZFIX Level: ZZFIX Low; ZZFIX Extra: ZZFIX Extra A)",
  th: "1 × ZZFIX เดี่ยว (ZZFIX ระดับ: ZZFIX น้อย; ZZFIX เพิ่ม: ZZFIX เพิ่มเอ)",
};
const want = (lang: Lang) => `${text(lang, "grab.textHeading")}\n${EXPECTED[lang]}`;

for (const lang of ["en", "th"] as const) {
  test(`[GRAB] ${lang}: the button copies the list, opens Grab (a new tab, target=_blank), and keeps the cart`, async ({ page, world }) => {
    await clipboard(page);
    await add(page, SINGLE);
    await open(page, "/checkout");
    await speak(page, lang);
    await absent(page, "fulfilment-pickup", "fulfilment-delivery", "pay-cash", "pay-promptpay", "field-name", "field-phone", "field-address", "place-order");
    const button = await see(page, "grab-order");
    await expect(button).toHaveText(text(lang, "grab.order"));
    await expect(button).toHaveAttribute("href", GRAB);
    await expect(button).toHaveAttribute("target", "_blank");
    await expect(page.getByText(text(lang, "grab.after"))).toBeVisible();
    await button.click();
    await expect.poll(() => world.grab).toEqual([GRAB]);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(want(lang));
    await expect(page).toHaveURL(/\/checkout$/);
    await absent(page, "copy-fallback");
    await page.reload();
    expect(JSON.stringify(await stored(page, "cart"))).toContain("test-item-single");
    await speak(page, lang);
    await page.evaluate(() => navigator.clipboard.writeText("x"));
    await (await see(page, "grab-order")).click();
    await expect.poll(() => world.grab).toHaveLength(2);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(want(lang));
  });
}

test("[GRAB] when the clipboard fails, the same text is shown to copy by hand", async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("no")) }, configurable: true }); });
  await add(page, SINGLE);
  await open(page, "/checkout");
  await speak(page, "en");
  await (await see(page, "grab-order")).click();
  await expect(id(page, "copy-fallback")).toHaveValue(want("en"));
  await expect(page.getByText(text("en", "grab.copyFailed"))).toBeVisible();
});

test("[GRAB] checkout never claims the items were added, sent or moved to Grab", async ({ page }) => {
  await add(page, SINGLE);
  await open(page, "/checkout");
  await see(page, "grab-order");
  const claim = /added to|transferr|moved to|synced|sent to grab|in your (grab )?basket|เพิ่ม.*แล้ว|ย้าย.*แล้ว|โอน|ตะกร้า.*Grab/i;
  for (const lang of ["en", "th"] as const) {
    await speak(page, lang);
    for (const t of await visibleText(page)) expect(t).not.toMatch(claim);
  }
});

test.describe("closed shop that blocks orders", () => {
  test.use({ now: "2026-12-01T19:59:00+07:00" }); // one minute before closing
  test("[GRAB] a saved cart and /checkout: the notice is shown and there is no Grab button", async ({ page }) => {
    await add(page, SINGLE);
    await page.clock.fastForward(90_000);
    await open(page, "/checkout");
    await see(page, "ordering-off");
    await absent(page, "grab-order");
  });
});

test.describe("final-build style: no pickup or delivery data in the shop", () => {
  test.use({ site: { kind: "e2e", shop: { address: null, location: null, pickupEnabled: null } } });
  test("[GRAB] the button is there without an address, a pin or pickup data", async ({ page }) => {
    await add(page, SINGLE);
    await open(page, "/checkout");
    await see(page, "grab-order");
  });
});
