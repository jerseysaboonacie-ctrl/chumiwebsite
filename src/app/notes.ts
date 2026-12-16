import type { StringKey } from "../content/index.ts";

/** What an item's printed name or description itself says (CONTRACTS 0.16 f, 0.17 b), and the way to ask about allergies. */
export function notesFor(itemId: string, variantId: string | null): readonly StringKey[] {
  switch (itemId) {
    case "assam-milk-tea": case "matcha-latte": case "hojicha-latte": return ["notes.tea", "notes.milk", "notes.ask"];
    case "craft-tea": return variantId === "creamer-milk-tea" || variantId === "fresh-milk-tea" ? ["notes.tea", "notes.milk", "notes.ask"] : ["notes.tea", "notes.ask"];
    case "dutch-chocolate-milk": case "pearl-lava-milk": case "pink-milk": return ["notes.milk", "notes.ask"];
    case "fruit-tea": case "genmai-tea": case "lychee-tea": return ["notes.tea", "notes.ask"];
    default: return [];
  }
}
