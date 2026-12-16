// dist/ from the real build script, with the draft menu: B-09 (the final half), B-10, IM-02 (the dist half), E-16 (no 404.html).
// The shop facts are made up in the test, so that only the draft menu and the other build's data stand between the customer and an order.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Menu } from "../../src/contracts/index.ts";
import { fold, goldenItems, goldenSweetness } from "../golden/golden.ts";
import { ROOT } from "../support/copy.ts";
import { absent, open, opt, see, speak, tap } from "./support/app.ts";
import { siteFor, type SiteSpec } from "./support/site.ts";
import { expect, type Page, test } from "./support/test.ts";

const menu = JSON.parse(readFileSync(join(ROOT, "src/content/menu.json"), "utf8")) as Menu;
const PAY = { target: "000000000000000", accountName: "Sample Payee", verified: { on: "2026-01-02", target: "000000000000000", accountName: "Sample Payee" } };
// An address, a point in the open sea and an account that does not exist. Everything that a final build needs, except an approved menu.
const FACTS = { address: { th: "ที่อยู่ตัวอย่าง", en: "Sample address" }, location: { lat: 1, lng: 1 }, orderingWhenClosed: "allow", lineAccountId: "@sample-none", promptPay: PAY, pickupEnabled: true, privacy: { contact: "Sample contact", noticeApprovedOn: "2026-01-02" } };
const FINAL: SiteSpec = { kind: "final", shop: FACTS }, PREVIEW: SiteSpec = { kind: "preview", shop: FACTS };
const itemId = () => { const i = menu.items.find((x) => fold(x.name.en) === fold("ASSAM MILK TEA")); if (!i) throw new Error("golden mismatch: menu.json has no ASSAM MILK TEA"); return i; };
const ROUTES = () => ["/", `/item/${itemId().id}`, "/cart", "/checkout", "/find-us", "/privacy", "/no/such/page"];
const sweet = menu.optionGroups.find((g) => goldenSweetness.every((s) => g.options.some((o) => fold(o.label.en) === fold(s.name))))!;
const fifty = opt(sweet.id, sweet.options.find((o) => fold(o.label.en) === "50%")!.id);
const THAI_OR_BAHT = /฿\s?\d|\d\s?บาท/;

/** Fills a cart in the preview build, reaches the Grab button, and returns what that left in storage. */
async function previewOrder(page: Page): Promise<{ storage: Record<string, string> }> {
  const { origin } = await siteFor(PREVIEW);
  const choose = async () => { await open(page, `${origin}/item/${itemId().id}`); await tap(page, fifty); await tap(page, "add-to-cart"); };
  await page.context().route((u) => u.origin === origin, (r) => r.continue());
  await choose();
  await open(page, `${origin}/checkout`);
  await see(page, "grab-order");
  await page.waitForTimeout(200);
  return { storage: await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)!]))) };
}
const noOrder = async (page: Page) => {
  await absent(page, "add-to-cart", "grab-order", "copy-fallback");
  expect(await page.locator('a[href*="line.me"]').count()).toBe(0);
  expect((await page.locator("body").innerText())).not.toMatch(THAI_OR_BAHT);
};
test.use({ site: FINAL });

for (const i of [0, 1, 2, 3, 4, 5, 6]) test(`[B-10] final, route ${i + 1} of 7: no price, no order controls, in both languages`, async ({ page }) => {
  await open(page, ROUTES()[i]!);
  for (const lang of ["th", "en"] as const) { await speak(page, lang); await noOrder(page); await absent(page, "preview-banner"); }
});
for (const lang of ["th", "en"] as const) test(`[B-10] final, ${lang}: the menu page says "menu coming soon" and shows no item`, async ({ page }) => {
  await open(page);
  await speak(page, lang);
  const t = await (await see(page, "menu-coming-soon")).innerText();
  expect(t).toMatch(lang === "en" ? /coming soon/i : /เร็ว|กำลังจะ/);
  await expect(page.locator('[data-testid^="menu-item-"], [data-testid^="variant-"], [data-testid^="option-"], [data-testid="item-picture"]')).toHaveCount(0);
  for (const g of goldenItems) if (g.name !== "FRUIT TEA") expect(fold(await page.locator("body").innerText())).not.toContain(fold(g.name));
});
for (const how of ["as the preview left it", "moved to the final keys", "moved and relabelled as final"] as const) test(`[B-10] final with a planted cart, ${how}: no Grab button, no order controls`, async ({ page, context, built }) => {
  test.setTimeout(60_000);
  const { storage } = await previewOrder(page);
  expect(Object.keys(storage).sort()).toEqual(expect.arrayContaining(["chumi:cart:preview"]));
  const planted = Object.fromEntries(Object.entries(storage).flatMap(([k, v]): [string, string][] => (how === "as the preview left it" ? [[k, v]] : [[k, v], [k.replace(/:preview$/, ":final"), how.includes("relabelled") ? v.replaceAll('"build":"preview"', '"build":"final"') : v]])));
  const p = await context.newPage();
  await p.addInitScript((s) => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, planted);
  for (const r of ROUTES()) {
    await open(p, `${built.origin}${r}`);
    await see(p, "lang-switch");
    await absent(p, "add-to-cart", "grab-order", "pay-promptpay");
    expect(await p.locator('a[href*="line.me"]').count()).toBe(0);
  }
});
test.describe("B-10 preview", () => {
  test.use({ site: PREVIEW });
  test("[B-10] the same content in the preview build reaches the Grab button", async ({ page }) => { test.setTimeout(60_000); await previewOrder(page); });
});
test.describe("B-10 control", () => {
  test.use({ site: { kind: "final", shop: { orderingWhenClosed: "allow", privacy: FACTS.privacy }, menu: { ownerApprovedOn: "2026-01-02" } } });
  test("[B-10] (control) the same final build with an approved menu, and no address, pin or pickup data, reaches the Grab button, without any preview mark", async ({ page }) => {
    await open(page, `/item/${itemId().id}`);
    await tap(page, fifty);
    await tap(page, "add-to-cart");
    await open(page, "/checkout");
    await see(page, "grab-order");
    await absent(page, "preview-banner");
  });
});

const files = (d: string) => readdirSync(d, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name));
/** A build of an app that is not there yet must not pass a test about what is absent. */
const appInside = (all: string[]) => expect(all.some((f) => readFileSync(f).includes("menu-coming-soon")), 'test id "menu-coming-soon" missing from the built files').toBe(true);
test("[B-09] final: the preview-banner test id is in no file of dist/, and the rest of the app is", ({ built }) => {
  const all = files(built.folder!);
  appInside(all);
  expect(all.filter((f) => readFileSync(f).includes("preview-banner"))).toEqual([]);
});
for (const kind of ["final", "preview"] as const) test.describe(`${kind} files`, () => {
  test.use({ site: kind === "final" ? FINAL : PREVIEW });
  test(`[S3-2] the lychee picture is in the ${kind} output`, ({ built }) => {
    const all = files(built.folder!), source = readFileSync(join(ROOT, "source/drinks/lychee-creamer.png"));
    appInside(all);
    expect(all.filter((f) => f.endsWith(".png")).length).toBeGreaterThan(5);
    expect(all.filter((f) => f.endsWith(".png") && readFileSync(f).equals(source))).toHaveLength(1);
  });
  test(`[E-16] no 404.html and no source map in the ${kind} output`, ({ built }) => {
    const all = files(built.folder!);
    appInside(all);
    expect(all.some((f) => f.endsWith("index.html"))).toBe(true);
    expect(all.filter((f) => /404\.html$|\.map$/.test(f))).toEqual([]);
  });
});
