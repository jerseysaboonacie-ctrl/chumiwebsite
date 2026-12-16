// The naive BigInt implementation of PLAN PR-13. Written from CONTRACTS 1.4 only; shares no code with src/.
// Inputs are always valid selections, so it knows nothing about errors.
import type { LineDraft, Menu } from "../../../src/contracts/index.ts";

export function naiveTotals(menu: Menu, drafts: readonly LineDraft[], reward: number, fee: number) {
  const lines: bigint[] = [];
  for (const d of drafts) {
    const item = menu.items.filter((i) => i.id === d.itemId)[0]!;
    let unit = BigInt(item.variants.filter((v) => v.id === d.variantId)[0]!.priceSatang!);
    for (const s of d.selections) for (const o of s.optionIds) {
      unit += BigInt(menu.optionGroups.filter((g) => g.id === s.groupId)[0]!.options.filter((x) => x.id === o)[0]!.deltaSatang!);
    }
    let total = 0n;
    for (let i = 0; i < d.qty; i++) total += unit;
    lines.push(total);
  }
  const subtotal = lines.reduce((a, b) => a + b, 0n);
  const discount = BigInt(reward) > subtotal ? subtotal : BigInt(reward);
  return { lines: lines.map(Number), subtotal: Number(subtotal), discount: Number(discount), fee, total: Number(subtotal - discount + BigInt(fee)) };
}
