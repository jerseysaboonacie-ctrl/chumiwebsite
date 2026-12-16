import type { EpochMs, LedgerEntry, LoyaltyConfig, LoyaltyError, LoyaltyState, OrderState, Result, Satang } from "../contracts/index.ts";
import { meetsMinimum, toSatang } from "../core/index.ts";
import { activeConfig, isCount } from "./config.ts";
import { stampsLeft } from "./replay.ts";

const ZERO = 0 as Satang;

const fail = (error: LoyaltyError): { readonly ok: false; readonly error: LoyaltyError } => ({ ok: false, error });
const append = (s: LoyaltyState, e: LedgerEntry): Result<LoyaltyState, never> => ({ ok: true, value: { entries: [...s.entries, e] } });
const find = (s: LoyaltyState, kind: LedgerEntry["kind"], orderId: string): LedgerEntry | undefined =>
  s.entries.find((e) => e.kind === kind && e.orderId === orderId);

export function isConfigured(c: LoyaltyConfig, enabled: boolean | null): boolean {
  return enabled === true && activeConfig(c) !== null;
}

/** 0 while the card is off: without an expiry rule no stamp can be said to be in date. */
export function balance(s: LoyaltyState, c: LoyaltyConfig, now: EpochMs): number {
  const a = activeConfig(c);
  return a ? stampsLeft(s, a, now) : 0;
}

/** Only ever part of the goods subtotal, so it cannot go below zero or reach the delivery fee. */
export function availableReward(s: LoyaltyState, c: LoyaltyConfig, now: EpochMs, subtotal: Satang): Satang {
  const a = activeConfig(c), goods = toSatang(subtotal);
  if (!a || !goods.ok || stampsLeft(s, a, now) < a.stampsForReward) return ZERO;
  return a.rewardSatang < goods.value ? a.rewardSatang : goods.value;
}

/** `subtotalSatang` is before the reward (9.2). */
export function earn(s: LoyaltyState, c: LoyaltyConfig, o: { id: string; state: OrderState; pieces: number; subtotalSatang: Satang }, now: EpochMs): Result<LoyaltyState, LoyaltyError> {
  const a = activeConfig(c);
  if (!a) return fail("not_configured");
  if (o.state !== "marked_sent") return fail("not_sent");
  if (find(s, "earn", o.id)) return fail("already_earned");
  if (!meetsMinimum(o.subtotalSatang, a.minSubtotalSatang)) return fail("below_minimum");
  const stamps = a.earnBasis === "order" ? a.stampsPerUnit : o.pieces * a.stampsPerUnit;
  // No order has such a count; recording it would make the stored ledger unreadable.
  if (!isCount(stamps)) return fail("not_configured");
  return append(s, { kind: "earn", orderId: o.id, stamps, at: now });
}

export function redeem(s: LoyaltyState, c: LoyaltyConfig, orderId: string, now: EpochMs): Result<LoyaltyState, LoyaltyError> {
  const a = activeConfig(c);
  if (!a) return fail("not_configured");
  if (find(s, "redeem", orderId)) return fail("already_redeemed");
  if (stampsLeft(s, a, now) < a.stampsForReward) return fail("not_enough");
  return append(s, { kind: "redeem", orderId, stamps: a.stampsForReward, at: now });
}

/** Needs no config: a redemption can be given back also after the card was switched off. */
export function refund(s: LoyaltyState, orderId: string, now: EpochMs): Result<LoyaltyState, LoyaltyError> {
  if (find(s, "refund", orderId)) return fail("already_refunded");
  const used = find(s, "redeem", orderId);
  return used ? append(s, { kind: "refund", orderId, stamps: used.stamps, at: now }) : fail("nothing_to_refund");
}
