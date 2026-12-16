import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PNG } from "pngjs";
import { describe, expect, test } from "vitest";
import { images } from "../../../src/content/index.ts";
import { fold, goldenToppings, printedNames } from "../../golden/golden.ts";
import { groupWith, itemNamed, menu } from "./real.ts";

const IMG = resolve(import.meta.dirname, "../../../public/img");
// Written by looking at source/drinks/ beside source/menu/. Left: item, or item and style, or the topping.
const CUTOUTS: [string, string | null, string][] = [
  ["DUTCH CHOCOLATE MILK", null, "dutch-chocolate-milk.png"], ["ASSAM MILK TEA", null, "assam-milk-tea.png"], ["PEARL LAVA MILK", null, "pearl-lava-milk.png"],
  ["PINK MILK", null, "pink-milk.png"], ["FRUIT TEA", null, "fruit-tea.png"], ["GENMAI TEA", null, "genmai-tea.png"], ["MATCHA LATTE", null, "matcha-latte.png"],
  ["HOJICHA LATTE", null, "hojicha-latte.png"], ["CRAFT TEA", "PURE TEA", "craft-pure-tea.png"], ["CRAFT TEA", "CREAMER MILK TEA", "craft-creamer-milk-tea.png"],
  ["CRAFT TEA", "FRESH MILK TEA", "craft-fresh-milk-tea.png"], ["(topping)", "PUDDING", "topping-pudding.png"],
];
const keyOf = ([item, part]: (typeof CUTOUTS)[number]): string => {
  if (item === "(topping)") { const g = groupWith(goldenToppings.map((t) => t.name)); return `${g.id}/${g.options.find((o) => fold(o.label.en) === fold(part!))!.id}`; }
  const i = itemNamed(item);
  return part === null ? i.id : `${i.id}/${i.variants.find((v) => v.label && fold(v.label.en) === fold(part))!.id}`;
};
/** The Craft Tea card may also show one of its own three cups. */
const craftOwn = () => `${itemNamed(printedNames.craft).id}`;

describe("IM-01 pictures", () => {
  for (const c of CUTOUTS) test(`[IM-01] ${c[0]}${c[1] ? ` / ${c[1]}` : ""} shows ${c[2]}`, () => { expect(images[keyOf(c)]).toBe(c[2]); });
  test("[IM-01] no other key, except one Craft cup for the Craft Tea item itself and the Lychee Tea picture (CONTRACTS 0.18 a)", () => {
    const want = CUTOUTS.map(keyOf), lychee = itemNamed(printedNames.lychee).id, extra = Object.keys(images).filter((k) => !want.includes(k) && k !== lychee);
    expect(extra.filter((k) => k !== craftOwn())).toEqual([]);
    if (extra.length) expect(images[craftOwn()]).toMatch(/^craft-(pure-tea|creamer-milk-tea|fresh-milk-tea)\.png$/);
  });
  test("[IM-01] every key refers to the menu", () => {
    expect(Object.keys(images).length, "content mismatch: no picture is mapped").toBeGreaterThan(0);
    const known = new Set([...menu.items.map((i) => i.id), ...menu.items.flatMap((i) => i.variants.map((v) => `${i.id}/${v.id}`)), ...menu.optionGroups.flatMap((g) => g.options.map((o) => `${g.id}/${o.id}`))]);
    expect(Object.keys(images).filter((k) => !known.has(k))).toEqual([]);
  });
  test("[IM-01] every file exists, is a plain file name and is a picture with real content", () => {
    expect(Object.keys(images).length, "content mismatch: no picture is mapped").toBeGreaterThan(0);
    for (const f of new Set(Object.values(images))) {
      expect(f).toMatch(/^[a-z0-9-]+\.png$/);
      expect(existsSync(resolve(IMG, f)), f).toBe(true);
      const png = PNG.sync.read(readFileSync(resolve(IMG, f)));
      expect(Math.min(png.width, png.height)).toBeGreaterThan(40);
      let opaque = 0;
      for (let i = 3; i < png.data.length; i += 4) if (png.data[i]! > 200) opaque++;
      expect(opaque / (png.width * png.height)).toBeGreaterThan(0.2);
    }
  });
});

// The dist/ and dist-preview/ half is in tests/e2e/final-build.spec.ts (S3-2).
describe("S3 the lychee picture", () => {
  test("[S3-1] Lychee Tea maps to lychee-tea.png, a file byte-equal to source/drinks/lychee-creamer.png, and no other key maps to it", () => {
    const id = itemNamed(printedNames.lychee).id;
    expect(Object.keys(images).length, "content mismatch: no picture is mapped").toBeGreaterThan(0);
    expect(images[id]).toBe("lychee-tea.png");
    expect(Object.entries(images).filter(([k, v]) => v === "lychee-tea.png" && k !== id)).toEqual([]);
    const source = readFileSync(resolve(IMG, "../../source/drinks/lychee-creamer.png"));
    expect(readFileSync(resolve(IMG, "lychee-tea.png")).equals(source)).toBe(true);
  });
});
