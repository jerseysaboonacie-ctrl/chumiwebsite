import { describe, expect, test } from "vitest";
import type { OrderLine, Satang } from "../../../src/contracts/index.ts";
import { grabText } from "../../../src/app/grabText.ts";

const s = (n: number) => n as Satang;
const bi = (en: string, th: string) => ({ en, th });
const boba: OrderLine = {
  itemId: "boba", variantId: "l", itemName: bi("Brown Sugar Boba", "บราวน์ชูการ์โบบา"), variantLabel: bi("Large", "ใหญ่"),
  selections: [
    { groupId: "sw", groupLabel: bi("Sweetness", "ความหวาน"), options: [{ id: "50", label: bi("50%", "50%"), deltaSatang: s(0) }] },
    { groupId: "top", groupLabel: bi("Toppings", "ท็อปปิ้ง"), options: [{ id: "p", label: bi("Pearls", "ไข่มุก"), deltaSatang: s(1000) }, { id: "j", label: bi("Jelly", "เจลลี่"), deltaSatang: s(1000) }] },
  ],
  unitSatang: s(8500), qty: 2, lineTotalSatang: s(17000),
};
const plain: OrderLine = { itemId: "tea", variantId: "v", itemName: bi("Thai Milk Tea", "ชานมไทย"), variantLabel: null, selections: [], unitSatang: s(4500), qty: 1, lineTotalSatang: s(4500) };

describe("grabText", () => {
  test("English: heading, qty, variant, groups, options joined by comma", () => {
    expect(grabText([boba], "en", "Chumi order:")).toBe("Chumi order:\n2 × Brown Sugar Boba (Large; Sweetness: 50%; Toppings: Pearls, Jelly)");
  });
  test("Thai: names and labels in Thai, Thai heading", () => {
    expect(grabText([boba], "th", "ออเดอร์ Chumi:")).toBe("ออเดอร์ Chumi:\n2 × บราวน์ชูการ์โบบา (ใหญ่; ความหวาน: 50%; ท็อปปิ้ง: ไข่มุก, เจลลี่)");
  });
  test("plain item has no brackets; several lines keep cart order", () => {
    expect(grabText([plain, boba], "en", "H")).toBe("H\n1 × Thai Milk Tea\n2 × Brown Sugar Boba (Large; Sweetness: 50%; Toppings: Pearls, Jelly)");
  });
  test("no prices anywhere", () => {
    for (const lang of ["en", "th"] as const) expect(grabText([boba, plain], lang, "H")).not.toMatch(/฿|baht|บาท|8500|85\.00|170/);
  });
});
