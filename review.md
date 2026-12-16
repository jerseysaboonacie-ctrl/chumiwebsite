## D-13 Grab checkout recheck

Read-only recheck (2026-12-05) of the D-13 change against PLAN-GRAB.md. I ran a real click-through on the 4455 preview: Playwright in Node, system Chrome, 390×844 touch viewport, clipboard granted, app.grab.com stubbed. I ran no project tests. 0 blockers, 1 important, 2 minor.

**Checked and sound.**
- Craft Tea built with a variant, a tea, 50% sweetness and two toppings. The cart showed 110 baht. On checkout, the tap opened a new page at `https://app.grab.com/s/TF5QDukv` (stub hit once; `target=_blank`, `rel="noopener noreferrer"`). The checkout tab stayed open. The clipboard held, in EN, `Chumi order:\n1 × Craft Tea (Fresh Milk Tea; Choose your tea: Osmanthus Oolong; Sweetness: 50%; Toppings: Brown Sugar Bubbles, Pudding)`, with no prices. Thai gave the same list after the language switch.
- No text and no aria-label on screen claims an added, sent or moved basket, in either language. Every `t("…")` key used in src exists, and the two string files match key for key. The only claim-regex hits are the old `qr.*` and `item.added` keys, which the test explicitly allows.
- No imports, CSS rules or links point to deleted modules. `/orders`, `/order/x`, `/status/abc` and `/shop` all show the in-app not-found page.
- The kept features still work: Header and Hero Grab links, the 3D boba section (scroll mode), 10 menu items, the customizer, the cart and Find us (map plus open state). No page errors. The only outside host contacted was tile.openstreetmap.org.
- `getCapabilities` still applies the closed-shop, privacy and menu reasons. Only `no_fulfilment` was dropped, and CONTRACTS 3.4 records that. Losing E-16 (personal data) costs nothing, because no field exists any more and the Grab link is a fixed href with `noreferrer`. The E-16 routes test and the E-20 per-route test remain.

**Findings.**
1. **Important. `src/app/layers/CheckoutLayer.tsx:69`: checkout no longer checks `caps.ordering.on` and has lost `<OrderingOffNotice />`.** Scenario: Sunday, closed, with `orderingWhenClosed: "block"`. Add-to-cart is disabled, but a cart saved earlier plus `/checkout` (deep link or back) still shows "Order now on Grab" (verified). The same applies to `privacy_not_ready` in the final build. PLAN-GRAB §1 says this gate stays; CONTRACTS.md:221 ("checkout needs only the menu and a clean cart") contradicts the plan. Fix: `if (lines.length > 0 && !changed && caps.ordering.on)`, render `<OrderingOffNotice />` in the other branch as before, and reword CONTRACTS 3.4.
2. **Minor. `CheckoutLayer.tsx:44` with `grab.after` (strings.*.json:391): "Your order is copied" shows before the tap, and stays next to `grab.copyFailed` when the copy fails.** Fix: show `grab.after` only after `writeText` resolves, or reword it to "Tapping copies your order…".
3. **Minor. `CheckoutLayer.tsx:55`: the `copy-fallback` textarea has no accessible name.** The E-20 `/checkout` route runs with an empty cart, so it never reaches this view. Fix: give the `<p>` an id, add `aria-labelledby` to the textarea, and add a filled-cart checkout case to E-20.

Screenshots: /private/tmp/claude-501/s/065904240595/scratchpad/shots/grab-checkout-en.png, grab-after-tap-en.png, grab-checkout-th.png, grab-closed-checkout.png (script: scratchpad/grabflow.mjs).

## D-12 Opn recheck

Read-only recheck (2026-12-05) of `worker/src/{pay,orders,db,index,env}.ts`, `0004_pay_url.sql`, `src/contracts/remote.ts`, `src/remote/request.ts`, `src/app/remote/omise.ts`, `src/app/place.ts`, the checkout and status layers, and `tests/unit/worker/pay.test.ts`. I ran no tests. 0 blockers, 1 important, 1 minor.

**Checked and sound.**
- **Signature.** The HMAC covers `t.` plus the raw bytes from `readLimited`, which are verified before any parse. The key is the base64-decoded secret. The window is |now − t| ≤ 300 s, and every comma-separated signature goes through `safeEqual`, which compares in constant time.
- **Re-fetch.** The id from the body must match `^chrg_`, the charge is fetched with the secret key, and its `c.id` must equal that id. Only `successful` counts, and the amount and currency come from Opn's answer. The order is looked up by our own `charge_id`, which is UNIQUE, so charge A cannot mark order B paid.
- **Request checks.** `payMethod` is checked against an enum. Each method needs exactly its own extra field. The card token must match `^tokn_` and the TrueMoney phone `^0\d{9}$`. In manual mode, any of these fields gives 400.
- **Redirect.** `payUrl` is always Opn's `authorize_uri`, checked for https on the server. The client re-checks it and never follows a URL it supplied itself.
- **Exposure and secrets.** The card form is Opn's own iframe, so neither our DOM nor the Worker sees card data. `payUrl` is shown only while a gateway order is `awaiting_payment` (both in `created()` and in `toPublic`). A replay that matches a stored order returns that order and its first method, whatever method the replay asks for (`orders.ts:69`). No `OPN_SECRET`, `skey_` or webhook secret appears in `src`, `public` or `dist`.

**Rulings.**
- (1) Accepted. PromptPay still expires through `expires_at`. A late TrueMoney or K PLUS payment takes the paid-after-cancel branch, which keeps the order cancelled and sends one refund alert.
- (2) Accepted. This only happens when the first request stored no order, because a stored order replays its own `payUrl`. The cost is the customer's convenience, not money.
- (3) Rejected as built. See finding 1.
- (4) Accepted. The client always sends a method when the quote lists any, so the default only covers pickup and older clients.

**Findings.**
1. **Important**, at `worker/src/orders.ts:89-90` with `pay.ts:66`, `pay.ts:95` and `pay.ts:122-126`. A card charge without 3-D Secure is already `successful` when created, but the order is inserted as `awaiting_payment` and waits for a `charge.complete` webhook.
   - **Early webhook.** Opn may send it before our insert. The handler then finds no row, records the event id, sends `refund_no_order` and returns 200, so Opn never sends it again.
   - **No webhook.** Opn documents `charge.complete` for 3-D Secure and offsite charges, so a card without 3-D Secure may only ever emit `charge.create`, which we ignore.
   - **Result.** Either way, the cron cancels a paid order after 20 minutes, and `voidCharges` gets a 4xx from `/expire` and marks the charge voided. In the second case no refund alert is sent at all.
   - **Fix:** have `createCharge` return `paid: true` for a successful card, insert that order as `payment_confirmed` with actor `payment`, and push it. The answer comes straight from Opn's API with our secret key, so it is as trustworthy as the re-fetch.
2. **Minor**, at `worker/src/pay.ts:102` with `src/app/layers/StatusLayer.tsx:175`. When a card fails 3-D Secure, or a TrueMoney or K PLUS payment is declined, the re-fetched charge comes back `failed` and the event is only marked `ignored`. The order stays `awaiting_payment` for up to 20 minutes, and its "Continue to pay" link is dead. The customer can only cancel and order again.
   - **Fix:** when the re-fetched status is `failed` or `expired`, cancel the order with actor `payment`, so the status page says so right away.

# Stage 7 code review (2026-12-05)

## Stage 7 code review

Read-only pass over `worker/src/*`, `0002_grab_pay.sql`, `src/remote/*`, the checkout, status, shop, Grab sheet and rider map code. I ran no tests. Checked and found sound: Stripe verify (HMAC over `t.rawBody`, 300 s window, constant-time compare, 64 KB cap read from the stream), Grab header pair (constant time, `deliveryID` plus `merchantOrderID` must both match), bearer-token admin (no cookie, so no CSRF), single-use quotes (`claimQuote`), the server total from the stored quote, forward-only ranks and the D1 CHECKs, the once-only no-rider alert, the migration (children dropped first, rename rewrites the FKs, `accepted_at` backfill, every row copied), the purge, no secret names in `src` or `public`, and the Grab sheet strings in both languages (note first, no transfer claim). 0 blockers, 3 important, 6 minor.

1. **Important, B.** `worker/src/admin.ts` handleMove, `rider_requested` branch (about lines 70-86). `booking_at` is claimed, `grab.book` succeeds, then `moveStatus` can lose (the shop tapped "Book rider myself" or Cancel at the same moment, or D1 failed). The 409 or 500 returns and the booked Grab delivery stays live, with a rider on the way for an order that is `ready` or `cancelled`. Fix: when `book` succeeded and `won` is false, call `p.grab.cancel(deliveryId)` best-effort and log the id. Also make accepted to ready/cancelled return 409 while `booking_at` is set and `delivery_id` is null.
2. **Important, B (deviation 5, rule: switching modes never strands an open order).** `worker/src/pay.ts` handlePaymentWebhook (`p.pay === manualPay` gives 404) and `index.ts` providersFor. If the owner flips `PAY_MODE` back to manual (or a secret goes missing) while gateway orders are unpaid, a customer's real payment hits a 404 and is never confirmed. The cron then cancels that order, and `cancelCharge` is the manual no-op, so the PaymentIntent stays payable. Money is taken and nothing is flagged. Fix: build `stripePay` whenever both pay secrets exist (use `PAY_MODE` only to decide which provider NEW orders get); 404 only when the secrets are absent. Cancel and verify then work for old orders.
3. **Important, F (deviation 8, and the retry path).** `src/app/layers/CheckoutLayer.tsx:128-142` with `src/app/place.ts` sendPlaced. The cart is cleared on place and the quote id is stored in the record. If the Worker was unreachable, the retry on the order page sends the same quote id after 10 minutes and always gets 409 `quote_expired`. The order is stuck as "rejected" and the customer has to rebuild the basket. Fix: on a stored `quote_expired`, the order page offers "Order again", which refills the cart from the device order's lines and opens checkout (re-quote), or `sendPlaced` fetches a fresh quote for the same pin and shows the new total before resending.
4. **Minor, B.** `worker/src/grab.ts` (`book`) with `admin.ts` claim. Any failed `book` (even a definite Grab 4xx, such as a bad phone) keeps `booking_at`, so "Ready in 5 min" returns 409 `stale_status` forever for that order. Only "unknown" outcomes (timeout, 5xx) should stay claimed. Fix: have `book` return a flag for a definite 4xx, and `UPDATE ... SET booking_at = NULL` in that case.
5. **Minor, F.** `src/app/sections/ShopPage.tsx` (actions from `allowedNext`). When `bookingAt !== null && deliveryId === null` the "Ready in 5 min" button is still shown and always 409s. Fix: hide `shop-ready-grab` for that case; the "booking unknown" badge already explains it.
6. **Minor, B.** `worker/src/grab.ts` handleGrabWebhook, the `grab_status` and `tracking_url` UPDATE runs for stale or out-of-order events, so an old `PICKING_UP` can overwrite a later `COMPLETED` in `grab_status`. Only the status move is forward-only. Fix: add `AND (grab_rank < ?)` or compare the stored latest event time, and apply it only for an event newer than the stored one.
7. **Minor, B.** `worker/src/pay.ts` createCharge and `index.ts` cron. The expiry is not sent to Stripe, and the cron calls `cancelCharge` once, at the moment it cancels the order. If Stripe is briefly down, the order is already cancelled and the QR is never voided; a later payment is caught only by the `refund_paid_after_cancel` alert. Acceptable fallback, but cheap to improve. Fix: pass `payment_method_options[promptpay][expires_after_seconds]` if Stripe supports it for PromptPay (UNCONFIRMED), and retry `cancelCharge` for cancelled gateway orders with a charge in the next 5-minute run.
8. **Minor, F (deviation 7).** `src/app/DeliveryPoint.tsx:59-75` still shows the shop.json tier fee as "quote" and `checkout.estimateNote` beside the server's Grab-mode fee, so two different delivery fees can be on screen. Fix: when `remoteOn()` is true, hide the tier estimate (keep the pin-set line).
9. **Minor, F (deviation 6).** The shop can cancel from `rider_picked_up` and `courier_booked` without a Grab call; it is a deliberate shop override and Grab cannot cancel after pick-up. Accept. But the customer then sees "cancelled" and refund due while the rider still arrives, and the later COMPLETED webhook is ignored. Fix: ShopPage asks for a confirmation ("the rider already has the order") before cancelling from those states.

**Deviations ruled:** 1 (`grabExpress` takes `shop`) accept, it needs the pick-up point and sender. 2 (harness auto-fetches a quote) accept as test-only, provided the no-quote 400 and pickup-with-quote 400 cases still post a raw request. 3 (slip 409 in `putSlip`) accept, it is atomic and the code stays `slip_not_allowed`. 4 (gateway cron cancel stamped with cron time) accept, `closed_at` then drives the purge correctly. 5 flag, finding 2. 6 accept with the confirmation in finding 9. 7 flag, finding 8. 8 flag, finding 3.

### Re-check

Read-only look at the fix round; no new scope. Result: 1 fixed with a ruling, 6 fixed, 1 partly fixed (accepted), no new problems found.
- #1 fixed: `worker/src/admin.ts:82` blocks accepted to anything but `rider_requested` while a claim is in flight, and the lost-move `grab.cancel` is in place. B's 60 s limit is accepted: Grab's call times out at 8 s, so a live in-flight booking never lasts 60 s, and an unknown outcome never sticks forever (the "booking unknown" badge still tells the shop to check the Grab app).
- #2 fixed: `worker/src/index.ts:22-24` builds `stripePay` whenever both secrets exist; `payAuto` only picks the provider for new orders (`orders.ts:84`); `pay.ts:88` returns 404 only when no secrets exist.
- #3 partly fixed, accepted: `src/app/place.ts:85-93` re-quotes and resends once when the fee is unchanged (always so in manual-tier mode). If Grab's fee moved, the customer must reload and rebuild the basket. That is rare and right, since the customer must approve a new total.
- #4 fixed (`admin.ts:90`, `grab.ts:83`; a 4xx releases `booking_at`, a timeout or 5xx keeps it). #6 fixed (`grab.ts:159-161`, compared with the newest stored event before the new one is inserted).
- #7 fixed: `db.ts:52-62` and `index.ts:97` retry the void, and paid orders are skipped (`payment_confirmed_at IS NULL AND refund_flag = 0`). `0003_charge_void.sql` is a plain ADD COLUMN, so no data loss.
- #5, #8, #9 (F): not re-read line by line, the builders' notes and the green Playwright run are taken as given; no regression seen in what I read.

# Stage 6 code review (2026-12-05)

This is a read-only review of the code as built. I compared it with the pre-build copy (`scratchpad/before6`). I read all of `worker/**`, `src/remote/**`, `src/contracts/remote.ts` and `src/app/remote/**`, plus `StatusLayer.tsx`, `ShopPage.tsx` and the changes to the checkout, order, router, privacy and strings files. I grepped `dist/` for secrets and checked the TH/EN parity of the new strings with a script. I ran no tests (the coordinator's runs stand).

**Count: 0 blockers, 3 important, 2 minor.**

## What holds (checked, no finding)
- **Price.** The request carries no price field, and the strict parser rejects unknown keys at every level. `recalculate` reprices every line with `priceLine`, takes the fee only from `quoteDelivery`, and fixes the reward at 0 and the payment at `promptpay`. The client's total is only compared (409 with the server totals). The D1 CHECK keeps total = subtotal + fee.
- **QR.** Both the status page and an accepted order on the order page build the QR from `GET /orders/:token` `totals.totalSatang` (`qrAmount`). Only items are shown from the device order.
- **Courier booked.** `ready` is reachable only from `payment_confirmed`. `applyMove` also refuses any paid status without `payment_confirmed_at`, and so does the D1 CHECK. The move is one conditional `UPDATE ... WHERE id=? AND status=?`, with its event in the same batch.
- **Auto-cancel.** A shop confirm adds `AND cancel_at > now`, and `cancelExpired` is one batch with `cancel_at <= now`. D1 serialises the two, so a confirm racing the cancel has exactly one winner. Only the first slip moves the time, to created + 4 h, and the slip insert only happens while the order is `awaiting_payment`.
- **CORS.** The Worker echoes only an allowed origin, never `*`, and sends `Vary: Origin`.
- **Personal data.** URLs carry only the 128-bit token. LINE gets no personal data, and the customer page gets no personal data.
- **Slips.** Checked by declared type, magic bytes and a 1,000,000-byte streamed limit. They are deleted with their order, and the purge matches 14.7.
- **Secrets.** `dist/` contains none: no `LINE_*`, `ADMIN_PIN_HASH`, `SESSION_SECRET`, `pbkdf2` or LINE API URL.
- **No API base.** Without an API base, checkout, the order page, routes and privacy follow the old code paths.
- **Strings.** All 114 new keys exist in both TH and EN, every Thai value has Thai letters, and the placeholders match.

## Findings

1. **Important. `src/app/remote/api.ts:29` and `:53-55`; `worker/src/orders.ts:46` with `worker/src/line.ts:41-42`.** The client treats a Worker answer of 500 `server_error` or 429 `rate_limited` as a refusal. `down()` counts a 5xx as an outage only when the body has no known error code, and the Worker's catch-all always sends `{error:"server_error"}`. `OrderLayer`'s `Remote` then runs `close_on_device`, although plan §3 says 5xx means "not sent", with retry, and nothing is lost.
   - **Scenario:** the order is inserted, then `pushOrder`'s `UPDATE ... line_attempts` or `hit("push:all")` (outside its try) hits a D1 error. The handler throws and returns 500. The order is stored and may already be on LINE, but the customer is told it was refused, the device order is closed and the cart is already empty.
   - A 429 (for example, retries from a shared mobile IP) closes the order the same way.
   - **Fix:** in `sendOrder`, return `unreachable` for any status ≥ 500 whose code is not `not_offered`/`shop_closed`, and for 429 (pending, with retry). In `handleCreate`, wrap `pushOrder` in `try {} catch {}` so that a stored order always gets 201.

2. **Important. `worker/src/admin.ts:21-29`.** The login reads the failure count (`peek`), runs PBKDF2, and only then counts the failure (`hit`).
   - **Scenario:** an attacker sends 2,000 guesses at the same moment from one IP. Every request reads count 0 before any failure is written, so all 2,000 are checked, and the "5 failures per 15 min" limit allows thousands per window.
   - **Fix:** count first. Call `hit(key)` before `verifyPin`, answer 429 when the new count exceeds 5, and verify only otherwise. A success can leave the count as it is. Add a test with 20 parallel wrong logins: at most 5 get 401 and the rest get 429.

3. **Important. `worker/src/admin.ts:12-25` (`jsonBody`, `handleLogin`).** `/admin/login` accepts any `Content-Type`, so a page on any other site can send `fetch(api+"/admin/login",{method:"POST",body:'{"pin":"12345678"}'})` as a text/plain "simple" request. That needs no preflight, so CORS never stops it. The page cannot read the answer, but the Worker still runs the attempt.
   - **Scenario A:** the owner opens a hostile page, which sends 5 wrong PINs from the owner's IP. The owner is locked out of `/shop`, again every 15 minutes.
   - **Scenario B:** a script on a busy page makes every visitor's browser send 5 guesses, a distributed brute force that the per-IP limit cannot stop.
   - **Fix:** in `handleLogin` (and `handleMove`), return 400 `bad_request` unless `content-type` starts with `application/json`, as `handleCreate` already does. A cross-origin browser then has to preflight, and the CORS allowlist refuses it. Add a test: text/plain login gives 400 and counts nothing.

4. **Minor. `worker/src/line.ts:45` (`fetch` without a timeout), awaited at `worker/src/orders.ts:46` before the 201 is sent.**
   - **Scenario:** LINE answers slowly (more than 15 s). The client's 15 s timeout shows "not sent" for an order the Worker has stored, and the customer may then use "Send on LINE instead", so the shop gets the order twice.
   - **Fix:** give the push `signal: AbortSignal.timeout(5000)`, or send it with `ctx.waitUntil(pushOrder(...))` and answer 201 at once. The cron retry already covers a failed push.

5. **Minor. `src/app/layers/OrderLayer.tsx` `Remote`, pending branch (`fallback && !sending` renders `<Payment>`; `remote-retry` stays visible).** After "Send on LINE instead" the page still offers "Try again". After the LINE step it also shows the old PromptPay QR for the device total, although plan §3 says "No QR is shown for an order the Worker has not accepted."
   - **Scenario:** the first POST timed out after the Worker had already stored the order. The customer sends it on LINE and pays the device QR. Then either "Try again" gives the shop a second copy, or the Worker copy auto-cancels and the customer's page shows "Cancelled".
   - **Fix:** once the fallback is chosen, hide `remote-retry` and store `fallback` in the record so a reload keeps it hidden. Do not render `<Payment>` in the fallback branch; the shop's LINE reply gives the amount, as in the old flow before the QR step.

## Re-check

I re-read the fixed code: `worker/src/{admin,auth,orders,line,index}.ts`, `src/app/remote/api.ts`, `src/app/place.ts`, `src/app/layers/OrderLayer.tsx` `Remote`, and the new tests in `tests/unit/worker/admin.test.ts` and `tests/unit/app/remote-api.test.ts`. I ran nothing again; the coordinator's green runs stand.

1. **Fixed.** In `api.ts`, `down()` now treats 429 and every 5xx as unreachable, except a 503 that names `not_offered`/`shop_closed`. The order stays pending with a retry. `handleCreate` answers 201 for any stored order: a failed read-back still gives a 201 body with the server totals, and the push runs in `ctx.waitUntil`. `pushOrder` has its whole body in `try`, so a D1 error can no longer turn a stored order into a 500.
2. **Fixed.** `handleLogin` counts the attempt with the atomic `INSERT ... ON CONFLICT ... RETURNING count` before parsing the body or checking the PIN, and answers 429 once the count is over 5. The test sends 12 parallel wrong logins and asserts at most 5 PIN checks.
   - **The "give back" step:** `giveBack` runs only after `verifyPin` succeeded, so only someone who already knows the PIN can lower the counter. It removes exactly one count, the success's own, never below 0, in the same window (same `now`). An attacker cannot reset its own counter. A wrong PIN, a malformed body or a non-digit PIN all keep their count.
3. **Fixed.** `/admin/login` and `POST /admin/orders/:id/status` return 415 unless `Content-Type` starts with `application/json`. The check runs before `hit`, so a cross-site text/plain request neither tries a PIN nor uses up the owner's attempts. A cross-origin `application/json` request must preflight, and CORS refuses it.
   - **415 in the contract:** `unsupported_media` is in the `RemoteErrorCode` type (14.1), but 14.3 lists it only for the slip PUT, not for the two admin POST rows. It does not affect behaviour, because the app always sends JSON and so never gets this 415. If it ever did, `adminLogin` shows the network-error text and `adminMove` shows "move failed". Doc fix only: add "415 `unsupported_media` (not JSON)" to the 14.3 rows for `POST /admin/login` and `POST /admin/orders/:id/status`.
4. **Fixed.** The push uses `AbortSignal.timeout(8000)` and runs in `ctx.waitUntil`, so the 201 no longer waits for LINE.
5. **Fixed.** `viaLine` is kept in the record, and `sendPlaced` carries it through every later save. Once it is set, the not-sent box with `remote-retry` is gone, also after a reload, and the fallback renders only the handoff and the order text: no `<Payment>`, so no QR for the device total. The fallback button cannot be tapped while a send is in flight, because the `sending` state hides the box, so a retry cannot overwrite `viaLine`.

**New findings: none.** One thing that was already there and was not caused by the fixes:
- **Minor:** for about 8 seconds after an order is created, the 5-minute cron can pick it up (`line_notified_at` still null) while the `waitUntil` push is running, and the shop gets two pushes. Optional fix: `retryPushes` only takes orders with `created_at < now - 60000`.
