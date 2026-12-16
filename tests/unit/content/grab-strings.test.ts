import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, test } from "vitest";
import { strings, THAI } from "./real.ts";

const SRC = resolve(import.meta.dirname, "../../../src");
const KEYS = ["grab.order", "grab.after", "grab.hint", "grab.textHeading", "grab.copyFailed"];

describe("grab strings (D-13)", () => {
  test("the grab.* keys exist in both files with exactly these names, and the Thai has Thai letters", () => {
    const own = (k: string) => k.startsWith("grab.");
    expect(Object.keys(strings.en).filter(own).sort()).toEqual([...KEYS].sort());
    expect(Object.keys(strings.th).filter(own).sort()).toEqual([...KEYS].sort());
    for (const k of KEYS) { expect(strings.en[k], `en ${k}`).toBeTypeOf("string"); expect(THAI.test(strings.th[k]!), `th ${k}`).toBe(true); }
  });
  test("the button text is the owner's", () => {
    expect(strings.en["grab.order"]).toBe("Order now on Grab");
    expect(strings.th["grab.order"]).toBe("สั่งเลยผ่าน Grab");
  });
  // The cart's own "added" texts and the old bank-transfer (โอนเงิน) texts of the QR family say nothing about Grab; they are the only matches.
  const OLD = new Set(["item.added", "menu.usualDone", "checkout.promptpayNote", "order.qrUnavailable"]);
  test("no text, in any key, claims that items were added, sent or moved to Grab", () => {
    const claim = /added to|transferr|moved to|synced|sent to grab|in your (grab )?basket|เพิ่ม.*แล้ว|ย้าย.*แล้ว|โอน|ตะกร้า.*Grab/i;
    for (const lang of ["en", "th"] as const) for (const [k, v] of Object.entries(strings[lang])) if (!OLD.has(k) && !k.startsWith("qr.")) expect(v, `${lang} ${k}`).not.toMatch(claim);
  });
  test("no deleted remote.*, or shop.* (except shop.namePlaceholder), key is left, and every grab.* key used in src/app exists", () => {
    for (const lang of ["en", "th"] as const) for (const k of Object.keys(strings[lang])) {
      expect(k.startsWith("remote."), `${lang} ${k}`).toBe(false);
      expect(k.startsWith("shop.") && k !== "shop.namePlaceholder", `${lang} ${k}`).toBe(false);
    }
    const used = new Set<string>();
    for (const f of readdirSync(join(SRC, "app"), { recursive: true }).map(String).filter((x) => /\.tsx?$/.test(x))) {
      for (const m of readFileSync(join(SRC, "app", f), "utf8").matchAll(/["'`]((?:remote|shop|grab)\.[A-Za-z_.]+)["'`]/g)) used.add(m[1]!);
    }
    for (const k of used) if (!k.endsWith(".") && k !== "shop.namePlaceholder") expect(strings.en[k], `src/app uses ${k}`).toBeTypeOf("string");
    expect(used.has("grab.order")).toBe(true);
  });
});
