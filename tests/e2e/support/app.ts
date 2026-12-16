import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Locator, type Page } from "@playwright/test";
import { ROOT } from "../../support/copy.ts";

export type Lang = "th" | "en";
export const id = (page: Page | Locator, testId: string): Locator => page.getByTestId(testId);
/** Loads a path and checks that the app mounted. What is missing after this is missing from the app, not from the harness. */
export async function open(page: Page, path = "/"): Promise<void> {
  const r = await page.goto(path);
  expect(r?.status()).toBe(200);
  await expect(id(page, "app-root"), "harness: app-root").toBeAttached();
}
/** Asserts that a test id is on screen; used before every action so that a missing one fails by name, not by a timeout. */
export async function see(page: Page | Locator, testId: string, timeout?: number): Promise<Locator> {
  const l = id(page, testId).first();
  await expect(l, `test id "${testId}" missing while app-root is there`).toBeVisible({ timeout });
  return l;
}
export async function tap(page: Page | Locator, testId: string): Promise<void> { await (await see(page, testId)).click({ timeout: 5000 }); }
export async function fill(page: Page | Locator, testId: string, text: string): Promise<void> {
  const l = await see(page, testId);
  if (await l.evaluate((e) => e.tagName === "SELECT")) await l.selectOption(text);
  else await l.fill(text, { timeout: 5000 });
  await l.press("Tab");
}
/** Call after a positive assertion on the same page. */
export const absent = (page: Page | Locator, ...testIds: string[]) => Promise.all(testIds.map((t) => expect(id(page, t), `"${t}" must not be there`).toHaveCount(0)));
/** `฿45` but not `฿455`, `฿45.50` or `1,045 บาท`. */
export const money = (text: string): RegExp => new RegExp(`(?<![\\d.,])${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\d]|[.,]\\d)`);
export async function shows(page: Page | Locator, testId: string, text: string): Promise<void> { await expect(await see(page, testId), `${testId} shows ${text}`).toContainText(money(text)); }

const strings = (lang: Lang) => JSON.parse(readFileSync(join(ROOT, `src/content/strings.${lang}.json`), "utf8")) as Record<string, string>;
export const text = (lang: Lang, key: string): string => { const v = strings(lang)[key]; if (v === undefined) throw new Error(`strings.${lang}.json has no ${key}`); return v; };
/** The longest piece of a text without placeholders: something that must be on screen when the text is. */
export const literal = (lang: Lang, key: string): string => text(lang, key).split(/\{[^}]*\}/).map((p) => p.trim()).sort((a, b) => b.length - a.length)[0]!;
/** Present and enabled. Never waits for an element that is not there. */
export const usable = async (l: Locator): Promise<boolean> => (await l.count()) > 0 && l.first().isEnabled();
/** An option's own text: its label or row when the test id is on the control itself. */
export const optionText = (l: Locator): Promise<string> => l.first().evaluate((e) => ((e.closest("label, li") ?? e).textContent ?? "").replace(/\s+/g, " "));
export const keys = (): string[] => Object.keys(strings("en"));

export const langOf = (page: Page) => page.locator("html").getAttribute("lang");
/** The default language is Thai. The switch is a control that changes to the other language when tapped. */
export async function speak(page: Page, lang: Lang): Promise<void> {
  const l = await see(page, "lang-switch");
  if ((await langOf(page)) === lang) return;
  if (await l.evaluate((e) => e.tagName === "SELECT")) await l.selectOption(lang); else await l.click();
  await expect(page.locator("html")).toHaveAttribute("lang", lang);
}

export interface Choice { item: string; variant?: string; options?: [string, string][]; qty?: number }
export const opt = (group: string, option: string) => `option-${group}-${option}`;
export const LOW: [string, string] = ["test-group-level", "test-level-low"];
export const HIGH: [string, string] = ["test-group-level", "test-level-high"];
export const A: [string, string] = ["test-group-extra", "test-extra-a"];
export const B: [string, string] = ["test-group-extra", "test-extra-b"];
/** ZZFIX Single 45, low, extra A: 55 baht. */
export const SINGLE: Choice = { item: "test-item-single", options: [LOW, A] };
/** ZZFIX Plain 25.50 x 4 = 102 baht, above the delivery minimum of 100. */
export const PLAIN4: Choice = { item: "test-item-plain", qty: 4 };
export async function choose(page: Page, c: Choice): Promise<void> {
  if (c.variant) await tap(page, `variant-${c.variant}`);
  for (const [g, o] of c.options ?? []) await tap(page, opt(g, o));
  if (c.qty) await fill(page, "qty", String(c.qty));
}
export async function add(page: Page, c: Choice): Promise<void> {
  await open(page, `/item/${c.item}`);
  await choose(page, c);
  await tap(page, "add-to-cart");
  await expect.poll(async () => JSON.stringify(await stored(page, "cart")), { message: "the cart is saved" }).toContain(c.item);
}
/** The parsed `data` of one stored value, or null. */
export async function stored(page: Page, what: "cart" | "orders" | "loyalty", kind = "test"): Promise<unknown> {
  const raw = await page.evaluate((k) => localStorage.getItem(k), `chumi:${what}:${kind}`);
  try { return raw === null ? null : (JSON.parse(raw) as { data: unknown }).data; } catch { return null; }
}
/** Puts values in storage before the app starts, on every load of this origin until `once` has been used up. */
export const plant = (page: Page, values: Record<string, string>) => page.addInitScript((v) => {
  if (sessionStorage.getItem("planted")) return;
  sessionStorage.setItem("planted", "1");
  for (const [k, x] of Object.entries(v)) localStorage.setItem(k, x);
}, values);
export const clipboard = (page: Page) => page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
/** Every visible text and named attribute outside marked user and owner copy. */
export const visibleText = (page: Page, skip = "[data-user-content], [data-owner-copy], [data-testid=lang-switch], [data-testid=preview-banner]") => page.evaluate((sel) => {
  const out: string[] = [document.title];
  const walk = (e: Element): void => {
    if (e.matches(sel) || ["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE"].includes(e.tagName)) return;
    for (const a of ["aria-label", "title", "placeholder", "alt", "aria-description", "aria-roledescription", "aria-valuetext"]) { const v = e.getAttribute(a); if (v) out.push(v); }
    for (const n of e.childNodes) if (n.nodeType === 3 && n.textContent!.trim()) out.push(n.textContent!.trim()); else if (n.nodeType === 1) walk(n as Element);
  };
  walk(document.body);
  return out;
}, skip);
export const ROUTES = ["/", "/item/test-item-single", "/cart", "/checkout", "/find-us", "/privacy", "/no/such/page", "/item/no-such-item"];
