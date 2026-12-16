// Item + variant + choices -> what the cup looks like (PLAN-STAGE2 3). Pure; the three engine is never needed here.
export type ToppingId = "brown-sugar-bubbles" | "coconut-jelly" | "brown-sugar-konjac-pearl" | "white-konjac-pearl" | "grass-jelly" | "pudding";
export interface Recipe {
  base: "milk" | "clear"; top: string; bottom: string; split: number | null; alpha: number; streaks: boolean; basePearls: boolean;
  decal: "pink" | "white"; level: number; syrup: number; froth: boolean; toppings: readonly ToppingId[];
}
export interface Choices { readonly tea?: string; readonly fruit?: string; readonly oat?: boolean }

const BASE = { split: null, alpha: 1, streaks: false, basePearls: false, decal: "pink", level: 1, syrup: 0, froth: false, toppings: [] } as const;
const milk = (top: string, bottom: string, o: Partial<Recipe> = {}): Recipe => ({ ...BASE, base: "milk", top, bottom, ...o });
const clear = (top: string, bottom: string, alpha: number, decal: Recipe["decal"] = "pink"): Recipe => ({ ...BASE, base: "clear", top, bottom, alpha, decal });
const TEAS = ["darjeeling", "rose-tie-guan-yin", "osmanthus-oolong", "alpine"] as const;
const FRUITS = ["mango", "passion-fruit", "lemon", "orange"] as const;
const POOL = (hex: string[], tea: string | undefined, ids: readonly string[], none: string): string => hex[ids.indexOf(tea ?? "")] ?? none;

/** `#rrggbb` a fraction `t` of the way to `to`. */
export function mix(from: string, to: string, t: number): string {
  const c = (h: string, i: number): number => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return "#" + [0, 1, 2].map((i) => Math.round(c(from, i) + (c(to, i) - c(from, i)) * t).toString(16).padStart(2, "0")).join("");
}
const darker = (hex: string, t: number): string => mix(hex, "#000000", t);

export function recipeOf(itemId: string, variantId: string, c: Choices = {}): Recipe | null {
  let r: Recipe | null;
  switch (itemId) {
    case "assam-milk-tea": r = milk("#e3c8ae", "#d6b698", { basePearls: true }); break;
    case "dutch-chocolate-milk": r = milk("#b58c72", "#a1785e", { basePearls: true }); break;
    case "pearl-lava-milk": r = milk("#f3e4d2", "#e2c6a4", { streaks: true, basePearls: true }); break;
    case "pink-milk": r = milk("#efb4c8", "#e695b2", { decal: "white", basePearls: true }); break;
    case "craft-tea": {
      const none = "#dccbb8";
      if (variantId === "creamer-milk-tea") { const t = POOL(["#dfb58c", "#e6c59e", "#e7c08e", "#ecd6a8"], c.tea, TEAS, none); r = milk(t, darker(t, 0.06)); }
      else if (variantId === "fresh-milk-tea") r = milk(POOL(["#a85a2c", "#bd8144", "#bd7b28", "#cdae58"], c.tea, TEAS, none), "#f5efe6", { split: 0.45 });
      else { const t = POOL(["#b5602a", "#c78a45", "#c98527", "#d9b95c"], c.tea, TEAS, none); r = clear(t, darker(t, 0.12), 0.8); }
      break;
    }
    case "fruit-tea": { const t = POOL(["#eaa425", "#dd8a1c", "#e9cf66", "#ef8829"], c.fruit, FRUITS, "#d39a42"); r = clear(t, darker(t, 0.1), 0.82, "white"); break; }
    case "genmai-tea": r = clear("#c6b35c", "#b19a48", 0.8, "white"); break;
    case "matcha-latte": r = milk("#8a9153", "#f5f0e6", { split: 0.52 }); break;
    case "hojicha-latte": r = milk("#92704d", "#f5f0e6", { split: 0.52 }); break;
    default: return null;
  }
  if (c.oat) r = r.split === null && r.base === "milk" ? { ...r, top: mix(r.top, "#e3d3b6", 0.3) } : { ...r, bottom: mix(r.bottom, "#e3d3b6", 0.3) };
  return r;
}

const SYRUP_CM: Readonly<Record<string, number>> = { "sweet-0": 0, "sweet-30": .4, "sweet-50": .8, "sweet-70": 1.2, "sweet-100": 1.6 };
const TOPPINGS: readonly string[] = ["brown-sugar-bubbles", "coconut-jelly", "brown-sugar-konjac-pearl", "white-konjac-pearl", "grass-jelly", "pudding"];

/**
 * The builder's cup for what the customer has chosen so far (PLAN-STAGE2 5). `steps`: the required choices, and how many are answered
 * (the variant counts as one when there are several). The cup fills from .34 to .92 as they are answered.
 */
export function cupOf(itemId: string, variantId: string | null, picks: readonly { readonly groupId: string; readonly optionIds: readonly string[] }[], steps: { readonly done: number; readonly total: number }): Recipe | null {
  const pick = (g: string): readonly string[] => picks.find((p) => p.groupId === g)?.optionIds ?? [];
  const base = recipeOf(itemId, variantId ?? "", { tea: pick("tea")[0], fruit: pick("fruit")[0], oat: pick("non-dairy").includes("oat-milk") });
  if (!base) return null;
  const toppings = pick("toppings").filter((t): t is ToppingId => TOPPINGS.includes(t));
  const level = steps.total === 0 ? .92 : .34 + .58 * (steps.done / steps.total);
  return { ...base, level, syrup: SYRUP_CM[pick("sweetness")[0] ?? ""] ?? 0, toppings, froth: base.base === "milk" && toppings.length === 0 && steps.total > 0 && steps.done === steps.total };
}
