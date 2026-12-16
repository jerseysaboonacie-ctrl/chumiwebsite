import type { LoyaltyConfig } from "../contracts/index.ts";
import { toSatang } from "../core/index.ts";

/** A config with every value present and valid. */
export type ActiveConfig = { readonly [K in keyof LoyaltyConfig]: NonNullable<LoyaltyConfig[K]> };

export const isCount = (x: unknown): x is number => typeof x === "number" && Number.isSafeInteger(x) && x > 0;

/** Null while any value is missing or unusable: the card is off (9.1). */
export function activeConfig(c: LoyaltyConfig): ActiveConfig | null {
  const { earnBasis, stampsPerUnit, stampsForReward, expiry } = c;
  const minimum = toSatang(c.minSubtotalSatang), reward = toSatang(c.rewardSatang);
  if ((earnBasis !== "order" && earnBasis !== "piece") || !isCount(stampsPerUnit) || !isCount(stampsForReward)) return null;
  if (!minimum.ok || !reward.ok || reward.value === 0 || !expiry) return null;
  if (expiry.kind !== "never" && (expiry.kind !== "days" || !isCount(expiry.days))) return null;
  return { earnBasis, stampsPerUnit, minSubtotalSatang: minimum.value, stampsForReward, rewardSatang: reward.value, expiry };
}
