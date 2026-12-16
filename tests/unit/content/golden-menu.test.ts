import { describe, expect, test } from "vitest";
import { CATEGORY_LABELS, fold, goldenFruits, goldenItems, goldenMilk, goldenOptions, goldenSweetness, goldenTeas, goldenToppings, GROUP_LABELS, printedNames } from "../../golden/golden.ts";
import { BAHT_ONLY, groupWith, itemNamed, menu, menuTexts, notEmpty, strings, THAI, thaiLeaked, thaiMissing } from "./real.ts";

const sorted = (xs: readonly string[]) => [...xs].sort();
const names = (xs: readonly { name: string }[]) => xs.map((x) => x.name);

describe("G-01 the menu equals the pictures", () => {
  test("[G-01] item names: nothing missing, nothing extra", () => {
    expect(sorted(menu.items.map((i) => fold(i.name.en)))).toEqual(sorted(goldenItems.map((i) => fold(i.name))));
  });
  for (const g of goldenItems) test(`[G-01] ${g.name}: variants and prices`, () => {
    const got = itemNamed(g.name).variants.map((v) => `${v.label === null ? "(unlabelled)" : fold(v.label.en)} ${v.priceSatang}`);
    expect(sorted(got)).toEqual(sorted(g.variants.map((v) => `${v.label === null ? "(unlabelled)" : fold(v.label)} ${v.priceSatang}`)));
  });
  test("[G-01] option names and deltas over all groups: nothing missing, nothing extra, nothing twice", () => {
    const got = menu.optionGroups.flatMap((g) => g.options.map((o) => `${fold(o.label.en)} ${o.deltaSatang}`));
    expect(sorted(got)).toEqual(sorted(goldenOptions.map((o) => `${fold(o.name)} ${o.deltaSatang}`)));
  });
  test("[G-01] category and group labels are on their allowlist", () => {
    notEmpty();
    expect(menu.categories.map((c) => fold(c.name.en)).filter((n) => !CATEGORY_LABELS.includes(n))).toEqual([]);
    expect(menu.optionGroups.map((g) => fold(g.label.en)).filter((n) => !GROUP_LABELS.includes(n))).toEqual([]);
  });
  test("[G-01] the printed lines kept as item descriptions, asterisks dropped; no other item description", () => {
    notEmpty();
    const got = menu.items.filter((i) => i.description !== null).map((i) => `${fold(i.name.en)}: ${fold(i.description!.en)}`);
    expect(sorted(got)).toEqual(sorted([`${fold(printedNames.fruit)}: alpineteabase`, `${fold(printedNames.genmai)}: roastedricetea`]));
  });
  test("[G-01] no asterisk anywhere", () => { notEmpty(); expect(menuTexts().filter((t) => /[*＊]/.test(t.text.en + t.text.th))).toEqual([]); });
});

describe("G-02 bindings of CONTRACTS 2.5", () => {
  const sweet = () => groupWith(names(goldenSweetness)), tops = () => groupWith(names(goldenToppings));
  const teas = () => groupWith(names(goldenTeas)), fruits = () => groupWith(names(goldenFruits)), milk = () => groupWith(names(goldenMilk));
  for (const g of goldenItems) test(`[G-02] ${g.name}: exactly its groups, on every variant`, () => {
    const want = [sweet().id, tops().id];
    if (g.name === printedNames.craft) want.push(teas().id);
    if (g.name === printedNames.fruit) want.push(fruits().id);
    const item = itemNamed(g.name);
    expect(sorted(item.optionGroups.map((b) => b.groupId))).toEqual(sorted(want));
    for (const b of item.optionGroups) if (b.variantIds !== null) expect(sorted(b.variantIds)).toEqual(sorted(item.variants.map((v) => v.id)));
  });
  test("[G-02] oat milk is its own group, bound to no item", () => {
    const id = milk().id;
    expect(menu.items.length).toBeGreaterThan(0);
    expect(menu.items.filter((i) => i.optionGroups.some((b) => b.groupId === id)).map((i) => i.id)).toEqual([]);
  });
  test("[G-02] sweetness: a required single choice", () => { const g = sweet(); expect([g.selection, g.min, g.max]).toEqual(["single", 1, 1]); });
  test("[G-02] toppings: one multi group, none required, each at most once", () => { const g = tops(); expect([g.selection, g.min, g.max]).toEqual(["multi", 0, goldenToppings.length]); });
  test("[G-02] Craft Tea: the tea is a required single choice; 3 styles x 4 teas = 12", () => {
    const g = teas(), item = itemNamed(printedNames.craft);
    expect([g.selection, g.min, g.max]).toEqual(["single", 1, 1]);
    const combos = item.variants.filter((v) => v.available && v.priceSatang !== null).flatMap((v) => g.options.filter((o) => o.available && o.deltaSatang !== null).map((o) => `${v.id} ${o.id}`));
    expect(new Set(combos).size).toBe(12);
  });
  test("[G-02] Fruit Tea: one fruit, required", () => { const g = fruits(); expect([g.selection, g.min, g.max]).toEqual(["single", 1, 1]); });
  test("[G-02] nothing is preselected: entries have no keys beyond the contract's", () => {
    notEmpty();
    const keys = (xs: readonly object[]) => [...new Set(xs.flatMap((x) => Object.keys(x)))].sort();
    expect(keys(menu.optionGroups.flatMap((g) => g.options))).toEqual(["available", "deltaSatang", "description", "id", "label"]);
    expect(keys(menu.optionGroups)).toEqual(["id", "label", "max", "min", "options", "selection"]);
    expect(keys(menu.items.flatMap((i) => i.optionGroups))).toEqual(["groupId", "variantIds"]);
  });
});

describe("G-03 Thai", () => {
  const ALLOW = ["0%", "30%", "50%", "70%", "100%"];
  test("[G-03] every th text has Thai script, except the percentages", () => {
    notEmpty();
    expect(menuTexts().filter((t) => thaiMissing(t.text.th) && thaiMissing(t.text.th.replaceAll(" ", ""), ALLOW)).map((t) => `${t.at}: ${t.text.th}`)).toEqual([]);
  });
  test("[G-03] no en text has Thai script", () => { notEmpty(); expect(menuTexts().filter((t) => thaiLeaked(t.text.en)).map((t) => t.at)).toEqual([]); });
  test("[G-03] (control) the baht sign alone is not Thai script; every other Thai character is", () => {
    for (const s of BAHT_ONLY) expect([thaiMissing(s, ALLOW), thaiLeaked(s)], s).toEqual([true, false]);
    for (let c = 0x0e01; c <= 0x0e5b; c++) expect(THAI.test(String.fromCharCode(c)), `U+0${c.toString(16)}`).toBe(c !== 0x0e3f);
    for (const s of ["\u0e00", "\u0e5c", "A", "1"]) expect(THAI.test(s), s).toBe(false);
  });
});

describe("G-04 taste shown, benefits omitted", () => {
  for (const t of goldenTeas) test(`[G-04] ${t.name} says ${t.taste}`, () => {
    const o = groupWith(names(goldenTeas)).options.find((x) => fold(x.label.en) === fold(t.name))!;
    expect(o.description, `${t.name} has no description`).not.toBeNull();
    expect(fold(o.description!.en).replace(/^taste:?/, "")).toBe(fold(t.taste));
    expect(o.description!.th).toMatch(THAI);
  });
  const EN = /\bbenefits?\b|\bdigest|\bstress|\benerg|\bmetaboli|\bhealth|\bboosts?\b|\bcures?\b|\bimmun/i;
  const TH = /ประโยชน์|สรรพคุณ|ย่อยอาหาร|ช่วยย่อย|การย่อย|เครียด|พลังงาน|เผาผลาญ|เมตาบอลิ|สุขภาพ|บำรุง|ภูมิคุ้มกัน/;
  const bad = (s: string) => EN.test(s) || TH.test(s) || goldenTeas.some((t) => fold(s).includes(fold(t.benefit)));
  test("[G-04] no benefit wording in the menu, either language", () => {
    notEmpty();
    for (const t of goldenTeas) expect(bad(t.benefit), `the scan finds ${t.benefit}`).toBe(true);
    expect(menuTexts().filter((t) => bad(t.text.en) || bad(t.text.th)).map((t) => `${t.at}: ${t.text.en} / ${t.text.th}`)).toEqual([]);
  });
  for (const lang of ["th", "en"] as const) test(`[G-04] no benefit wording in strings.${lang}.json`, () => {
    expect(Object.keys(strings[lang]).length, "content mismatch: the strings file is empty").toBeGreaterThan(0);
    expect(Object.entries(strings[lang]).filter(([, v]) => bad(v))).toEqual([]);
  });
});

describe("G-05 what is not on the menu", () => {
  test("[G-05] Lychee Tea: one unlabelled variant without a price", () => {
    const i = itemNamed(printedNames.lychee);
    expect(i.variants.map((v) => [v.label, v.priceSatang])).toEqual([[null, null]]);
  });
  test("[G-05] pudding is a topping, never an item", () => {
    notEmpty();
    expect(menu.items.filter((i) => /pudding/i.test(i.name.en) || i.name.th.includes("พุดดิ้ง")).map((i) => i.id)).toEqual([]);
    groupWith(names(goldenToppings));
  });
  test("[G-05] no size, temperature or ice group, and only Craft Tea has named variants", () => {
    notEmpty();
    const bad = /\b(size|small|medium|large|ice|iced|hot|cold|temperature|frappe|blended)\b|ขนาด|น้ำแข็ง|ร้อน|เย็น|ปั่น/i;
    expect(menu.optionGroups.filter((g) => [g.label, ...g.options.map((o) => o.label)].some((l) => bad.test(l.en) || bad.test(l.th))).map((g) => g.id)).toEqual([]);
    expect(menu.items.filter((i) => i.variants.some((v) => v.label !== null)).map((i) => fold(i.name.en))).toEqual([fold(printedNames.craft)]);
  });
});
