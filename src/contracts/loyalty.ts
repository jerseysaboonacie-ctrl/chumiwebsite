import type { EpochMs } from "./base.ts";
import type { Satang } from "./money.ts";

export interface LoyaltyConfig {
  readonly earnBasis: "order" | "piece" | null; readonly stampsPerUnit: number | null; readonly minSubtotalSatang: Satang | null;
  readonly stampsForReward: number | null; readonly rewardSatang: Satang | null;
  readonly expiry: { readonly kind: "never" } | { readonly kind: "days"; readonly days: number } | null;
}
export interface LedgerEntry {
  readonly kind: "earn" | "redeem" | "refund"; readonly orderId: string; readonly stamps: number; readonly at: EpochMs;
}
export interface LoyaltyState { readonly entries: readonly LedgerEntry[] }
export type LoyaltyError =
  | "not_configured" | "not_sent" | "already_earned" | "below_minimum" | "already_redeemed" | "not_enough"
  | "nothing_to_refund" | "already_refunded";
