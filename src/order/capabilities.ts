import type { Capabilities, Content, LaunchGap, OpenState, OrderingOff, PromptPayConfig, Shop } from "../contracts/index.ts";
import { isOrderable } from "./pricing.ts";

const loyaltyComplete = (s: Shop): boolean => s.loyaltyEnabled === true && Object.values(s.loyalty).every((v) => v !== null);
const promptPayOffered = (s: Shop): boolean => s.promptPay !== null && s.promptPay.accountName !== null;
const menuIsEmpty = (c: Content): boolean => c.menu.items.length === 0;
const nothingOrderable = (c: Content): boolean => !c.menu.items.some((i) => isOrderable(c.menu, i));

/** CONTRACTS 3.3. `placeholders` (D-6, the preview only): an unknown address, location or pickupEnabled does not stop pickup. */
function offersPickup(s: Shop, placeholders: boolean): boolean {
  if (s.pickupEnabled === false) return false;
  return placeholders || (s.pickupEnabled === true && s.address !== null && s.location !== null);
}

function offersDelivery(s: Shop): boolean {
  const { radiusMeters, minimumSatang, fee, cashOnDelivery } = s.delivery;
  if (s.location === null || radiusMeters === null || minimumSatang === null || fee === null) return false;
  return cashOnDelivery === true || promptPayOffered(s);
}

/** The first reason that applies, in the order of the type. */
function orderingOff(c: Content, openState: OpenState): OrderingOff | null {
  const { menu, shop, build } = c;
  if (menuIsEmpty(c) || (build === "final" && menu.ownerApprovedOn === null)) return "menu_not_ready";
  if (shop.name === null) return "shop_not_ready";
  if (nothingOrderable(c)) return "nothing_orderable";
  if (openState.kind === "closed" && shop.orderingWhenClosed !== "allow") return "closed";
  return null;
}

/** CONTRACTS 3.4. */
export function getCapabilities(c: Content, openState: OpenState): Capabilities {
  const { shop } = c;
  const pickup = offersPickup(shop, c.build === "preview");
  const delivery = offersDelivery(shop);
  const reason = orderingOff(c, openState);
  return {
    ordering: reason === null ? { on: true } : { on: false, reason },
    pickup, delivery,
    cashPickup: pickup,
    cashDelivery: delivery && shop.delivery.cashOnDelivery === true,
    promptPay: promptPayOffered(shop),
    handoff: shop.lineAccountId === null ? "copy_only" : "line",
    loyalty: loyaltyComplete(shop),
    map: shop.location !== null && shop.map !== null,
    openState,
  };
}

const isScanned = (p: PromptPayConfig): boolean =>
  p.verified !== null && p.verified.target === p.target && p.verified.accountName === p.accountName;

/** What is missing for the launch. Always judged by the rules of the final build, whichever build asks. */
export function launchReadiness(c: Content): LaunchGap[] {
  const { menu, shop } = c;
  const gaps: LaunchGap[] = [];
  const add = (field: string, effect: LaunchGap["effect"]): void => { gaps.push({ field, effect }); };
  const ifNull = (o: object, prefix: string, effect: LaunchGap["effect"], ...only: readonly string[]): void => {
    for (const [k, v] of Object.entries(o)) if (v === null && only.includes(k)) add(`${prefix}${k}`, effect);
  };

  if (shop.promptPay === null) add("promptPay", "feature_off");
  else {
    if (!isScanned(shop.promptPay)) add("promptPay.verified", "fails_final_build");
    if (shop.promptPay.accountName === null) add("promptPay.accountName", "feature_off");
  }

  if (menuIsEmpty(c) || nothingOrderable(c)) add("menu.items", "ordering_off");
  if (menu.ownerApprovedOn === null) add("menu.ownerApprovedOn", "ordering_off");
  if (shop.name === null) add("name", "ordering_off");
  ifNull(shop.privacy, "privacy.", "ordering_off", "contact", "noticeApprovedOn");

  // D-13: ordering is on GrabFood, so a missing address, pin or pickup fact never stops ordering on this site.
  ifNull(shop, "", "feature_off", "address", "location", "pickupEnabled");
  ifNull(shop.delivery, "delivery.", "feature_off", "radiusMeters", "minimumSatang", "fee", "cashOnDelivery");

  ifNull(shop, "", "feature_off", "phone", "hours", "orderingWhenClosed", "lineAccountId", "loyaltyEnabled", "map");
  if (shop.loyaltyEnabled !== false) {
    ifNull(shop.loyalty, "loyalty.", "feature_off", "earnBasis", "stampsPerUnit", "minSubtotalSatang", "stampsForReward", "rewardSatang", "expiry");
  }
  return gaps;
}
