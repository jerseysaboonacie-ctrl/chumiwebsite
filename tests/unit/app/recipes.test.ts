import { describe, expect, it } from "vitest";
import { recipeOf } from "../../../src/app/boba/recipes.ts";
import { menu } from "../content/real.ts";

describe("recipe mapping", () => {
  it("every real menu item and every Craft Tea style gives a recipe", () => {
    const real = menu.items.filter((i) => i.available !== false);
    expect(real.length).toBeGreaterThan(0);
    const missing = menu.items.filter((i) => i.id !== "lychee-tea").filter((i) => recipeOf(i.id, i.variants[0]?.id ?? "") === null).map((i) => i.id);
    expect(missing).toEqual([]);
    const craft = menu.items.find((i) => i.id === "craft-tea")!;
    expect(craft.variants.length).toBeGreaterThan(1);
    for (const v of craft.variants) expect(recipeOf("craft-tea", v.id), v.id).not.toBeNull();
  });
  it("an unknown item gives null, and so does Lychee Tea (no price, no picture of its colour)", () => {
    expect(recipeOf("lychee-tea", "only")).toBeNull();
    expect(recipeOf("no-such-drink", "x")).toBeNull();
  });
});
