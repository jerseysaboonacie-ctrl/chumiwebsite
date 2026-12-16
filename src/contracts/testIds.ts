/** CONTRACTS 12.4. A name ending in Prefix is completed by the id, index, field, or `groupId-optionId`. */
export const TEST_IDS = {
  appRoot: "app-root", langSwitch: "lang-switch", menuItemPrefix: "menu-item-", itemPicture: "item-picture",
  itemUnavailable: "item-unavailable", menuComingSoon: "menu-coming-soon",
  // `preview-banner` must not be in any byte of the final build: it is the type PreviewBannerTestId below, not a value here.
  variantPrefix: "variant-", optionPrefix: "option-", qty: "qty", itemPrice: "item-price", addToCart: "add-to-cart",
  cartLink: "cart-link", cartLinePrefix: "cart-line-", priceChanged: "price-changed", acceptPrices: "accept-prices",
  cartSubtotal: "cart-subtotal", fulfilmentPickup: "fulfilment-pickup", fulfilmentDelivery: "fulfilment-delivery",
  payCash: "pay-cash", payPromptpay: "pay-promptpay", fieldName: "field-name", fieldPhone: "field-phone",
  fieldAddress: "field-address", fieldNote: "field-note", errorPrefix: "error-", privacyLink: "privacy-link",
  openPinPicker: "open-pin-picker", pinPicker: "pin-picker", pinConfirm: "pin-confirm", pinCancel: "pin-cancel",
  useMyLocation: "use-my-location", locationOnly: "location-only", checkPointLink: "check-point-link", quote: "quote",
  total: "total", placeOrder: "place-order", orderingOff: "ordering-off", orderId: "order-id", orderState: "order-state",
  orderTime: "order-time", orderText: "order-text", orderTextTranslated: "order-text-translated", lineLink: "line-link",
  copyText: "copy-text", copyFallback: "copy-fallback", grabOrder: "grab-order", saysSent: "says-sent", closeOrder: "close-order", qr: "qr",
  qrSave: "qr-save", qrSaveFailed: "qr-save-failed", qrAmount: "qr-amount", qrUnavailable: "qr-unavailable", stamps: "stamps", useReward: "use-reward",
  openState: "open-state", shopMap: "shop-map", gestureHint: "gesture-hint", mapFallback: "map-fallback",
  directionsLink: "directions-link", clearData: "clear-data", clearConfirm: "clear-confirm", storageNotice: "storage-notice",
  bootFailure: "boot-failure",
} as const;
/** Kept out of TEST_IDS on purpose, so that its value cannot reach the final bundle through the shared object. */
export type PreviewBannerTestId = "preview-banner";
