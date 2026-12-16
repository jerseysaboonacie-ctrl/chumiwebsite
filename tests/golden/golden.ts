// Reads the transcription of the pictures. The table itself is tests/golden/menu.json; nothing here adds a name or a price.
import table from "./menu.json" with { type: "json" };

/** CONTRACTS 2.6: case, spaces and hyphens are folded. */
export const fold = (s: string): string => s.toLowerCase().replace(/[\s-]+/g, "");
const UNPRICED = "none printed";
type Printed = number | string;
const satang = (p: Printed): number | null => { if (typeof p === "number") return p * 100; if (p !== UNPRICED) throw new Error(`golden price ${p}`); return null; };
/** A choice with no printed price costs nothing extra (2.5); an item with none has no price (Lychee Tea). */
const delta = (p: Printed): number => satang(p) ?? 0;

const FRUIT = "Fruit Tea", CRAFT = table.craftTea.heading;
export interface GoldenItem { name: string; variants: { label: string | null; priceSatang: number | null }[] }
const soloItems = table.items.filter((i) => i.section !== FRUIT);
const fruits = table.items.filter((i) => i.section === FRUIT);
const fruitPrices = [...new Set(fruits.map((f) => satang(f.price)))];
if (fruitPrices.length !== 1) throw new Error("golden: the fruit teas have one shared price");

export const goldenItems: GoldenItem[] = [
  ...soloItems.map((i) => ({ name: i.name, variants: [{ label: null, priceSatang: satang(i.price) }] })),
  { name: FRUIT, variants: [{ label: null, priceSatang: fruitPrices[0]! }] },
  { name: CRAFT, variants: table.craftTea.styles.map((s) => ({ label: s.name, priceSatang: satang(s.price) })) },
];
export const goldenTeas = table.craftTea.teas.map((t) => ({ name: t.name, taste: t.taste, benefit: t.printedBenefit, deltaSatang: delta(t.price) }));
export const goldenFruits = fruits.map((f) => ({ name: f.name, deltaSatang: 0 }));
export const goldenToppings = table.addOns.toppings.map((t) => ({ name: t.name, deltaSatang: delta(t.price) }));
export const goldenMilk = table.addOns.nonDairy.map((t) => ({ name: t.name, deltaSatang: delta(t.price) }));
export const goldenSweetness = table.addOns.sweetness.map((s) => ({ name: `${s.percent}%`, deltaSatang: delta(s.price) }));
export const goldenOptions = [...goldenTeas, ...goldenFruits, ...goldenToppings, ...goldenMilk, ...goldenSweetness].map(({ name, deltaSatang }) => ({ name, deltaSatang }));
export const printedNames = { craft: CRAFT, fruit: FRUIT, lychee: "LYCHEE TEA", genmai: "GENMAI TEA" };
/** Group and category labels are partly unprinted (N2 d), so they have their own allowlist. */
export const CATEGORY_LABELS = ["Chumi Classics", "Craft Tea", "Fruit Tea", "Japanese Tea", "Seasonal", "Lychee Tea"].map(fold);
export const GROUP_LABELS = ["Tea", "Choose your tea", "Fruit", "Choose your fruit", "Toppings", "Topping", "Non-dairy", "Sweetness"].map(fold);
