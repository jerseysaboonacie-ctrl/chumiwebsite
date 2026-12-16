import { describe, expect, it } from "vitest";
import { createClub, stampsOf } from "../../../src/app/club/store.ts";
import type { Order } from "../../../src/contracts/index.ts";
import { fakeStore } from "../support/store.ts";

const order = (id: string, qtys: number[]): Order => ({ id, createdAt: 1, lines: qtys.map((qty) => ({ itemId: "x", variantId: "v", qty, selections: [] })) }) as unknown as Order;
const member = (c: ReturnType<typeof createClub>) => c.data().members["0812345678"]!;

describe("club stamps", () => {
  it("one stamp per drink, once per order; nine give one claim; a step back after a claim is refused", () => {
    const c = createClub(fakeStore());
    expect(c.signIn("Mali", "081-234-5678")).toBe("ok");
    c.noteOrder(order("a", [2, 1]));
    c.setStatus("a", "pickedUp"); c.setStatus("a", "pickedUp");
    expect(stampsOf(member(c))).toBe(3);
    c.noteOrder(order("b", [6]));
    expect(c.claimFree("0812345678")).toBe(false);
    c.setStatus("b", "pickedUp");
    expect(stampsOf(member(c))).toBe(9);
    expect(c.claimFree("0812345678")).toBe(true);
    expect(stampsOf(member(c))).toBe(0);
    expect(c.claimFree("0812345678")).toBe(false);
    expect(c.setStatus("b", "ready")).toBe(false);
    expect(c.data().orders["b"]!.status).toBe("pickedUp");
    expect(c.setStatus("a", "making")).toBe(false);
  });
  it("a corrupt or other-version store counts as empty", () => {
    for (const bad of ["{not json", JSON.stringify({ v: 2, me: "x" }), "null"]) {
      const s = fakeStore();
      s.set(`chumi:club:${__BUILD__}`, bad);
      const d = createClub(s).data();
      expect(d.me).toBeNull();
      expect(Object.keys(d.members)).toEqual([]);
    }
  });
});
