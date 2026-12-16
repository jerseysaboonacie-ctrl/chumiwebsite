import type { Bilingual, LatLng } from "./base.ts";
import type { Hours } from "./hours.ts";
import type { LoyaltyConfig } from "./loyalty.ts";
import type { Satang } from "./money.ts";

export interface PromptPayConfig {
  readonly target: string;
  readonly accountName: string | null;
  readonly verified: { readonly on: string; readonly target: string; readonly accountName: string } | null;
}
export type DeliveryFee =
  | { readonly kind: "flat"; readonly feeSatang: Satang }
  | { readonly kind: "tiered"; readonly tiers: readonly { readonly upToMeters: number; readonly feeSatang: Satang }[] };
export interface DeliveryConfig {
  readonly radiusMeters: number | null; readonly minimumSatang: Satang | null;
  readonly fee: DeliveryFee | null; readonly cashOnDelivery: boolean | null;
}
export interface MapTileConfig {
  readonly urlTemplate: string;
  readonly attribution: readonly { readonly label: string; readonly url: string }[];
  readonly minZoom: number; readonly maxZoom: number;
}
export interface Shop {
  readonly schemaVersion: 1;
  readonly name: Bilingual | null; readonly address: Bilingual | null; readonly location: LatLng | null;
  readonly phone: string | null;
  readonly hours: Hours | null; readonly orderingWhenClosed: "allow" | "block" | null;
  readonly lineAccountId: string | null;
  readonly promptPay: PromptPayConfig | null; readonly pickupEnabled: boolean | null; readonly delivery: DeliveryConfig;
  readonly loyaltyEnabled: boolean | null; readonly loyalty: LoyaltyConfig; readonly map: MapTileConfig | null;
  readonly privacy: { readonly contact: string | null; readonly noticeApprovedOn: string | null };
}
