// The production files, read as data and loosely typed: the tests decide what is right, not the types.
import type { Bilingual, Menu, MenuItem, OptionGroup } from "../../../src/contracts/index.ts";
import menuJson from "../../../src/content/menu.json";
import en from "../../../src/content/strings.en.json";
import th from "../../../src/content/strings.th.json";
import { expect } from "vitest";
import { fold } from "../../golden/golden.ts";

export const menu = menuJson as unknown as Menu;
export const strings = { th: th as Record<string, string>, en: en as Record<string, string> };
/** Every test that looks for something absent calls this first, so that an empty menu cannot pass. */
export const notEmpty = () => { expect(menu.items.length, "golden mismatch: the menu is empty").toBeGreaterThan(0); expect(menu.optionGroups.length).toBeGreaterThan(0); };
export const itemNamed = (name: string): MenuItem => {
  const hits = menu.items.filter((i) => fold(i.name.en) === fold(name));
  expect(hits.length, `golden mismatch: items named ${name}`).toBe(1);
  return hits[0]!;
};
/** The group that holds exactly these options, in any order. */
export const groupWith = (names: readonly string[]): OptionGroup => {
  const key = (xs: readonly string[]) => xs.map(fold).sort().join("|");
  const hits = menu.optionGroups.filter((g) => key(g.options.map((o) => o.label.en)) === key(names));
  expect(hits.length, `golden mismatch: groups of exactly ${names.join(", ")}`).toBe(1);
  return hits[0]!;
};
/** Every customer-visible text of the menu with the place it came from. */
export const menuTexts = (): { at: string; text: Bilingual }[] => {
  const out: { at: string; text: Bilingual }[] = [];
  const add = (at: string, text: Bilingual | null) => { if (text) out.push({ at, text }); };
  for (const c of menu.categories) add(`category ${c.id}`, c.name);
  for (const g of menu.optionGroups) { add(`group ${g.id}`, g.label); for (const o of g.options) { add(`option ${g.id}/${o.id}`, o.label); add(`option ${g.id}/${o.id} description`, o.description); } }
  for (const i of menu.items) { add(`item ${i.id}`, i.name); add(`item ${i.id} description`, i.description); for (const v of i.variants) add(`variant ${i.id}/${v.id}`, v.label); }
  return out;
};
/** The Thai block from the first letter on, without the baht sign U+0E3F: CONTRACTS 1 asks for "฿1,234" in English. */
export const THAI = /[\u0e01-\u0e3e\u0e40-\u0e5b]/;
/** What G-03 and I-02 look for: a Thai text without Thai script, and an English text with it. */
export const thaiMissing = (text: string, allowed: readonly string[] = []): boolean => !THAI.test(text) && !allowed.includes(text);
export const thaiLeaked = (text: string, allowed: readonly string[] = []): boolean => THAI.test(text) && !allowed.includes(text);
export const BAHT_ONLY = ["฿", "฿45", "฿1,234.50", "+฿10"];
