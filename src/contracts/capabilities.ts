import type { BuildKind } from "./base.ts";
import type { OpenState } from "./hours.ts";
import type { Menu } from "./menu.ts";
import type { Shop } from "./shop.ts";

export interface Content { readonly menu: Menu; readonly shop: Shop; readonly revision: string; readonly build: BuildKind }
export type OrderingOff = "menu_not_ready" | "shop_not_ready" | "privacy_not_ready" | "no_fulfilment" | "nothing_orderable" | "closed";
export interface Capabilities {
  readonly ordering: { readonly on: true } | { readonly on: false; readonly reason: OrderingOff };
  readonly pickup: boolean; readonly delivery: boolean; readonly cashPickup: boolean; readonly cashDelivery: boolean;
  readonly promptPay: boolean; readonly handoff: "line" | "copy_only"; readonly loyalty: boolean; readonly map: boolean;
  readonly openState: OpenState;
}
export interface LaunchGap { readonly field: string; readonly effect: "fails_final_build" | "ordering_off" | "feature_off" }
