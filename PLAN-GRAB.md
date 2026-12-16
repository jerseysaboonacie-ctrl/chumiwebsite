# PLAN-GRAB: checkout hands off to GrabFood (D-13)
Written 2026-12-05. Ponytail rule: do the smallest complete change, and delete rather than add. D-13 overrules everything older: PLAN-STAGE6/7, CONTRACTS §14/§15, D-10/11/12, and every pickup, delivery, payment and LINE part of PLAN.md.

## 1. What we are building
`/checkout` shows two things: the order summary as it is today (Summary and Lines, with each line's qty, choices and site price, plus the subtotal) and a bar.
- The bar holds one primary link-button **"Order now on Grab" / "สั่งเลยผ่าน Grab"**: `<a data-testid="grab-order" href={GRAB_URL} target="_blank" rel="noopener noreferrer" onClick={copy}>`. Under it are `grab.after` and `grab.hint`.
- **Why an `<a>` that opens a new tab:** the copy starts inside the tap itself, synchronously. iOS Safari needs that. The browser then follows the link, so nothing has to call `window.open` after an await, which a pop-up blocker would stop. On phones the Grab universal link still hands over to the Grab app. The site tab stays on checkout with the list, so the customer can come back to read or copy it again. A same-tab link would lose the list. The new-tab link matches the existing Header and Hero Grab links.
- **Copy:** `try { navigator.clipboard.writeText(text).catch(fail) } catch { fail() }`. `fail()` shows a read-only, pre-selected `<textarea data-testid="copy-fallback">` with the text and `grab.copyFailed`. A trimmed copy of OrderLayer's CopyFallback is enough. This matters: the Wi-Fi preview runs on plain HTTP, where `navigator.clipboard` does not exist.
- **"Saved on the device":** the cart already persists in localStorage, so it *is* the saved order. **Do not empty the cart** on the Grab tap. The customer can open checkout again and tap again. Nothing new is stored. Building an `Order` record is not a small reuse: `buildOrder` and `readOrder` require a name, a pickup/delivery choice and a payment method.
- **Orders page and order history:** they go. Delete the Orders section, `/orders`, `/order/:id` and OrderLayer, because no new orders are made. The order page is where the LINE handoff and the PromptPay QR lived. Old `chumi:` order records stay readable by `device.ts`, and "Clear my data" wipes them. The site was never deployed, so no real customer has any.
- **Copy text:** the customer's current language, no prices (Grab's prices are its own), the same choice formatting as GrabSheet:
  `Chumi order:\n2 × Brown Sugar Boba (Large; Sweetness: 50%; Toppings: Pearls)\n1 × Thai Milk Tea`
  - TH heading: `ออเดอร์ Chumi:`. Names and labels come through `say()`.
  - Make it a pure `grabText(lines: readonly OrderLine[], lang: Lang, heading: string): string` in new `src/app/grabText.ts`. Pass the heading in from `t("grab.textHeading")`, because I-03 forbids literal text in the source. Move GrabSheet's `items` mapping into it.
- **The gate stays as it is:** checkout shows the Grab button only when today's conditions hold, which are `menuShown`, a non-empty cart with no changed lines, and `caps.ordering.on`. The empty-cart and changed-cart views stay. `getCapabilities` does not change (see Risks).

## 2. Delete (about 75 files)
- `worker/` (whole folder); `src/remote/` (4); `src/contracts/remote.ts`, plus its line in `src/contracts/index.ts`; `src/app/remote/` (7).
- `src/app/layers/StatusLayer.tsx`, `src/app/sections/ShopPage.tsx`, `src/map/RiderMap.tsx`, `src/app/GrabSheet.tsx`.
- Checkout and order UI from Stages 1–5 that nothing can reach any more: `src/app/layers/OrderLayer.tsx`, `OrderSteps.tsx`, `ShopStatus.tsx`, `src/app/sections/Orders.tsx`, `src/app/place.ts`, `src/app/orderEvents.ts`, `src/app/DeliveryPoint.tsx`, `src/app/Field.tsx`, `src/app/Stamps.tsx`.
- `src/payments/` (4; PromptPay QR; nothing imports it once OrderLayer and StatusLayer are gone).
- `src/handoff/handoff.ts`, `orderText.ts`, `delivery.ts` (LINE handoff, order text, delivery fee). Keep `hours.ts`, `bangkok.ts` and an `index.ts` that exports only `getOpenState`.
- Unit tests: `tests/unit/worker/` (all), `tests/unit/remote/` (3), `tests/unit/app/remote-*.ts` (6, including remote-support.ts), `tests/unit/place-rollback.test.ts`, `tests/unit/payments/` (4), `tests/unit/handoff-line.test.ts`, `tests/unit/handoff-delivery.test.ts`, and `tests/unit/content/remote-strings.test.ts` (its replacement is in §5).
- e2e: `stage7.spec.ts`, `delivery.spec.ts`, `payments.spec.ts`, `handoff.spec.ts`, `loyalty.spec.ts` (stamps were only earned by placing an order), `support/qr.ts`.

## 3. Edit (about 35 files)
- **`src/app/layers/CheckoutLayer.tsx`:** rewrite down to about 60 lines. Keep `Summary` and the `CheckoutLayer` guards. Swap `OrderForm` for `GrabCheckout({ lines })`: the summary, a subtotal row from `computeTotals(lines, 0, 0)`, and the bar from §1. Drop every remote, form, map, loyalty and club import.
- **`route.ts`:** `SectionId` without `"orders"`; `LayerKind = "item" | "cart" | "checkout"`; drop the `shop` View; trim `viewOf`.
- **`router.ts`:** take `orders`, `order`, `shop` and `status` out of `Route`; drop `/orders` from `PAGES`; drop the `remoteOn` import and the `/shop`, `/status` and `/order/` matching. Those paths become not-found.
- **`Page.tsx`:** drop the imports and cases for OrderLayer, StatusLayer, ShopPage and Orders; drop `<Orders />` and the `view.kind === "shop"` branch; the `pane` is `item:id` or `route.page`.
- **`Layer.tsx`:** `ORDER` keeps only item, cart and checkout.
- **`App.tsx`:** in `title()`, drop the status, shop and order cases; remove the `hidden` noindex effect; remove the form state (below).
- **`context.ts`:** delete `FormState`, `EMPTY_FORM`, `form`, `setForm` and `resetForm`. Their only users were checkout, DeliveryPoint and Privacy.
- **`Header.tsx`, `Footer.tsx`:** remove the `/orders` link, plus `ListIcon` if it is left unused. Keep the Grab links.
- **`sections/Privacy.tsx`:** drop the remote imports, `clearRecords`, the remote Part and `resetForm`; always show `privacy.device`.
- **`src/map/MapFrame.tsx`:** drop the `rider` and `riderLabel` props, the rider effect and their deps.
- **`src/map/index.ts`:** drop RiderMap.
- **`map.css`:** delete the `.chumi-map-rider` rules.
- **`src/app/app.css`:** delete the whole "Stage 6" layer (about lines 861–893) and `.shop-status-head`. Then grep each checkout/order class (`group-head`, `group-n`, `order-top`, `order-state`, `data-parts`, row 21, and so on) and delete the ones no `src/` file uses any more.
- **`src/handoff/index.ts`:** export only `getOpenState`.
- **`src/contracts/testIds.ts`:** add `grabOrder: "grab-order"` and reuse `copyFallback`. Other unused IDs stay.
- **`src/vite-env.d.ts`:** delete the `ImportMetaEnv` line (`VITE_API_BASE`, `VITE_OPN_PUBLIC_KEY`).
- **Strings, both files, kept in step:**
  - **Delete** every `remote.*` key; every `shop.*` key except `shop.namePlaceholder`; `privacy.remote*`, `privacy.deviceRemote`; `checkout.payMethod*`, `checkout.tm*`, `checkout.card*`, `checkout.redirectNote`, `checkout.payThaiDraft`; and every `grab.*` key except `grab.hint`.
  - **Add:**
    - `grab.order`: "Order now on Grab" / "สั่งเลยผ่าน Grab"
    - `grab.after`: "Your order is copied. Grab opens Chumi's store: add the same items, choose your address and pay in Grab." / "คัดลอกรายการแล้ว Grab จะเปิดร้าน Chumi ให้ เลือกเมนูเดียวกัน เลือกที่อยู่ และชำระเงินใน Grab"
    - `grab.textHeading`: "Chumi order:" / "ออเดอร์ Chumi:"
    - `grab.copyFailed`: "Copying did not work here. Select the list below and copy it yourself." / "คัดลอกอัตโนมัติไม่ได้ กรุณาเลือกรายการด้านล่างแล้วคัดลอกเอง"
  - **Reword** `privacy.device`, `privacy.send`, `privacy.keep` and `privacy.clearExplain` (EN and TH) so they say: the cart and language stay in this browser; the tap copies the list to your clipboard and opens Grab; Grab takes your address and payment under Grab's own terms; the site sends nothing. No mention of LINE, orders or name/phone.
  - Older Stage 1–5 keys that nothing uses now (`order.*`, `qr.*`, `orders.*`, `pin.*`, `stamps.*`, most `checkout.*`, `title.order(s)`, `nav.orders`) **stay**: strings.test.ts pins several of them (LN-13, P-27, families). Pruning them is a later clean-up.
- **`package.json`:** remove `worker:dev`, `worker:migrate` and `worker:deploy`; `"typecheck": "tsc --noEmit"`.
  - Optionally, `npm uninstall qrcode-generator jsqr`. If that needs the network, leave both. Keep `pngjs`: stage3 and support/test use it.
- **`eslint.config.js`:** drop `"**/.wrangler"` and `"worker/dist"` from `ignores`. `tsconfig.json` needs no change; `worker/tsconfig.json` goes with the folder.
- **`tests/unit/architecture/imports.test.ts`:** remove `remote` and `payments` from `MODULES`, `MAY` (including app's list), `PURE` and the test loop.
- **`tests/unit/content/literals.test.ts`:** remove `payments` from the module list.
- **Docs:**
  - CONTRACTS.md: one line under the §14 heading and one under §15: `> Superseded by D-13 (2026-12-05): ordering and payment are on GrabFood; kept for the record.`
  - PLAN.md: its first lines point here (done).
  - PROGRESS.md: one short entry.

## 4. Old pieces kept on purpose
- Menu, ItemLayer and the customizer, CartLayer, the 3D boba, Header/Hero Grab links, FindUs, ShopMap and **PinPicker**. PinPicker is no longer used by the app, but `tests/harness/map.tsx` and map.spec M-06 test it. Removing it is a later, separate clean-up.
- `src/order` (pricing, cart storage, capabilities; `buildOrder` and `transition` become unused but are tangled with their tests), `src/loyalty`, `src/core`, every contract except `remote.ts`, `device.ts` order storage, the club and `/counter` (preview only), and `scripts/check-content.mjs` and `check-dist.mjs` (they check the PromptPay ID only if shop.json has one).
- Content data (`shop.json`, `menu.json`) stays untouched. Nothing forces a change.

## 5. Tests
- **New `tests/unit/app/grabText.test.ts`:**
  - EN and TH output for one line with a variant and two groups, with several options joined by ", ".
  - Plain items with no variant and no choices.
  - A qty of 2 or more.
  - Several lines in cart order, one per line.
  - No ฿ or digits-with-baht anywhere.
  - The heading comes first.
- **New `tests/unit/content/grab-strings.test.ts`, replacing remote-strings:**
  - The `grab.*` keys exist in both files, and the Thai values contain Thai letters.
  - `grab.order` is exactly the owner's text in EN and TH.
  - **Claim guard:** no value in either file matches `/added to|transferr|moved to|synced|sent to grab|in your (grab )?basket|เพิ่ม.*แล้ว|ย้าย.*แล้ว|โอน|ตะกร้า.*Grab/i`, scanning all keys, not only `grab.*`.
  - No `remote.`, `shop.` (except namePlaceholder) or `grab.` key used literally in `src/app` is missing.
  - The existing strings.test parity tests cover TH/EN completeness.
- **New `tests/e2e/grab.spec.ts`:**
  - Add `grab: string[]` to `World` in `support/test.ts`, and route `nav && u.hostname === "app.grab.com"` to push the URL and answer `204`. No real network.
  - Test 1, in EN and TH: grant the clipboard (`clipboard(page)`); `add(page, SINGLE)` → cart → checkout. The summary is visible, and there is no fulfilment, payment, name or phone field and no `place-order`. Tap `grab-order` while waiting for `popup`. Then the clipboard text equals `grabText` for that cart (assert the exact lines), `world.grab` holds `https://app.grab.com/s/TF5QDukv`, the cart still has the line after a reload, and tapping again copies the same text.
  - Test 2: with `navigator.clipboard.writeText` made to reject through `addInitScript`, `copy-fallback` shows the same text.
  - Test 3: the `visibleText` of checkout has no claim (the same regex).
- **e2e specs to edit.** Rule: delete every test that places an order or uses pickup, delivery, payment, QR, LINE, `/order/` or `/orders`. A kept journey that ended in an order now ends at `grab-order`.
  - `journeys`: delete E-01, E-02, E-04, E-05, E-07 checkout/QR, E-08 and E-14 "order dropped". Keep E-03, the E-07 builder test, E-09 (trim), E-14 seen-price and E-18.
  - `states`: delete the E-10/E-11 delivery and pickup tests, the E-12 order-page tests, SG-06, "E-12 a closed order", "E-16 checkout fields", and the E-20 order-page and pickup tests. Keep clear-my-data and the not-found test. E-17: cut the order steps.
  - `preview`: delete E-15 and the B-09 order-page test.
  - `final-build`: B-10 means "reaches the Grab button".
  - `language`, `motion`: end their journeys at `grab-order`.
  - `stage4` S4-12: drop the orders-band half.
  - `support/app.ts`: drop `details`, `pickup`, `place`, `orderId`, `pin`, `delivery`, `storedOrder`, `plantedOrder`, `ordersValue`, `orderText`, `lineText`, `lineHref` and `state` once they are unused; remove `/orders` and `/order/…` from `ROUTES`.
  - `stage3`, `stage5`, `live-price`, `map`: no change expected.

## 6. Checks the coder must run (in order, all green except S5-5a, a known pre-existing failure)
```
export PATH="$HOME/.local/node/node-v24.22.3-darwin-arm64/bin:$PATH"; cd /Users/navy/Downloads/Chumi
npm run typecheck && npm run lint && npm run test:unit
npm run build:e2e && npx playwright test -c /private/tmp/claude-501/s/065904240595/scratchpad/pw.config.mjs
npm run build:preview   # refreshes dist-preview, served on 127.0.0.1:4455
grep -rnE "remote|worker|VITE_API_BASE|VITE_OPN|GrabSheet|RiderMap|StatusLayer|ShopPage|OrderLayer|/orders|payments" src tests package.json eslint.config.js   # expect only intended hits
```
Afterwards, check by hand on the 4455 preview: build a drink, open checkout and tap the button. A Grab tab opens. Paste somewhere to see the list in EN and TH.

## 7. Risks
- **Final-build gate:** `caps.ordering.on` still needs a shop name and approved privacy, plus pickup or delivery data. Until shop.json has the address, location and `pickupEnabled`, the final build shows "ordering off" with no Grab button (the Header/Hero Grab links still work). Freeing the gate from pickup/delivery is one line in `getCapabilities`, but it is a contract change. Ask the owner; it is not part of this plan.
- **Clipboard on plain HTTP** (the LAN preview): there is no clipboard, so the fallback textarea shows instead. On a real HTTPS deploy the copy works.
- **The cart is kept after the tap:** a returning customer sees the old cart and empties it by hand. That is intended (it is the saved order).
- The club/`/counter` (preview only) lists device orders, and none will be made now, so it shows an empty list. Leave it until the owner decides on the club.
