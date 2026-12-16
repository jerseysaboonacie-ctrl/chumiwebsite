import type { Lang, OrderLine } from "../contracts/index.ts";

/** The list the customer picks again in Grab (D-13): their language, no prices (Grab's are its own). The heading comes from the strings. */
export function grabText(lines: readonly OrderLine[], lang: Lang, heading: string): string {
  const items = lines.map((l) => {
    const choices = [l.variantLabel === null ? null : l.variantLabel[lang], ...l.selections.map((s) => `${s.groupLabel[lang]}: ${s.options.map((o) => o.label[lang]).join(", ")}`)].filter((x): x is string => x !== null);
    return `${l.qty} × ${l.itemName[lang]}${choices.length > 0 ? ` (${choices.join("; ")})` : ""}`;
  });
  return [heading, ...items].join("\n");
}
