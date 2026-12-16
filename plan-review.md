# Stage 7 plan review (2026-12-05)

## Stage 7 plan review

Fresh critic, one pass. Read PLAN-STAGE7.md, CONTRACTS 0.23 and section 15, and the Stage 6 `db.ts`, `orders.ts`, `index.ts` and migration 0001. The owner's rules are mostly covered: modes with manual fallback, a stored quote, signed webhook for PAID, forward-only ranks, a 5 km cap, the Grab sheet wording tests and the 30-day purge. Ownership between B and F is clean. The 0002 table rebuild is sound (children dropped first, `defer_foreign_keys`, a copy test). Findings, ranked (2 blockers, 7 important, 2 minor):

1. **Blocker. 15.3 "Admin status" / plan §3, §5 (`grab.book` before the UPDATE).** Book then write is not atomic. Two taps on "Ready in 5 min", or a timeout where Grab did create the delivery, book twice and leave an orphan paid rider with nothing in D1 (the second UPDATE loses; a failed D1 write after a successful book is the same). `merchantOrderID` dedupe is UNCONFIRMED. **Fix:** claim first with a conditional UPDATE to a `booking_at` column (or write `delivery_id` = `pending:<orderid>` from `accepted` only), then call book, then finalize. A timeout or error leaves "booking unknown, check the Grab app" on the shop page and never auto-retries. Test: two concurrent taps give one `book` call, and a book timeout is not retried.

2. **Blocker. 15.5 `PayProvider`, §2 cancel, `cancelExpired`.** There is no way to void a charge. A customer cancel or the 15-minute auto-cancel leaves the PromptPay QR payable (QR expiry control is UNCONFIRMED). The customer then pays a cancelled order, which the plan treats as an alert plus a manual refund. Separately, `cancelExpired` is unconditional on payment state, so a payment at 14:59 with a delayed webhook is cancelled at 15:00. Also, `moveStatus` has a `cancel_at > now` guard that the `payment` actor must bypass, and the plan does not say so. **Fix:** add `PayProvider.cancelCharge(chargeId)` (Stripe: cancel the PaymentIntent), called best-effort on customer cancel and on auto-cancel. Cron-cancel gateway orders only after `cancel_at + 5 min` grace. `moveStatus` skips the late guard for actor `payment`. Test each.

3. **Important. 15.3 webhooks / §8 `pay.test.ts` ("unknown charge", "amount mismatch").** Money taken with no matching order (charge created, then the D1 insert failed; or amount mismatch while the order is still `awaiting_payment`) returns 200 silently or leaves `payment_confirmed_at` unset. The order then auto-cancels with no refund-due flag. **Fix:** an unknown or mismatched paid event stores its `chargeId` in `webhook_events.detail`, sends one LINE refund alert and, for a mismatch, sets an `orders.refund_flag`. `refundDue` = cancelled and (`payment_confirmed_at` or `refund_flag`). Test: an unknown charge raises one alert.

4. **Important. §6 and Gate 4.3 vs owner rule "No rider in 10 min: a LINE alert".** The alert only fires when `grab.cancel` returns `cancelled`/`gone`, on a 5-minute timer (10 to 15 min). If Grab is down (`unavailable`) or answers `too_late`, there is no alert at all. A stuck `rider_requested` order is silent. **Fix:** at `status_at + 10 min` send one "no rider yet" alert (a `no_rider_alerted_at` flag, a separate conditional UPDATE) whatever `cancel` returns, and run that check on a 1-minute cron or on every `GET /admin/orders`. The state move can stay as planned. Test: at 10:00 with `unavailable` there is one alert and no move.

5. **Important. §5 Grab authenticity.** The only check is two static headers, UNCONFIRMED against Grab's real scheme. The owner requires verified authenticity, and a leaked header pair would let a forger send COMPLETED for any known delivery id. **Fix:** make this a gate for `live`: "`GRAB_MODE=live` stays blocked until the Grab authentication scheme is confirmed in sandbox." On `COMPLETED` and `FAILED` also compare `deliveryID` with the stored one and require `merchantOrderID` = order id (add to `grab.test.ts`). Add a note that the shared secret must differ between sandbox and live.

6. **Important. §3 `POST /quote` and 15.3 quote use.** A quote is not single-use and not bound to the cart. One quote id can create many orders in 10 minutes, each booked at a fee Grab did not quote. Quote calls reach Grab's quote API 30 times an hour per IP, and IPv6 users can rotate addresses (the Stage 6 review's /64 point also applies here). **Fix:** `quotes.used_order_id`, with a conditional UPDATE at order insert (replay of the same order id is allowed). A global `quote:all` limit of about 300/h. Test: the second order on the same quote gets 409 `quote_expired`.

7. **Important. §2 "Grab outage" / "Book rider myself".** The owner's "shop gets a manual-booking button" appears only after `no_rider`. `book` failure leaves `accepted`, so the shop must tap "Book rider myself" and then "Ready" and the tracking link: three steps for a Grab outage. Acceptable. But `courier_booked` needs a pasted link, and in `rider_requested` the shop has no manual path, only cancel. **Fix:** allow `rider_requested` and `rider_assigned` to `courier_booked` for the shop after `grab.cancel` succeeds (the same rule as shop cancel), or document that the shop must cancel and the customer must re-order. Test it.

8. **Important. §4 retention vs 15.6.** A `no_rider` order cancelled by the customer after a late payment, or any `cancelled` order with refund due, keeps name, phone and address until the purge rule for `cancelled` fires. Refund-due orders should not be purged before the shop records the refund. **Fix:** purge refund-due orders 30 days after `closed_at` as normal, but show the refund-due badge only for 30 days, and state in `privacy.*` that the refund must be done within that time. Add a purge test for a refund-due order.

9. **Important. §8 `grab.test.ts` / `pay.test.ts` races.** No test covers the webhook-versus-cron or webhook-versus-shop races that the conditional UPDATEs exist for. **Fix:** add three tests: (a) the cron's `cancel` returns `cancelled` while a PICKING_UP webhook lands first, so the order ends `rider_assigned` and no `no_rider` event is written; (b) shop cancel from `rider_requested` racing a CANCELED webhook gives one `cancelled`/`no_rider` result and a 409 or retry; (c) a payment webhook racing the customer cancel leaves a cancelled, refund-due order with one alert.

10. **Minor. §3 webhook raw body (64 KB).** Enforce the cap while reading the stream, not by trusting `Content-Length`. **Fix:** `grab.test.ts` / `pay.test.ts`: a body of 65,537 bytes sent chunked gives 413 before the signature check.

11. **Minor. Idempotency-Key = order id (15.5).** The order id is only about 30 bits and client-made. A colliding id from another customer makes Stripe return an idempotency error or, with identical params, the first customer's PaymentIntent. **Fix:** use `orderId + ":" + sha256(token)[0..8]` as the key, or generate the PI key from the server token hash.

Over-engineering: none to cut for a blocker. If scope must shrink, drop `RiderMap` and the rider position columns (`rider_lat`, `rider_lng`, `rider_at`): the "Track on Grab" link already gives the live map, and the position only updates on status changes.

# Stage 6 plan review (2026-12-05)

Fresh critic, one pass. I read PLAN-STAGE6.md, CONTRACTS 0.22 and section 14 (plus 0.4-0.6, 0.16, 3, 4.5-4.7, 5, 7.7, 12), research-summary section 3-8, and checked these source files: `src/order/{build,capabilities,index}.ts`, `src/handoff/orderText.ts`, `src/app/place.ts`, `vite.config.ts`, `vitest.config.ts`, `tsconfig.json`, `eslint.config.js`, `package.json`, `tests/unit/architecture/imports.test.ts`, `tests/fixtures/content/shop.json`, `src/content/shop.json`, `tests/e2e/support/app.ts` and the e2e specs that call it. I tried two things: `node:sqlite` works in Node 24.22.3 and in this repo's vitest 5.1 (a CHECK constraint is enforced in plain Node, and an in-memory query ran inside vitest in a probe test, which I then deleted), and PBKDF2-SHA256 with 100,000 iterations took 7 ms in Node on this Mac.

Claims that hold: `buildOrder` and `quoteDelivery` can be reused as they are (with the inputs in finding 7); the existing tiered fee, radius and minimum cover the zone options (3.1 needs the last tier = radius, and options A, B and C all meet that); the wrangler `[define]` is enough because `__BUILD__` is only read inside storage functions the Worker never calls; `src/order` and `src/handoff` do not import `@content-data` or `__CONTENT_REVISION__`; vitest already maps `@content-data` to the fixtures, which have delivery tiers and PromptPay set.

Count: **3 blockers, 10 important, 2 minor.**

1. **Blocker. Plan §1 "Fail-closed" and §2.1 (delivery radio only "when `caps.delivery` and the API base is set").** The test build's fixture shop has delivery set up (tiers, `cashOnDelivery: true`, PromptPay), and today's e2e specs order delivery through the LINE handoff with no API base: `tests/e2e/support/app.ts` `delivery()` is used by journeys, states, language, motion and payments, and `language.spec.ts:33` and `states.spec.ts:114` tap `fulfilment-delivery` directly. If the radio is hidden whenever the base is empty, those tests fail, which breaks the plan's own "existing tests stay green". **Fix, replace §2.1's first sentence and the §1 fail-closed line with:** "While `apiBase()` is null, checkout, delivery, cash on delivery and the order page behave exactly as today (LINE handoff, payment per `caps`). Only when `apiBase()` is set does a delivery order use the Worker: PromptPay only (`pay-cash` hidden for delivery), no reward, and `remote.sendNote` instead of `checkout.nothingSent`. Pickup is unchanged in both cases." Add to §3 "final": "The lead puts the delivery values into shop.json in the same release that sets `VITE_API_BASE`. Otherwise `final` would offer the old LINE delivery."

2. **Blocker. Plan §5 (worker/tsconfig, types `@cloudflare/workers-types`), §6, §9 step 2 (`npm run typecheck`, `npm run lint`).** The root `tsconfig.json` includes `tests`, and its types are `["vite/client","node"]`. `tests/unit/worker/*.test.ts` import `worker/src/*`, so the root `tsc` follows those imports into code that uses the ambient Workers globals (`D1Database`, `ExecutionContext`, `ScheduledController`). Those globals do not exist under the root config, and adding them would clash with the DOM lib. So `npm run typecheck` fails, and neither builder may edit `tsconfig.json`, `package.json` or `eslint.config.js`. On top of that, `wrangler dev` writes `worker/.wrangler/` (bundled JS and local D1 files), which `eslint .` will lint. **Fix, add to §5 Builder B:** "`worker/src/env.ts` declares the minimal structural types the Worker uses (the D1 `prepare/bind/first/all/run/batch` subset, `ExecutionContext.waitUntil`, `ScheduledController.cron`) and imports no ambient Workers types. `worker/tsconfig.json` includes `../src/vite-env.d.ts` for `__BUILD__`." Add to §5 Lead: "`tsconfig.json` unchanged. `package.json` `typecheck` becomes `tsc --noEmit && tsc -p worker --noEmit`. `eslint.config.js` ignores `**/.wrangler`. wrangler is installed (with the owner's yes) before B's first `wrangler deploy --dry-run`."

3. **Blocker. CONTRACTS 14.7 bullet 2 vs plan §2.7 and the §6 `purge.test.ts` line.** 14.7 deletes any order that is "Not closed and `created_at` older than 30 days". The plan deletes only unpaid ones, and the test asserts "open paid order never deleted". B cannot satisfy both. With the plan's version, a paid order nobody ever closes keeps the customer's data forever (owner rule 4). The test also says "rate-limit rows deleted with it", but rate-limit rows do not belong to an order. **Fix, CONTRACTS 14.7 bullet 2 becomes:** "Status `awaiting_payment` and `created_at` older than 30 days: deleted. Any other open order: kept until the shop closes it, but deleted unconditionally once `created_at` is older than 90 days. The shop page marks orders open for more than 2 days." **Plan §2.7 and the purge test:** "unpaid 31 days deleted; paid open 31 days kept, 91 days deleted; slip and status_events go with the row; `rate_limits` rows older than 24 h deleted by the same run."

4. **Important. Plan §6 `secrets.test.ts`.** "all of `worker/` and `src/` contain no ... `pbkdf2$` string" can never pass: `worker/src/auth.ts` must parse the `pbkdf2$sha256$` prefix and `worker/scripts/hash-pin.mjs` prints it. "All of `worker/`" also takes in the lead's local `worker/.dev.vars` (a real local hash) and `worker/.wrangler/`. **Fix:** "The test forbids a complete hash, regex `pbkdf2\$sha256\$\d+\$[A-Za-z0-9+/=_-]{16,}\$[A-Za-z0-9+/=_-]{32,}`, and any literal assigned to `LINE_CHANNEL_TOKEN`/`ADMIN_PIN_HASH`/`SESSION_SECRET`. It skips `worker/.dev.vars` and `worker/.wrangler/`. `.dev.vars.example` holds placeholders only."

5. **Important. Plan §2.4, §7, CONTRACTS 14.3 slip row and 14.5, gate §3 "Note on LINE".** (a) Every slip upload sends a LINE push, and a single order may upload 10 slips an hour (240 a day), so one person can use up the monthly free push quota in a day. Fake `POST /orders` (10 per hour per IP, and unlimited across IPv6 addresses) does the same. (b) LINE counts a push to a group once per member (LINE's pricing page counts messages per recipient). The gate recommends a staff group and says "each order uses about two", which hides that multiplier. **Fix:** 14.3/14.5: "Only the first slip of an order pushes to LINE; replacements do not. IP keys use the /64 for IPv6. A global `push:all` limit of 60 pushes per day; past it, orders are still stored and shown on the shop page, but no LINE push is sent." Gate note: "A message to a group counts once per member, so 2 messages per order times the number of people in the group. With the free plan, send to one person."

6. **Important. Gate §3 "The LINE user or group ID" row.** Reading an ID "from the first message you send the account" needs a webhook endpoint (plus the channel secret to verify it). 14.3 has no such endpoint and no builder owns one, so this step cannot be done as written. **Fix, replace the row's last two cells:** "The owner's own user ID: LINE Developers Console, your channel, Basic settings, 'Your user ID' (starts with U). Add the Official Account as a friend on that phone so it can message you. A staff group would need an extra webhook; not in this stage." In 14.6, state that `LINE_TO` is a `U...` user ID.

7. **Important. Plan §4 `recalculate`, §3 "Rejected (4xx)", CONTRACTS 14.1/14.3.** `buildOrder` needs inputs the plan does not name, and the error codes do not line up. (a) `Content.build`: the Worker may not read `__BUILD__` (secrets test), and with `build` "final" the menu (`ownerApprovedOn` is null today) and privacy gates apply. (b) `payment` must be fixed to `"promptpay"` and `rewardSatang` to 0. With the fixture's loyalty on, a client that applied a reward gets 409 forever after its stamps were redeemed (`place.ts:42-52`). (c) Cart lines must be built with `seenUnitSatang` = the current `priceLine` unit price and `variantId` resolved (0.8 h), otherwise every order is `lines_changed`. (d) `BuildError` has codes 14.1 does not have (`ordering_off`, `bad_name`, `bad_phone`, `bad_address`, `bad_note`, `pin_required`, `fulfilment_unavailable`, `payment_unavailable`, `lines_changed`, `empty_cart`, `overflow`, `unexpected_field`), yet the recalculate test expects `unexpected_field`. (e) A preview Worker refuses orders at night, while the preview site allows them (0.16 h, `App.tsx:51`). (f) On a stale deploy, "confirm again (new id)" fails the same way forever. **Fix, add to plan §4 and CONTRACTS 14.3:** "`BUILD` is a wrangler var (`final`; `preview` in `[env.preview]`; tests pass `test`). recalculate builds `Content` with it, applies the preview `orderingWhenClosed: "allow"` exactly as App.tsx does, and passes `payment: "promptpay"`, `rewardSatang: 0`, `seenUnitSatang` from `priceLine`. Mapping: `unexpected_field`/schema → 400 `bad_request`; `bad_name|bad_phone|bad_address|bad_note|pin_required|empty_cart|line_invalid|lines_changed|overflow` → 422 `line_invalid` (rename it `invalid_order`); `outside_radius`, `below_minimum` → 422; `total_changed` → 409 with totals; `ordering_off|fulfilment_unavailable|payment_unavailable` → 503 `not_offered`; closed → 503 `shop_closed`. The recalculate test expects `bad_request` for a price field." F: "In remote delivery `use-reward` is hidden and the reward is 0. On 409 `total_changed`, if F's own recalculated total still differs from the server's, show 'The menu was updated, reload the page' with a reload button, not 'confirm again'."

8. **Important. Plan §5 F edits `OrderLayer.tsx`, §2.4.** The device order is saved as a normal `prepared` PromptPay delivery order. Today's order page then offers the LINE link, copy text and, after that step, the QR for the **device** total (`OrderLayer.tsx:30`, CONTRACTS 7.7). A customer whose order the Worker accepted can therefore also send it on LINE (a duplicate order) and pay the device amount. **Fix, add to §3 and §5:** "For an order the Worker accepted (store record present, not pending), `/order/:id` shows no handoff section, `line-link`, `copy-text` or `qr`, only the 'Track delivery' link to `/status/:token`. Only a pending (not sent) order shows `remote-retry` and `remote-line-fallback`." Add to `delivery.spec.ts`: "after 201, `/order/:id` has no `line-link`, `copy-text` or `qr`."

9. **Important. Plan §6 `remote-qr.test.ts` (owner's required test "QR amount = drinks + fee").** As written, it feeds `recalculate`'s total into `createOrderQr` and checks the same number back. That runs none of F's code: it fails before the build only because B's stub throws, and it passes as soon as B is done, even if the status page used the device total. **Fix:** "F puts the amount choice in a pure helper `qrAmount(p: PublicOrder): Satang` in `src/app/remote/` that StatusLayer uses. The test checks it against 100 seeded carts (`recalculate`: subtotal + fee). In `delivery.spec.ts` the mocked GET returns a total 1 baht higher than the device order's, and the decoded `status-qr` amount (jsQR) must equal the mocked server total."

10. **Important. CONTRACTS 14.5 and 0.22 c(4), owner rule 4.** The LINE text includes the `buildOrderText` customer block (name, phone, address, map pin link). Those copies stay in the shop's LINE chat for good, outside the 30-day purge. Also, no builder owns the privacy text that 14.7 requires: F may add only `remote.*` and `shop.*` keys. **Fix, 14.5:** "The LINE text contains the order id, items, fee, total, distance and 'ข้อมูลลูกค้าดูที่หน้าร้าน {SHOP_PAGE_URL}/shop'; no name, phone, address, note or pin. Build it from `Order` lines and totals, not from the `buildOrderText` customer part." Plan §5 F edits: "`privacy.*` keys in both strings files: the stored fields, 30 days, the contact, and that the shop passes name, phone and address to the courier it books." Lead: a strings test for these keys, if one pins the privacy text.

11. **Important. Plan §8 "Rate limit" (login 20 failures/hour across all IPs → 429 for everyone).** Anyone can send 20 wrong PINs an hour and keep the owner locked out of `/shop` all day. Meanwhile the per-IP limit on a full IPv6 address is easy to get around. **Fix:** "Per-IP keys use the /64 for IPv6. When the global limit is reached, an IP (or /64) with no failure in the last 24 h still gets 3 tries. PIN at least 8 digits. admin.test adds: global limit reached, clean IP with the right PIN gets 200; IP that has failed gets 429."

12. **Important. Plan §4 (AR-01 line), §5 ownership.** (a) B adds `remote` to MODULES/MAY/PURE but not to `MAY.app.modules`. If F imports `src/remote/index.ts` at run time (for example `validTrackingUrl` for the tracking field, which the plan's "both builders ... import only `src/remote/index.ts`" invites), AR-01 fails, and F may not edit that test. (b) F's `chumi:remote:${__BUILD__}` key is not in the contracts `StoreKey` union (`src/contracts/storage.ts`, not in B's edit list). **Fix:** "B's edit to `imports.test.ts` also adds `remote` to `MAY.app.modules` and `MAY.remote = contracts, core, order, handoff`. B also edits `src/contracts/storage.ts` (adds `"remote"` to `StoreKey`). 0.22 b adds 4.7 (StoreKey), 12.3 (routes `/status/:token`, `/shop`) and 12.4 (new test ids) to its overruled list."

13. **Important. Gate §1 last line and §4.2.** "You can change the numbers later without rebuilding anything but one setting" is wrong. The fees are in `shop.json`, which is bundled into both the site and the Worker, so a change means rebuilding and redeploying both together; otherwise every order is refused with 409 (plan §4 "Stale deploys"). §4.2 offers "unpaid orders cancel after 2 hours, we add it as a small extra", but no builder, status rule or test covers it. **Fix:** Gate §1: "Changing the numbers later means one edit and redeploying the site and the order service together (a few minutes, done by us)." In §4.2 add: "If yes, B adds it to the 5-minute cron (`awaiting_payment` with no slip, older than 2 h → `cancelled`, `status_events.from_status` kept), with a purge test case. Without your answer we build no auto-cancel." Also add to Gate §3: "The fee follows the map pin the customer places; if the written address is far from the pin, call the customer before booking."

14. **Minor. Plan §8 "PIN" (PBKDF2 100,000, "free plan is enough").** It took 7 ms in Node on this Mac. The Workers free plan allows 10 ms CPU per request, so a login can fail with error 1102 on Cloudflare's servers. **Fix:** "`hash-pin.mjs` takes `--iterations` (default 100000) and the hash string carries the count. The lead times a login on the deployed Worker; on a 1102 the owner rehashes with 50000. The rate limit is the real protection for a short PIN."

15. **Minor. Plan §6 admin/orders tests, §7.** "Stale `expectedStatus` 409" and "slip refused once payment is confirmed" only hold under concurrency if each is one conditional statement. Otherwise a slip PUT racing a confirm leaves slip bytes after the confirm (14.7) or double-applies a move. **Fix, add to §5 B `db.ts`:** "A move is `UPDATE orders SET ... WHERE id=? AND status=?expected`, checking `meta.changes = 1`, in the same `batch` as the `status_events` insert and `DELETE FROM slips`. A slip insert is `INSERT ... SELECT ... WHERE EXISTS (SELECT 1 FROM orders WHERE id=? AND status='awaiting_payment')`."

---

# plan-review — Chumi website, Stage 1

Fresh critic, 2026-11-29. Reviewed CONTRACTS.md (SHA-256 `229ec224…`) and PLAN.md (`96f440a0…`). Only this file was written in the project.

## Verdict: APPROVE WITH CHANGES
3 Blockers, 13 Major, 9 Minor. The core is sound: satang money, PromptPay, honest status, quoted order text. The Blockers are fixable on paper before the gate. Much of the rest is machinery the brief does not ask for (Cut list).

## What I ran, and what I only read
**Run** (throwaway scripts; the npm registry was contacted for public package names only):
- My own PromptPay code from CONTRACTS 7.1–7.2 against research §2: 16 rows, 15 distinct payloads, 17 ID spellings, all exact. CRC check value 29B1. 26 edge IDs through `normaliseTarget`.
- My own `getOpenState` from 6.4: 6 instants around a Sat 18:00–02:00 shift, a special closed Sunday, 24/7, and a special date 70 days out.
- Haversine and `roundPin` at 1, 3 and 5 km, pins due north of the shop only.
- `sanitiseText` as written: 200,000 seeded strings from a small alphabet.
- `buildLineUrl` on LINE's published example (exact), and link length for one identical order in three language mixes.
- Leaflet 1.9.4 touch in Chromium 1255, Pixel 5 emulation, one run per cell. **Not** Safari, **not** a real phone.
- PLAN §2: all 21 pinned versions exist and are at least 15 days old. vite 8.4.0 is 3 days old, typescript-eslint needs `<6.1.0`, and Playwright 1.65.1 uses Chromium 1255: all three PLAN claims are true.
- Research §2 ID scan of leaflet, react, react-dom and qrcode-generator files, with a planted positive control. A built bundle was not scanned.

**Looked at:** all three menu pages and all 13 cutouts; pages 2–5 zoomed 2x, pages 6–7 at full size.
**Read only:** everything else. **Not checked:** LINE, banking apps, real phones, Thai law, the official PromptPay standard, whether Thai translations are good.
**Where I could be wrong:** I share the documents' reading of PromptPay, so my agreement with them is not proof; H-1 is.

## Blockers
**1. The test author builds and verifies the same code.** CONTRACTS 0.7, 12.1; PLAN 3.13 items 4–5, R-12.
- Problem: one author writes the validators, money, `normaliseTarget` and storage envelope **and** their tests, which then "start green". That breaks "whoever builds never verifies" and is not tests-first. The same author also performs the mutation proof offered as the remedy.
- Example: the author reads 1.4 wrongly, writes `mulSatang` and MO-01 with the same mistake, and everything is green.
- Fix: contracts hold types and constants only. Put the executable parts in `src/core/**`, built by a separate builder in a wave of its own, red first. A–F may import `src/core`. Delete the S, MO and SG exceptions in 3.13.

**2. No test compares the shipped menu with the owner's menu.** PLAN S-12, E-15, E-21, DoD-1.
- Problem: all price tests use fixtures; S-12 only checks that production content is valid.
- Example: menu.json says Pink Milk 65, or leaves out Grass Jelly, or sets `name.th` to the English name. Every listed test passes and DoD items 5 and 6 fail. 11.4's Thai-script rule covers the strings files only.
- Fix: the test author, not A, writes a golden table from the **pictures**. S-13: names, prices, deltas and group bindings equal it, with nothing extra. S-14: menu `th` text contains Thai script, apart from an allowlist (`0%` etc.).

**3. The documents contradict D-4.** PLAN §1 Out ("visual design and animation (Stage 2)"); CONTRACTS 2.5; S-03 (rejects `image`).
- Problem: the owner asked for cropped pictures and simple animation in Stage 1. A builder cannot comply without breaking the contract, and no test covers either.
- Fix: keep menu.json free of images. Add `src/content/images.ts` (A): a map from `itemId`, `itemId/variantId` or `groupId/optionId` to a file in `public/img/`. Test that every key and file exists. A missing picture shows nothing. Correct the Out list; allow CSS transitions only, off under `prefers-reduced-motion`.

## Major
**4. Choices printed without a price may become unorderable.** CONTRACTS 2.2.
- Example: the teas, fruits and sweetness levels have no printed price. If A records `null`, no option is selectable, the required group cannot be met, and Craft Tea and Fruit Tea cannot be ordered.
- Fix: say in 2.2 that `0` means "a choice at no extra charge" and `null` means "price unknown". The owner confirms on the menu sheet that these choices are free.

**5. `Option` cannot hold "Taste: musky".** CONTRACTS §2. It has only a label, so the printed taste lines (M-9) have nowhere to go. Fix: add `description: Bilingual | null` to `Option`.

**6. Tap-to-activate does not meet "map drags/zooms on phone".** CONTRACTS 10.2; PLAN M-01, E-06, H-3. Measured:

| Setting | One finger | Two fingers | Pinch | Extra code |
|---|---|---|---|---|
| Inactive (the contract) | page scrolls 194 px | nothing | nothing | button, states, 2 test IDs |
| `dragging:false, touchZoom:true` | page scrolls 203 px | map moves | zoom 14→17 | none |
| `dragging:true` | map moves, page does not scroll | map moves | zoom 14→17 | none |

- Fix: two-finger pan and pinch, always on, with a bilingual hint; mouse drag stays on for desktop. Delete `map-activate` and `map-done`. One finger will **not** move the map, so the owner must accept this reading of "drags" (decision 6).

**7. An accepted order expires before it can be paid.** CONTRACTS 4.6, 4.6.1.
- Example: order at 10:00, shop accepts at 12:05, customer taps "ready to pay" → `expired`, no QR. They must order again, and the shop holds a duplicate.
- Fix: delete expiry. Show the order's date beside the QR so an old one is recognisable; the 7-day purge stays.

**8. The QR is hidden until the customer says the shop replied.** CONTRACTS 3.3, 7.7. The brief does not ask for this. It does protect against paying for sold-out or undeliverable drinks, so it is a trade, not a mistake. Fix: show it after the LINE step with one line of advice ("wait for the shop's reply before paying"), drop the `qrTiming` switch and the forcing rule in 6.6. Owner decides (decision 5).

**9. "Thai item names, because the photo's text is what staff match against" is false.** CONTRACTS 8.2, decision 10. The menu is English only; Thai names would be our own unapproved translations.
- Example: staff get "ชานมอัสสัม" and look for it on a menu that says "Assam Milk Tea".
- Fix: the order text uses the printed English names with Thai labels. Drop `ownerCopyLang`.

**10. Order links are long, and nobody knows LINE's limit.** CONTRACTS 8.3, 8.6. Same order, full template, two toppings per drink, Thai names as length placeholders:

| Drinks | Thai labels + Thai names | Thai labels + English names | All English |
|---|---|---|---|
| 1 | 3,854 | 3,236 | 1,131 |
| 3 | 5,788 | 3,934 | 1,703 |
| 8 | 10,623 | 5,679 | 3,133 |

- Fix: finding 9 cuts 8 drinks by almost half. Also drop the open-state, distance and customer-language lines. Keep the counts and end marker: they reveal truncation.

**11. LINE is off until switches are set.** CONTRACTS 3 (`line.verifiedOn`, `maxUrlChars`), 3.3, 8.6. Result: H-2 needs a doctored copy of the site. Fix: cut both; the LINE link works as soon as the account ID is set, the copy button is always beside it, and H-2 tests a long order. If H-2 finds a limit, add it then as one constant.

**12. A failed network check blocks orders.** CONTRACTS 4.1, 4.5.3; C-02, E-18, B-08.
- Example: the menu is loaded, the signal drops at checkout, and even a copy-text cash order is refused.
- Fix: cut `/revision.json`. Repricing (4.5.1–2, 4.5.4) stays, and the revision stays in the order text. Residual risk: a tab left open during a price change sends an old price, which the shop can see.

**13. Stamps are not in the brief I was given.** CONTRACTS §9, 1.4, 3; module D. Goal, rules, DoD and D-1 to D-4 do not mention them. Fix: move §9, part D, L-01–L-09, the reward steps of 1.4 and payment `none` to a later stage. **If the owner's full request asked for stamps, keep them, off by default**; I cannot see that from the files.

**14. Delivery is switched off whenever map tiles fail.** CONTRACTS 5.4, E-11. Research §5: tile access may be withdrawn at any point, so one provider could stop all deliveries. Fix: with tiles down, accept geolocation of 100 m accuracy or better plus a "check this point in Google Maps" link. The written address is required anyway.

**15. PLAN and CONTRACTS disagree about test PromptPay IDs.** PLAN S-11, Guard 1, Guard 3 against CONTRACTS 3.2, 4.1.
- S-11 and Guard 1 want the validator to reject them; 3.2 says "not the runtime". Guard 3 scans `dist` for all; 4.1 excludes the repeated-digit ones. A builder cannot satisfy both.
- Fix: one rule, in `check-dist.mjs`: normalise the shop.json target and compare it with a script-only list. Drop the `dist` byte scan for IDs and the S-11 clause; keep the `ZZFIX` and `test-` scan.

**16. Adding one sentence of UI text stops the build.** CONTRACTS Appendix, 11.1; PLAN §4. Fix: A owns the two strings files and adds keys on request; the key type is derived from `strings.en.json`. Parity, placeholder and Thai-script tests stay.

## Minor
**17. `sanitiseText` is not idempotent as written** (8.4, LN-05). 9,299 of 200,000 strings failed; for example `"e‍́"` changes on the second pass. Fix: replace controls, delete Cf/Co/surrogates, **then** NFC, whitespace, quotes, marks, trim: 0 failures of 200,000. Stop deleting Cn: it depends on the browser's Unicode version (reasoned, not run).
**18. Lookalike quotes** (8.4): `＂` U+FF02 survives (run). Real lines cannot be forged, but add U+FF02, U+201F, U+2033.
**19. PromptPay typos pass** (7.1, validateShop). `0212345678` and `1234567890123` (bad check digit) are accepted. Fix, production validator only, since research vectors fail these rules: 10 digits must start 06/08/09 (from memory, confirm) and 13 digits must pass the ID check digit. The 13-digit against 66-form handling is right: `0066812345678` → `ambiguous`, `66812345678` → mobile.
**20. 24/7 shops** (6.4). "Beyond the 60 days" is unclear: the merged interval ends 2027-01-29 00:00, after now + 60 days but at the edge of the generated range. Fix: an interval reaching the end of the range gives `changesAt: null`; add to T-11. All midnight-crossing cases I ran were right.
**21. Radius boundary** (5.3). Rounding accepts up to half a metre over: raw 3000.043 m passes a 3000 m radius. Harmless; say so, so F-02 tests the rounded value.
**22. Storage** (4.7; reasoned). One bad order erases all 20, and a phone clock set 8 days ahead purges every order permanently on start. Fix: drop only the bad order; purge on write only.
**23. Status scan** (4.6.3). A plain substring scan flags "already" because it contains "ready" (run). Fix: match whole words in English.
**24. `mulSatang` reports quantity 100 as `not_integer`** (§1). Add `bad_qty` to `MoneyError`.
**25. Stale text.** PLAN Facts ("none supplied"), R-10 and `awaiting_owner_photo` predate the menu. PLAN says no router while 12.2 allows F one.

## Planner's conflicts
I was told four; **PLAN §7 contains three.**
1. Denylist in the bundle: already answered by CONTRACTS 3.2; what remains is finding 15.
2. `verifiedOn` blocks its own check: gone for LINE (11). For PromptPay, keep it but enforce it only in the final `build`, so `build:preview` shows the QR for H-1 and no doctored copy is needed.
3. Null features: agree. Launch may go ahead without PromptPay or delivery, but Stage 1 is not **done** without them unless the owner says so.

## Can every menu item be represented?
| Item | Fits? | How |
|---|---|---|
| 4 Classics | Yes | One unlabelled variant each. M-4 matters: every Classics picture shows pearls |
| Craft Tea | Yes, after 4 and 5 | Styles = variants (70/75/80); required single group "tea" at 0. Missing combinations (M-7): bind separate tea groups by `variantIds` |
| Fruit Tea | Yes, after 4 | One item at 90, required single group "fruit" at 0. Mixes (M-6): change `max` |
| Genmai, Matcha, Hojicha | Yes | Keep "roasted rice tea" as description |
| 6 toppings | Yes | Multi group. Doubling (M-3) is impossible under 2.3; changing that is a contract change |
| Oat milk | Yes | Bound per item and per variant, so it can be limited (M-2) |
| Sweetness | Yes | **Required single choice, nothing preselected.** A default would be invented, and the schema needs no new field |
| Lychee Tea | Yes | Null price → "ask the shop", not orderable. The only cutout, `lychee-creamer.png`, implies a style the menu does not state: use no picture until M-1 |
| Pudding | Yes | A topping at 20, never an item |

## Menu transcription check
**No price or name mismatch.** Checked against the pictures: Classics 4, teas 4 (with taste and benefit), styles 3, fruits 4 at 90, Japanese 3, toppings 6, oat milk 20 (and +20), sweetness 5; Pudding and Lychee have no price on pages 6–7. No Thai text, size, hot/cold or ice choice is printed.
Cosmetic only: pages 6–7 print "bubble up your happiness!", while the transcription gives the cup's version. "Seasonal*" also has an asterisk with no footnote, so M-8 should cover both.
All 13 cutout names match their pictures. `lychee-creamer`'s style is inferred from its look.

## Cut list
| Mechanism | Judgement | Reason | Change |
|---|---|---|---|
| `line.verifiedOn`, `maxUrlChars` | Cut | Turns off the main goal | 3, 3.3, 8.6, LN-07/08 |
| `promptPay.verifiedOn` | Keep, final build only | A wrong ID pays a stranger | 3.3, 3.4 |
| Revision network check | Cut | Blocks orders on weak signal | 4.1, 4.5.3 |
| QR after reply | Simplify | Advice, not a lock; owner decides | 3.3, 7.7, 6.6 |
| Delivery off without tiles | Simplify | Finding 14 | 5.4 |
| Tap-to-activate map | Cut | Finding 6 | 10.2 |
| 2-hour expiry | Cut | Finding 7 | 4.6 |
| Build fails on missing facts | Simplify | Fail on invalid content, fixtures, unscanned PromptPay ID; report the rest | 3.4, B-06 |
| Test-ID denylist | Simplify | One rule, one place | 3.2, 4.1 |
| Frozen string keys | Cut | Finding 16 | Appendix |
| Stamps | Cut or defer | Not in the brief as given | §9 |
| Per-text `Source`, sha256, origins | Simplify | The golden test proves more; keep one `ownerApprovedOn` | §2 |
| Unknown-hours checkbox | Cut | Show the text instead | 4.5, 6.6 |
| Privacy checkbox | Simplify | Notice and link at checkout; keep the approved notice as a launch item | 3.3, 4.2 |
| 10 payment runs × 500 carts | Simplify | 3 runs × 100, new seeds; keep the second decoder | PLAN §5 |
| 30 mutations, `check:red` parser | Simplify | 2 mutations per part; read the red run by hand | PLAN 3.13, §5 |

Keep: integer satang, `createOrderQr` read-back, jsQR round trip, PNG save (a phone cannot scan itself), network guard, versioned storage, forbidden-claims list, `data-testid` list, launch facts as nulls.

## Parallel build safety
- Paths do not overlap and are checked by hash. Good. The lead's stubs sit in A's paths: record hashes after stubbing.
- B is overloaded (9 areas). Split `src/order` (pricing, cart, order, storage, capabilities) from `src/handoff` (hours, delivery, text, LINE).
- Waves, at most 3 at once: core → order, payments, content → handoff, map → frame.
- B must turn B-06 green but the lead owns the build script: move B-06 to the lead.

## Definition of done
| # | Item | Tests | Human | Gap |
|---|---|---|---|---|
| 1 | All tests green | PLAN §3 | – | Core tests never seen red (1) |
| 2 | QR shows exact total in a banking app | P-01–P-29, E-02, checker | H-1 | Needs the real ID; expiry and reveal block it (7, 8) |
| 3 | Order text arrives in LINE | LN-01–LN-13, E-01, E-04 | H-2 | Off by default (11); long links (10); needs an Official Account |
| 4 | Map drags/zooms on phone | M-01, E-06 | H-3 | Inactive map (6); Chromium only |
| 5 | TH/EN complete | I-01–I-06, E-07 | Owner reads Thai | Menu Thai untested (2) |
| 6 | No invented content | S-09–S-12, E-15, QA 6 | Owner compares | Real prices untested (2); default sweetness and Lychee picture must stay absent |

## Owner decisions for the gate
1. **Menu sheet, one page (M-1 to M-12).** Recommend: Lychee "ask the shop", no picture; toppings on every drink, no doubles; sweetness required on every drink; one fruit per cup; all 12 tea × style combinations; show taste, hide benefits. **No recommendation, owner only:** which drinks take oat milk, whether Classics include pearls, Lychee's price, current prices, pages 1 and 8. Thai names: we draft, the owner approves.
2. **PromptPay ID and payee name.** Supply; scan once before launch.
3. **LINE Official Account ID.** Create one; a personal account means copy-paste only.
4. **Shop facts:** name, address, map point, hours, pickup, orders while closed (recommend no), privacy contact and notice approval. Phone optional.
5. **When may customers see the QR?** Recommend after the LINE step with advice to wait. Risk: some will pay for sold-out drinks.
6. **Map touch:** two fingers (recommended, page always scrolls) or one finger (literal "drag", can trap scrolling).
7. **Delivery:** radius, fee, minimum, cash on delivery. Recommend pickup only until supplied, and Stage 1 stays "not done".
8. **Stamps:** in the original request or not? Recommend later stage.
9. **Map tiles:** OpenStreetMap (free, may be withdrawn) or a keyed account. Recommend OpenStreetMap now, directions link always present.
10. **Permission:** install packages; Wi-Fi preview for H-1 to H-3.

Do not ask: minimum before or after reward, radius rounding, order-text language, retention, name for pickup, Pages vs Workers (D-1 decided), Definition of done (already given).

---
## Lead rulings on round 1 (2026-11-29)
Accepted: 1–5, 7, 9–12, 14–18, 20–25, the cut list and the build-safety points, except as below.
- 6 Accepted in part. Delete tap-to-activate. Gesture is one constant, `oneFinger` or `twoFinger`; default `oneFinger` (the literal Definition of done) with the map height capped so the page can still be scrolled beside and below it. Owner chooses at the gate.
- 8 Accepted as default: QR after the LINE step, with advice to wait for the reply. Owner chooses at the gate.
- 13 **Rejected.** The owner brief names "stamp reward" tests (Phase 4) and a loyalty part (Phase 5, D). Keep section 9, part D and its tests. Rule values stay null and the feature stays off until the owner supplies them. The lead left this out of the critic brief.
- 19 **Rejected.** The mobile-prefix rule is unconfirmed and could refuse a valid ID. The banking-app scan (H-1) is the control; `promptPay.verifiedOn` is enforced in the final build.
- M-5: no default sweetness, required choice. M-1: Lychee unpriced, not orderable, no picture. M-9: show taste, omit health benefits. These are safe defaults; the owner can change them at the gate.
- Architect questions after round 1: (a) `preview` may take orders from a draft menu so H-1/H-2 can run, but must show a permanent bilingual PREVIEW banner and must never be deployed; `final` takes no orders from a draft menu. (b) Draft bindings accepted until M-2 and M-4 are answered. (c) `promptPay.accountName` null means no QR: accepted.

---
## Round 2 (final), 2026-11-29
Reviewed CONTRACTS.md (`60f5c045…`) and PLAN.md (`4e04681c…`). This section was appended; nothing above was edited.

**Verdict: APPROVE WITH CHANGES.** Round 1: 21 FIXED, 2 PARTLY, 0 NOT FIXED, 2 OVERRULED. New: 2 Blockers, 5 Major, 1 Minor (N1–N8). All are paper edits, needed before Phase 4.

**Run** (no app exists yet, so these test the documents' rules, not the code):
- The revised sanitiser on 1,000,000 seeded strings; link lengths; a 6.4 model, edge of range only.
- One-finger Leaflet map in Chromium emulation at 7 phone sizes, one run per cell, with a no-Leaflet control.
- A two-file Vite 8.3.8 build for B-09. Grep for leftovers. Test IDs: 171 confirmed, no duplicates.
- Toy models (arithmetic only) for N1 and N7; string comparison for N2.

**Read only:** everything else, including wave order, imports and storage. **Not checked:** Safari, real phones, LINE, banking apps, Cloudflare.

### Round 1 findings
| # | Status | Where | Line that shows it |
|---|---|---|---|
| 1 B | FIXED | C 0.7, P 3.12 | “holds **types and constants only**”; “there are no "starts green" exceptions” |
| 2 B | PARTLY | C 2.6, P 3 | “transcribes the pictures in `source/menu/` into `tests/golden/menu.json`”; rules incomplete, N2 |
| 3 B | FIXED | P 1, C 2.7, 11.6 | “cropped menu pictures and simple CSS transitions that respect reduced motion (D-4)” |
| 4 M | FIXED | C 2.2 | “`0` = a choice at no extra charge. `null` = price unknown.” |
| 5 M | FIXED | C 2 | “id: Id; label: Bilingual; description: Bilingual \| null; deltaSatang” |
| 6 M | FIXED, default overruled | C 10.2 | “`oneFinger`: drag pans and pinch zooms, always on”; see N5 |
| 7 M | FIXED | C 4.6.1 | “There is no expiry; the order date and time are shown beside the QR” |
| 8 M | FIXED (as ruled) | C 7.7 | “(after the LINE or copy step)” |
| 9 M | FIXED | C 8.2 | “names are always the **printed English names**” |
| 10 M | FIXED | C 8.2 | “The **sent** text always uses Thai labels.” The three lines are gone: 8 drinks 10,623 → 5,253 characters |
| 11 M | FIXED | C 3.4 | “`handoff` is `line` iff `lineAccountId` is set.” |
| 12 M | FIXED | C 4.1 | “Residual risk: a tab left open across a price change sends the old price” |
| 13 M | OVERRULED | C 9 | Stamps are in the owner's request; my premise was wrong. “**Off until the owner supplies every value.**” |
| 14 M | FIXED | C 5.3 | “a location fix of accuracy 100 m or better is accepted” |
| 15 M | FIXED | C 3.2, P 1 | “one rule only, the shop.json target check in that script” |
| 16 M | FIXED | C 11.1 | “**adds keys on request**” |
| 17 | FIXED | C 8.3 | 0 failures in 1,000,000; Thai unchanged |
| 18, 20–24 | FIXED | C 8.3, 6.4, 5.2, 4.7, 4.6.3, 1 | 24/7 gives null; a close at 23:00 on the last day is kept |
| 19 | OVERRULED | C 7.1 | Accepted; N4 matters more |
| 25 | PARTLY | P | Facts updated; leftovers in N8 |

**Build safety:** B split, waves of 3, B-06 to the lead, hashes after stubbing: all FIXED. **Cut list:** every row done except stamps (OVERRULED). **Imports and waves:** read pair by pair, I found no cycle, and no module needs a later one; B1 takes `Quote` and `OpenState` as data, with types in contracts.

### New problems: fix before Phase 4
**N1 Blocker. A wrong QR amount can pass every listed test.** PLAN E-02, P-26, section 5 (3). No test needs a QR for an order with a reward **and** a delivery fee, and the checker no longer says its carts include them.
- Example: F passes `subtotal + fee` to `createOrderQr`. E-01 and E-02 agree to the satang. With subtotal 105, reward 20, fee 30, the total is 115 and the QR asks for 135.
- Fix: add P-30 (e2e): {no reward, reward, reward above subtotal} × {pickup, flat fee, tiered fee}; decoded QR = stored total = LINE total = hand-written value (no QR when 0). The checker's carts must cover all of these.

**N2 Blocker. The golden rules cannot work as written.** CONTRACTS 2.5, 2.6; PLAN 3(a), G-01, G-02, G-05.
- (a) The pictures print "ASSAM MILK TEA", "PiNK MiLK", "NON - DAIRY"; menu-parsed has "Assam Milk Tea", "Non-dairy". Exact matching fails on correct data. Compare with case, spaces and hyphens folded; display case is A's.
- (b) Unpriced choices: the picture shows nothing, 2.5 says 0. The golden table records "none printed"; G-01 expects 0 for tea, fruit and sweetness, null for Lychee.
- (c) 2.6 says bindings equal the table; G-02 says CONTRACTS 2.5. Keep G-02, remove bindings from 2.6.
- (d) "English names" must list what counts: items, variants, options. Category and group labels ("fruit", the Lychee category) are partly unprinted and need their own allowlist.
- (e) **No procedure for owner answers.** If the owner prices Lychee, binds oat milk, or updates a price, G-01, G-02 and G-05 fail, and the easy way out is loosening them. Rule: only the test author edits the golden table, from a DECISIONS.md row that gives the value; QA compares it with that row.

**N3 Major. Preview orders can look real, and can reach `final`.** CONTRACTS 2.8, 4.2, 4.7, 8.2; B-10 plants a cart, not an order.
- Example: in H-2 the shop gets a LINE message identical to a real order. Or preview and final are served from the same address in turn: the saved draft-price order appears in `final`, never repriced, with a QR.
- Fix: add `build: BuildKind` to `Order`. Preview text starts and ends with "ทดสอบ / TEST - NOT A REAL ORDER". `final` drops carts and orders from other builds (use separate key prefixes). Extend B-10 with a planted order: no QR, no LINE link.

**N4 Major. `verifiedOn` is not tied to the ID that was scanned.** CONTRACTS 3, 3.3. My round 1 advice kept this field and missed it.
- Example: verified in December, one digit of `target` changed in January: the final build still passes, and money goes to a stranger.
- Fix: replace it with `verified: { on, target, accountName } | null`; the final build requires both to equal the current values. Add to B-06.

**N5 Major. The 16 px strip beside the map does not scroll the page.** CONTRACTS 10.2, M-02. Measured at 320×568, 360×640, 375×667, 390×844, 412×915, 667×375 and 844×390:
- Touch in the middle of the strip (8 px from the map): **map moves, page scrolls 0 px**, both sides, all sizes. Without Leaflet the same touch scrolls 87 px (390×844), so the browser is handing nearby touches to the map. At 390×844 it scrolls from 12 px away.
- Above and below the map: page scrolls 67–91 px at every size, with 75–183 px of page visible on each side when the map is centred.
- Fix: side margin at least 32 px (its middle scrolled, 89 px, at 390×844). M-02 tests above, below and beside at all seven sizes. Use `svh`, not `vh`: on iPhone `vh` may ignore the toolbars (not run).

**N6 Major. B-09 cannot pass as written.** It wants the banner “absent from every route and byte of `dist/`”, but the text must live in the strings files (11.5 forbids literals) and those are bundled whole. Run: the test ID was removed from the final bundle, the banner **text** stayed.
- Fix: B-09 checks that the test ID is absent from `dist/` and nothing is rendered; or keep the text in its own file, imported only for preview.

**N7 Major. A failed order blocks the stamp reward on retry.** CONTRACTS 9.3, 9.5. Redeem → `total_changed` → refund → retry with the same ID → `already_redeemed`.
- Fix: in 9.5, every place-order attempt makes a new order ID. Add the retry to L-09.

**N8 Minor. Leftovers.** `meetsMinimum` is still tested as B2's (F-04: move to Core, wave 1), and CONTRACTS 5 says “both order and handoff need it” (only B1 does). PLAN facts still say “Draft banner”: the contract has only the preview banner. PLAN 8 says “The open points above” while section 7 says “No open conflicts”. CONTRACTS 0.7, 2.8 and 12.4 are right.

### Can be settled during the build
- E-14 and 4.7: an order edited **consistently** in storage passes the arithmetic check and changes its QR. Unpreventable without a server: limit E-14 to carts and inconsistent orders, and keep the shop's check.
- `build:preview` should refuse to run when `CF_PAGES` is set (variable name from memory), and `dist*` goes in `.gitignore`; today "never deployed" is only a rule.
- V-01: Leaflet's drag inertia runs in JavaScript, so a CSS check cannot see it. Assert `inertia`, `zoomAnimation` and `fadeAnimation` are off. Its CSS transitions (0.2 s opacity, 0.25 s transform) already meet V-02.
- IM-02 scans `dist/` in wave 2, before F exists: move that half to wave 4.
- Storage unavailable: if opening LINE unloads the page, the order and its QR are lost. Warn before the link.
- A 30-line order makes a 12,957-character link (run). H-2 must try one.

### D-3 and D-4
Both in scope and testable: LP-01 to LP-04 (hand-written prices; LP-04 on the real menu), IM-01 to IM-03, V-01, V-02. DECISIONS.md still marks the meaning of both as "lead reading": one line at the gate should confirm it.

### Test IDs: 171 is more than needed
Removable or mergeable without losing coverage, 24 IDs, leaving 147 (148 with P-30): P-01 to P-15 into one table test (−14); P-17 (the exact vectors prove it); T-02 into T-01; S-02 into S-03; BO-02 (in BO-01); O-03 and LN-06 (in LN-10, E-04); PR-16 (in PR-03, E-14); I-05 (in E-07, adding the reload); K-02 into B-06; E-13 (in T-13, I judge). Keep the rest, including E-06: it is the only map test on the real page.

### Owner decisions missing from CONTRACTS 13
1. May Stage 1 count as done without PromptPay or delivery? (PLAN 8 asks; 13, "the single source", does not.)
2. Decision 8 must add: the reward can only be a baht discount, and a stamp is recorded when the customer taps "I sent it", **without payment**.
3. Decision 5 must be answered **before** Phase 4: only its default is in 7.7 and P-28; the other two are contract changes.

## Lead fixes after round 2 (not re-reviewed by the critic: the 2-round limit was reached)
N1–N8 applied as paper edits to CONTRACTS.md and PLAN.md. Also accepted: `CF_PAGES` refusal, golden-table change rule, reduced-motion Leaflet flags. Phase 6 verification must confirm each of N1–N8.
The 24 removable test IDs stay for now; merging them is optional and none is needed for the gate.
