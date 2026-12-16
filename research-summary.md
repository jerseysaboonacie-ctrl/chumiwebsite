## Stage 7 — Grab-style delivery (research)

Researched 2026-12-05 by a read-only explorer (Haiku). Labels: **UNCONFIRMED** = not found in a primary source or contradicted. Web pages were read through a summariser, so exact field names should be re-checked against the live docs before coding. No file other than this one was changed.

### A. Current code (Stage 6, not deployed)

- Order states (`src/contracts/remote.ts:5`): `awaiting_payment`, `payment_confirmed`, `ready`, `courier_booked`, `delivered`, `picked_up`, `cancelled`.
- Transitions (`src/remote/status.ts:17-25`): delivery is awaiting_payment→payment_confirmed→ready→courier_booked→delivered; pickup is …→ready→picked_up; cancel allowed from any non-closed state. `courier_booked` needs a `tracking_url` (schema CHECK).
- Shop moves and allowed buttons: `worker/src/admin.ts:55-72` (`handleMove`, `expectedStatus` compare-and-set, 409 `stale_status`); `status.ts:30` (`allowedNext`).
- Auto-cancel: `status.ts:37-40`, `cancel_at` = created + 2 h (`src/contracts/remote.ts`, `AUTO_CANCEL_MS`); a first slip extends it to 4 h (`SLIP_EXTENSION_MS`).
- Endpoints (`worker/src/index.ts:29-41`): `POST /orders`; `GET /orders/:token`; `PUT /orders/:token/slip`; `POST /admin/login`; `GET /admin/orders`; `GET /admin/orders/:id/slip`; `POST /admin/orders/:id/status`. Everything else is 404.
- D1 tables (`worker/migrations/0001_init.sql`): `orders` (line 1; has `status` CHECK, `cancel_at`, `fee_satang`, `distance_m`, `tracking_url`, `pin_lat/lng`, `lines_json`, `line_notified_at`), `slips` (l.31), `status_events` (l.35), `rate_limits` (l.39). Indexes at l.29-30.
- Create path: `worker/src/orders.ts:15` (`handleCreate`), which recalculates via `src/remote/recalculate.ts:35` (`recalculate`). Errors map at `recalculate.ts:24-32`.
- Delivery fee and zone: `src/handoff/delivery.ts:24-26` (`feeFor`: flat fee or first tier with `distance <= upToMeters`), `:28-39` (`quoteDelivery`: haversine distance from shop to pin, then radius and fee check). Config lives in `src/content/shop.json:12`: `"delivery": { "radiusMeters": null, "minimumSatang": null, "fee": null, "cashOnDelivery": null }`. Values are still **null** (owner has not set them), so delivery is `not_offered` until filled.
- Checkout: `src/app/layers/CheckoutLayer.tsx:74` (`remoteOn`), `:81` (quote), `:144` (delivery radio), `:151` (minimum text). Status page: `src/app/layers/StatusLayer.tsx:96` (`StatusPanel`), `:144` (`StatusLayer`), QR at `:77-78`. Shop page: `src/app/sections/ShopPage.tsx:191`. Client API: `src/app/remote/api.ts:21` (fetch, 15 s timeout, `credentials: "omit"`). Base URL gate: `src/app/remote/config.ts:16` (`apiBase`) and `:24` (`VITE_API_BASE`). QR amount: `src/app/remote/qrAmount.ts:5` (always the server total).
- Grab store link: `src/app/brand.ts:10` (`GRAB_URL = "https://app.grab.com/s/TF5QDukv"`), used in `src/app/Header.tsx:111` and `src/app/sections/Hero.tsx:54`. This is the consumer store link, not the courier API.
- Map library: `leaflet` 1.9.4 (`package.json:28`, types `@types/leaflet` 1.9.22 at `:38`). Used only in `src/map/` (`leaflet.ts`, `MapFrame.tsx`, `ShopMap.tsx`, `PinPicker.tsx`). The pin picker on the delivery checkout uses it. Tile source not re-checked here.

### B. GrabExpress (Grab Express Delivery) partner API

Source: https://developer.grab.com/docs/grab-express (read through a summariser; the page is ~105k characters and the summary may be incomplete).

- **Auth:** OAuth 2.0 client credentials. Token URL `https://partner-api.grab.com/grabid/v1/oauth2/token` (same for sandbox and production). Body: `client_id`, `client_secret`, `grant_type=client_credentials`, `scope=grab_express.partner_deliveries`. Token lifetime about 7 days (`expires_in` 604799). Reuse until expiry or 401. Credentials are created in the GrabPlatform Dashboard (Project > Add OAuth 2.0 Clients).
- **Base URLs:** sandbox `https://partner-api.grab.com/grab-express-sandbox`; production `https://partner-api.grab.com/grab-express`. HTTPS only. The page also shows `http://developer.grab.com` in one table, which looks like a typo (UNCONFIRMED).
- **Quote:** `POST /v1/deliveries/quotes`. Request: `serviceType`, `vehicleType` (default BIKE), `codType`, `packages`, `origin`, `destination`, optional `paymentMethod`, `promoCode`. Response: `quotes[]` with `service`, `currency`, `amount` (fee), `estimatedTimeline` (pickup and drop-off), `distance` (metres), `discountInfo`. **Quote ID: none documented. Quote expiry: UNCONFIRMED.**
- **Create:** `POST /v1/deliveries`. **Takes no quote ID.** The price is not locked by a quote in the documented request (UNCONFIRMED whether a fee can be guaranteed). Key fields: `merchantOrderID`, `serviceType` (required), `vehicleType`, `codType`, `paymentMethod` (CASH or CASHLESS), `payer`, `packages`, `origin`, `destination`, `sender`, `recipient`, `schedule`, `promoCode`. Response: `deliveryID`, `status` (e.g. ALLOCATING), `trackingURL` (empty until allocated), `pickupPin`, `quote`.
- **Status:** `GET /v1/deliveries/{deliveryID}` returns `status`, `courier` (name, phone, pictureURL, rating, coordinates, vehicle licensePlate and model), `trackingURL`, `timeline`, `cashOnDelivery`, `advanceInfo.failedReason`.
- **Cancel:** `DELETE /v1/deliveries/{deliveryID}` (204; 409 if already processed). Also `DELETE /v1/merchant/deliveries/{merchantOrderID}`. Cancellable: QUEUEING, ALLOCATING, PICKING_UP (the cancel table also lists PENDING_PICKUP; conflict noted). Not allowed from PENDING_DROP_OFF, IN_DELIVERY or final states. No cancellation fee per the page.
- **Webhook (tracking):** no named events. Grab POSTs the delivery on each status change; the event is the `status` field. Values: ALLOCATING, PENDING_PICKUP, PICKING_UP, PENDING_DROP_OFF, IN_DELIVERY, IN_RETURN, COMPLETED, CANCELED, RETURNED, FAILED. The state table says CANCELLED, the payload list says CANCELED (UNCONFIRMED which). Mapping for the task: allocating=ALLOCATING, picking up=PICKING_UP, in delivery=IN_DELIVERY, completed=COMPLETED, cancelled=CANCELED, failed=FAILED.
- **Webhook payload:** `deliveryID`, `merchantOrderID`, `timestamp` (Unix), `status`, `trackURL`, `pickupPin`, `failedReason`, `distance`, `sender`/`recipient` (name, address, relationship), `driver` (name, phone, licensePlate, photoURL, currentLat, currentLng), proof URLs. Note the tracking field is `trackURL` in the webhook but `trackingURL` in GET (UNCONFIRMED whether this is intentional).
- **Webhook authenticity:** the summary reports headers `Authorization-Id` (client ID) and `Authorization` (client secret) sent by Grab. This is a shared-secret style, not a signature (UNCONFIRMED: no HMAC scheme described; the summary also mentions HMAC elsewhere). Going live needs the production webhook URL and auth details given to Grab tech support.
- **Service types:** INSTANT (all countries; allocation about 5-10 min, not changeable), SAME_DAY (allocation window default 1 h, set by country PIC), BULK. Scheduling up to 48 h ahead for INSTANT, SAME_DAY, BULK. Thailand: THB, +66; multi-city only from Bangkok, Nakhon Pathom, Ayutthaya, Pathum Thani, Nonthaburi, and only INSTANT.
- **No driver:** the order goes to `FAILED` and the webhook fires with `failedReason` `6|Could not find driver` (also on GET `advanceInfo.failedReason`). Allocation window is counted from creation (or scheduled time).
- **Pricing and limits:** negotiated with the business team; default max distance 35 km. Sandbox testing via the developer console (no separate sandbox section found). Support via a Slack group set up by the GrabExpress Business PIC.

### C. PromptPay gateways (Thailand)

- **Opn Payments (Omise)** — https://docs.omise.co/promptpay/thailand. Create a PromptPay source (`type: promptpay`, `THB`) via `/sources`, then a charge via `/charges` with the source ID. Or one call with the secret key. QR image URL: `charge.source.scannable_code.image.download_uri`. Expiry: default 24 h; per charge `expires_at` up to 24 h from QR generation. Webhook: `charge.complete` (also `charge.create`, `charge.expire`). Verification: `Omise-Signature` and `Omise-Signature-Timestamp` headers; HMAC-SHA256 over `<timestamp>.<raw body>`, key = base64-decoded webhook secret, hex result, constant-time compare; test and live secrets differ; source https://docs.omise.co/api-webhooks. Idempotency: **UNCONFIRMED** (no key guidance found; dedupe on charge ID). **Refunds: PromptPay charges cannot be refunded or voided through Omise** (per the PromptPay page). Test mode: test keys; mark the charge Successful or Failed in the dashboard. Fees: sample shows fee_rate 1.65% plus 7% VAT on the fee. Sign-up: email support@omise.co to enable PromptPay, accept new terms; minimum API version 2017-11-02; limits THB 20 to THB 150,000. Fee page (`omise.co/promptpay-pricing`) returned 404, so the 1.65% figure is from the sample only.
- **Stripe (PromptPay, Thailand)** — https://docs.stripe.com/payments/promptpay. Create a PaymentIntent with `payment_method_types` including `promptpay` (currency `thb`; Thai accounts accept THB only). Client calls `stripe.confirmPromptPayPayment` to show the QR (Stripe.js modal). QR expiry: **UNCONFIRMED** (no field found in the fetched pages). Webhook: `payment_intent.succeeded`; signature verification via the `Stripe-Signature` header per Stripe's webhook docs (not re-fetched here, UNCONFIRMED in this session). Idempotency: Stripe's `Idempotency-Key` header is documented in the Stripe API reference (not fetched here, UNCONFIRMED in this session). Refunds: supported, full and partial, via Dashboard or Refunds API; customer must give their bank account number for some refunds (`refund.updated`, `refund.failed`). Test mode: sandbox "Simulate scan" button. Fees: 1.65% per successful PromptPay payment in Thailand; no setup or monthly fee shown. Min 10 THB, max 999,999.99 THB. Sign-up: Stripe account with TH business location.
- **2C2P** — https://developer.2c2p.com/docs/direct-api-method-qr-payment. Flow: Payment Token API, then Do Payment API returns the QR image URL in `data`, status `respCode 1005` ("Pending for user scan QR"). Merchant polls Transaction Status API (or Payment Inquiry). Results go to `backendReturnUrl`. No signature or HMAC field shown (**UNCONFIRMED** how the callback is verified). PromptPay channel code: **UNCONFIRMED** (not in the page). QR expiry: **UNCONFIRMED**. Idempotency: **UNCONFIRMED**. Refunds: **UNCONFIRMED**. Sandbox host `sandbox-pgw-ui.2c2p.com` appears in the sample; whether it simulates payment is **UNCONFIRMED**. Fees and sign-up: **UNCONFIRMED** (only MerchantID, secret code and currency code are mentioned).
- **GB Prime Pay** — **UNCONFIRMED** on all points. No developer docs found. The domain gbprimepay.com redirects to xendit.co, which is a different company's page; not followed further.

Recommendation: Stripe Checkout/PromptPay for the simplest verified path (webhook, sandbox simulator, refunds, 1.65%), with Omise as the Thai-native alternative when its PromptPay terms are accepted; the Omise refund gap is the main cost of choosing it. (The owner's D-2 ruling and the Worker's slip-based design remain the shop's choice.)

---

# research-summary — Chumi website, Stage 1

Researched by a read-only explorer (small model), 2026-11-29. Labels:
- **CHECKED**: lead re-fetched the source and confirmed it.
- **READ**: explorer reported reading the source; not rechecked.
- **UNVERIFIED**: search snippet, inference or general practice.

No shop menu, price or review data was searched for.

## Lead corrections to the explorer's report
1. The report advised putting only an order reference in the LINE URL. That would defeat the goal: with no backend, the URL text is the only thing that carries the order. The order must be in the text; keep personal data in it to the minimum needed.
2. The report quoted OSM as saying access "may be blocked without prior notice". The wording confirmed is that commercial services "should be especially aware that access may be withdrawn at any point". Low-volume use is not described as banned.
3. The report said the Pages SPA fallback and Node pinning were unconfirmed. Both are confirmed below. No `_redirects` rule is needed.
4. The report counted 8 JS and 8 PHP payloads. The sources contain 6 distinct JS and 10 PHP payloads (one shared, so 15 distinct).

## 1. PromptPay payload
Reference implementation: https://raw.githubusercontent.com/dtinth/promptpay-qr/master/index.js (MIT). CHECKED. It is a third-party implementation, not the official standard; the Bank of Thailand/EMVCo documents were not read.

- TLV: 2-char tag + 2-digit length + value. Emission order: 00, 01, 29, 58, 53, 54 (if amount), 63.
- 00=`01`. 01=`11` without amount, `12` with amount. 58=`TH`. 53=`764`. 54=amount with exactly 2 decimals.
- 29 contains 00=`A000000677010111` then one of 01 (mobile), 02 (national/tax ID), 03 (e-wallet).
- Target: strip non-digits. Length >=15 is e-wallet, >=13 is tax/national ID, otherwise mobile. Mobile: leading `0` becomes `66`, left-pad with zeros to 13.
- The reference implementation does not validate targets: a wrong-length ID still yields a valid-looking QR. Ours must reject anything other than 10-digit mobile starting with 0 (or 66 form), 13 or 15 digits.
- CRC: poly 0x1021, init 0xFFFF, no reflection, xorout 0. Covers everything through `6304`. 4 uppercase hex digits, zero-padded. Check value of "123456789" is 29B1. CHECKED.

## 2. Known-good payloads (all CHECKED: verbatim in source, TLV parses, CRC recomputes)
JS source: https://raw.githubusercontent.com/dtinth/promptpay-qr/master/index.test.js

| ID | Amount | Payload |
|---|---|---|
| 0801234567 (also 080-123-4567) | - | `00020101021129370016A000000677010111011300668012345675802TH530376463046197` |
| +66-89-123-4567 | - | `00020101021129370016A000000677010111011300668912345675802TH5303764630429C1` |
| 1111111111111 | - | `00020101021129370016A000000677010111021311111111111115802TH530376463047B5A` |
| 0123456789012 | - | `00020101021129370016A000000677010111021301234567890125802TH530376463040CBD` |
| 012345678901234 | - | `00020101021129390016A00000067701011103150123456789012345802TH530376463049781` |
| 000-000-0000 | 4.22 | `00020101021229370016A000000677010111011300660000000005802TH530376454044.226304E469` |

PHP source (independent): https://raw.githubusercontent.com/kittinan/php-promptpay-qr/master/tests/PromptPayTest.php

| ID | Amount | Payload |
|---|---|---|
| 0899999999 | - | `00020101021129370016A000000677010111011300668999999995802TH53037646304FE29` |
| 0891234567 | - | `00020101021129370016A000000677010111011300668912345675802TH5303764630429C1` |
| 0000000000 | - | `00020101021129370016A000000677010111011300660000000005802TH530376463048956` |
| 1234567890123 | - | `00020101021129370016A000000677010111021312345678901235802TH53037646304EC40` |
| 089-123-4567 | 13371337.75 | `00020101021229370016A000000677010111011300668912345675802TH5303764541113371337.756304B7D7` |
| 1234567890123 | 420 | `00020101021229370016A000000677010111021312345678901235802TH53037645406420.006304BF7B` |
| 004999000288505 | - | `00020101021129390016A00000067701011103150049990002885055802TH530376463041521` |
| 004999000288505 | 100.25 | `00020101021229390016A00000067701011103150049990002885055802TH53037645406100.256304369A` |
| 004000006579718 | - | `00020101021129390016A00000067701011103150040000065797185802TH53037646304FBB5` |
| 004000006579718 | 200.50 | `00020101021229390016A00000067701011103150040000065797185802TH53037645406200.5063048A37` |

IDs above are library test data, never to be shown to customers.

## 3. LINE handoff
Source: https://developers.line.biz/en/docs/messaging-api/using-line-url-scheme/ CHECKED.

- `https://line.me/R/oaMessage/{percent-encoded LINE ID}/?{percent-encoded text}` opens the Official Account chat with text in the input field. Example from LINE: `https://line.me/R/oaMessage/%40linedevelopers/?Hi%20there%21`.
- Documented for **Official Accounts** (Basic or Premium ID). A personal LINE ID is not a documented target.
- Supported on iOS and Android. **Not supported in LINE for PC.** Desktop needs a fallback (copy the order text).
- `https://line.me/R/share?text=` opens a recipient picker (READ).
- The customer must tap Send (inferred: the text is only placed in the input field). The site cannot know whether they did, and cannot confirm delivery. Text length limit: undocumented.

## 4. Order status without a backend
- Only device-local state is possible. The site cannot know that the shop accepted, prepared, or was paid for an order, and must not display that it did.
- LINE Notify ended 31 March 2025 (READ: https://notify-bot.line.me/doc/en/). Automatic owner notification would need a server function plus the LINE Messaging API (later payment level).

## 5. Map
- Leaflet about 40 KB gzip; MapLibre GL about 200 KB (both UNVERIFIED, approximate).
- OSM tile policy, CHECKED (https://operations.osmfoundation.org/policies/tiles/): visible attribution, no prefetch or no-cache, do not set a Referrer-Policy that hides the Referer, do not hard-code the tile URL. Commercial services: access may be withdrawn at any point.
- MapLibre has `cooperativeGestures` (READ). Leaflet one-finger drag can trap page scroll (UNVERIFIED); needs an explicit design.

## 6. Cloudflare Pages
- SPA fallback is automatic when there is no top-level `404.html`. CHECKED (https://developers.cloudflare.com/pages/configuration/serving-pages/).
- Pin Node with `NODE_VERSION`, `.nvmrc` or `.node-version`. Default Node is 22.x. CHECKED (https://developers.cloudflare.com/pages/configuration/build-image/).
- Cloudflare's Pages page now says "For new static sites and full-stack applications, start with Cloudflare Workers." CHECKED (https://developers.cloudflare.com/pages/). Pages remains available, so D-1 stands; raise at the gate.
- Free limits: 500 builds/month, 20,000 files, 25 MiB per file (READ).

## 7. Testing (UNVERIFIED general practice)
- Pass `now` in as an argument; compute in Asia/Bangkok; run the suite under at least two `TZ` values; cover hours that cross midnight.
- Decode the rendered QR (e.g. jsQR) and compare to the expected payload string exactly.

## 8. Privacy
- The LINE text carries whatever the customer entered (name, phone, address, pin). Collect the minimum; keep it out of our own page URLs; let the customer clear device data.
- Thai PDPA: a privacy notice is needed. Not legal advice; no primary text was read.

## Unknown / needs a human
- Official PromptPay test vector; confirm by scanning with a banking app.
- LINE behaviour on real iOS/Android, with and without the app, and with long Thai text.
- Real phone check of map gestures.
- Tile provider terms if OSM's public tiles are not acceptable.

## Delivery + real order sending: repo research (2026-12-05)

Read-only explorer pass. Facts only, each with `path:line` (line numbers as read on 2026-12-05). Nothing in the repo was changed, built or tested.

### 1. Rules and decisions
- **Owner decisions:** D-1 hosting GitHub + Cloudflare Pages (`DECISIONS.md:7`); D-2 Level 1 payment = PromptPay QR + cash + LINE handoff, Levels 2-3 later (`DECISIONS.md:8`); D-6 unknown facts stay null, "nothing is invented" (`DECISIONS.md:12`); D-8 shop facts from the Google listing, phone and hours to be confirmed by owner (`DECISIONS.md:13`); D-9 stage 2 scope incl. order status with pickup estimate, stamp card, reorder (`DECISIONS.md:14`).
- **Notes:** D-7 (redesign, one page) is recorded only in Notes, not the table (`DECISIONS.md:45`). Note 2026-11-30 22:30 says the payments/QA fix round 2 was never started (`DECISIONS.md:44`).
- **Standing rules that the feature overrules (CONTRACTS section 0):**
  - 0.4 "There is no server. The site cannot know that an order was sent, received, accepted, paid or made, and never says so." (`CONTRACTS.md:9`). Overruled in part by 0.16 a (on-device club) but not for orders.
  - 0.5 "No analytics, remote fonts, scripts or QR services. Third-party requests: map tiles, and LINE or Google Maps links on customer action." (`CONTRACTS.md:10`). A Worker request from the page would be a new third-party request.
  - 0.6 "No personal data in this site's URLs, history state or logs. LINE and maps links necessarily contain it." (`CONTRACTS.md:11`). A status page keyed by order id in a URL and a tracking link are affected.
  - 0.2 pure functions never read clock, randomness, storage, network (`CONTRACTS.md:7`); 12.2 "Only F touches localStorage, crypto, Date.now, fetch, geolocation" (`CONTRACTS.md:510`).
  - 0.3 fail closed (`CONTRACTS.md:8`). 0.1 functions never throw, return Result (`CONTRACTS.md:6`).
  - 0.8 (d) the 20-order cap counts future-dated orders; (f) delivery fee 0 still prints (`CONTRACTS.md:25`).
  - 4.6.3 forbidden status words in `status.state.*`: paid, received, accepted, confirmed, preparing, ready, out for delivery, delivered, cancelled, and Thai equivalents (`CONTRACTS.md:310`). Would be overruled for a real status page.
  - 4.6.2 displayed meanings of prepared / line_open_requested / text_copied / marked_sent / closed_on_device (`CONTRACTS.md:309`). "closed_on_device ... the shop is not told" (same line).
  - 7.7 QR shown only after the LINE or copy step, with "the site cannot know whether you have paid" (`CONTRACTS.md:391`); 3.3 PromptPay row "promptPay.verified" (`CONTRACTS.md:196`).
  - 8.2 TEST banner first and last line for non-final builds (`CONTRACTS.md:402`).
  - 5.4 delivery fee and delivery are "estimates until the shop replies" (`CONTRACTS.md:352`); 5.3 no pin means no delivery (`CONTRACTS.md:351`).
  - 9.2 stamps earned at "I sent it" (`CONTRACTS.md:453`).
  - 12.1 frozen ownership: core, order, payments, handoff, loyalty, contracts frozen during redesign (`DECISIONS.md:45`; CONTRACTS 0.15 g at line 47).
- **Stage-2 overrules that already exist:**
  - 0.16 a: no server; accounts, stamps, order status, referral go through `src/app/club/` with one on-device implementation; offered in preview and test only; hidden in final (`CONTRACTS.md:49`).
  - 0.16 b: status set only by a person on `/counter`, preview and test only, never by timer, never invents a time (`CONTRACTS.md:49`).
  - 0.16 d: optional login, name and phone on device, "not called verified" (`CONTRACTS.md:49`).
- **Rules the feature must address explicitly:** delivery is currently "pickup only" in the shop table (`CONTRACTS.md:198`); "Stage 1 is not done without PromptPay and delivery unless the owner says so" (`CONTRACTS.md:206`); 13.2 PromptPay ID, 13.3 LINE ID, 13.7 delivery radius/fee/minimum/cash (`CONTRACTS.md:517-522`).
- **Delivery-related rulings already on the books:** 5.1 pin only on a tap, accuracy >100 m warning, no geocoding (`CONTRACTS.md:349`); 5.2 pin rounded first, radius inclusive on whole metres, tiered fee first tier `distance <= upToMeters` (`CONTRACTS.md:350`); 5.3 location-only fallback with Google Maps check link and confirm when tiles fail (`CONTRACTS.md:351`); 4.5 `minimum` checked before reward and fee (`CONTRACTS.md:95`).
- **Owner-open items (CONTRACTS 13):** PromptPay ID and payee (`CONTRACTS.md:517`), LINE ID (`:518`, now set in shop.json), QR timing (`:520`), delivery values (`:522`), stamp rule (`:523`), map tiles (`:525`).
- **Build modes and `__BUILD__`:** `BuildKind = "final" | "preview" | "test"` (`CONTRACTS.md:21`). Final and preview use production profile. `preview` = placeholder/draft menu ordering allowed; `final` requires verified PromptPay, approved menu, privacy contact and notice (`CONTRACTS.md:196`, `:202`, `:204`, `:206`).
- **14/0.14 not implemented:** fix round 2 incl. the run-time PromptPay gate, 3.3 row "promptPay.verified" changed (`CONTRACTS.md:37-45`; the header line 37 says NOT IMPLEMENTED).
- **Privacy:** 3.3 `privacy.contact` or `noticeApprovedOn` null means `final`: no ordering (`CONTRACTS.md:202`). Privacy page exists (`src/app/sections/Privacy.tsx`), its text is in strings (`privacy.*` keys).
- **PDPA:** no PDPA reference in CONTRACTS beyond privacy notice gating; `grep -i pdpa` returned nothing across the docs (checked).

### 2. How plans are filed
- **Files:** `PLAN.md` (Stage 1, "# PLAN — Chumi website, Stage 1: working app", `PLAN.md:1`); `PLAN-STAGE2.md` (`# PLAN-STAGE2: Chumi Stage 2 (D-8, D-9)`, line 1); `PLAN-STAGE3.md` (`# PLAN — Stage 3 (2026-12-02): ...`, line 1); `PLAN-STAGE4.md` (line 1); `PLAN-STAGE5.md` (`# PLAN — Stage 5: ... (owner, 2026-12-02)`, line 1); `PLAN-UI.md` (`# PLAN-UI — Chumi one-page redesign (D-7)`, line 1). The header pattern is "PLAN — Stage N (date): topic". Stage 2 uses a different header form (`PLAN-STAGE2:`), a small inconsistency.
- **Rulings go to CONTRACTS section 0** as `0.N **Rulings (lead, date, ...)**` or `**Ruling (owner, date).**` with "They overrule older text" wording: latest 0.21 (`CONTRACTS.md:73`), 0.20 (`:66`), 0.19 (`:59`), 0.18 (`:53`), 0.17 (`:51`), 0.16 (`:49`), 0.15 (`:47`). Next number would be 0.22.
- **Plan's own rulings block** is in the plan file or PLAN-UI section 0 ("Rulings 1-10 of the lead's brief are binding", `PLAN-UI.md:3`).
- **DECISIONS numbering:** table rows `| D-n | date | Owner | text |` (`DECISIONS.md:5-14`). Last number used in the table is **D-9** (`DECISIONS.md:14`). D-7 is used in Notes (`DECISIONS.md:45`), so the next free table id is **D-10**. D-7 also appears in PLAN-UI.md:1 and CONTRACTS 0.15 (`CONTRACTS.md:47`). Append-only per header (`DECISIONS.md:3`).
- **PROGRESS.md:** newest entry first, bold date stamp at top (`PROGRESS.md:3`). Sections: "Where things stand" (around line 40), "Phase 6 before fix round 1", "To resume", "Definition of done" (around line 75), "Waiting for the owner" (around line 85). Ends with "Later, separately: git, GitHub and Cloudflare Pages. Not started; each needs a clear yes." (PROGRESS, end of "Waiting for the owner").
- **Research file:** `research-summary.md` labels facts CHECKED / READ / UNVERIFIED (`research-summary.md:3-6`).
- **Stage-plan ownership** lists "Coder may change ..." and "Checker writes tests" (PLAN-STAGE5.md:4 and tests section at the end, `PLAN-STAGE5.md:103`).

### 3. Code map
Top-level `src/` folders:
- `src/app/` UI shell (React), one page with layers; `src/app/layers/`, `src/app/sections/`, `src/app/club/`, `src/app/boba/` (3D).
- `src/order/` cart, pricing, build, status transition, device storage (pure except `__BUILD__` reads).
- `src/handoff/` delivery quote, Bangkok hours, order text, LINE URL and handoff plan (pure).
- `src/payments/` PromptPay payload, QR creation, PNG output, React component (`PromptPayQr.tsx`).
- `src/loyalty/` stamps ledger (pure except storage).
- `src/map/` Leaflet map and pin picker.
- `src/core/` money, validators, text sanitising, versioned storage (pure).
- `src/contracts/` types and constants only (`CONTRACTS 0.7`, `src/contracts/index.ts:1-12`).
- `src/content/` `menu.json`, `shop.json`, `strings.en.json`, `strings.th.json`, `images.ts`, `content.ts` loader.

Checkout path (file : key symbol):
- **Cart:** `src/order/pricing.ts:158` `addLine`, `:179` `setQty`, `:186` `repriceCart`, `:195` `acceptPrices`; `priceLine` at `:56` is the only pricing function (`CONTRACTS.md:279`). Cart UI: `src/app/layers/CartLayer.tsx`.
- **Checkout page:** `src/app/layers/CheckoutLayer.tsx`. `OrderForm` at `:59`, computes fulfilment at `:87`-ish: `const fulfilment: Fulfilment = form.fulfilment !== null && caps[form.fulfilment] ? ... : caps.pickup ? "pickup" : "delivery"` (CheckoutLayer.tsx, `OrderForm`). Fee and total: `quoteDelivery(shop, form.pin)` then `computeTotals(lines, used, fee ?? ZERO)` (same function, `const quote = isDelivery ? ...`). `place()` calls `placeOrder` and `club.noteOrder`, then `replacePath('/order/' + id)`. Nothing-sent text at `CheckoutLayer.tsx:128`.
- **Fulfilment choice:** radios with `testId` `fulfilment-pickup` / `fulfilment-delivery` (`CheckoutLayer.tsx`, `Radio` usage around the `PartHead n={1}` fieldset). Delivery section renders `<DeliveryPoint />` (`CheckoutLayer.tsx`, "isDelivery && (" block).
- **Delivery point UI:** `src/app/DeliveryPoint.tsx` (87 lines). `LocationOnly` (`:16`) when map is off or tiles fail: "use my location", accuracy warning 100 m. `DeliveryPoint` (exported) uses `quoteDelivery`, `PinPicker`, `requestLocation`. Geolocation only on tap: `src/app/location.ts:1-19`, `requestLocation`, `enableHighAccuracy: true`, `timeout 15000`, `maximumAge: 0`.
- **Delivery logic (pure):** `src/handoff/delivery.ts`: `haversineMeters` (`:11`, R=6371008.8, whole metres), `roundPin` (`:17`, 5 decimals), `feeFor` (`:23`, tiered first tier `<=`), `quoteDelivery` (`:28`, returns not_offered / pin_required / bad_pin / outside_radius / ok), `mapsUrl` (`:40`, google maps search URL). `quoteDelivery` returns `not_offered` when `shop.location`, radius, minimum or fee is null (`delivery.ts:29`).
- **Delivery gating capability:** `src/order/capabilities.ts:15` `offersDelivery`: requires location, radius, minimum, fee non-null and `cashOnDelivery === true || promptPayOffered(s)`. `cashDelivery` = `delivery && cashOnDelivery === true` (`capabilities.ts`, `getCapabilities` at `:34`).
- **Minimum:** `src/order/build.ts` `if (goods?.ok && offered && isDelivery) { const minimum = ...; if (minimum === null || !meetsMinimum(...)) errors.add("below_minimum") }` (build.ts around line 99-103). Note `minimum === null` is an error for delivery, consistent with fail-closed.
- **Totals:** `computeTotals` `src/order/pricing.ts:203` (reward `min(reward, subtotal)` at `:214`, fee added, total at `:216`-`:219`). `meetsMinimum` in `src/core/money.ts:51` (`>=`).
- **Pure pricing and worker portability:** `src/order/pricing.ts` imports only `contracts` and `core` (`pricing.ts:1-6`). `src/order/build.ts` imports `capabilities`, `customer`, `pricing`, `core` (`build.ts:1-10`). Neither imports React, DOM or localStorage (AR-01 enforces this, `tests/unit/architecture/imports.test.ts:9-25` MAY table; PURE list at `:23`). `Date` is used in `build.ts:22` only through UTC getters. `crypto` is not used in `src/order`.
  - **Blocker for Worker reuse:** `src/order/storage.ts:14,21,26,30,45` and `src/loyalty/storage.ts:8,15` read the global `__BUILD__` (declared by Vite `define`, `vite.config.ts:20`). Importing `src/order/index.ts` into a Worker would reference an undefined global unless the Worker build defines it. `src/order/index.ts:4` re-exports these storage functions, so importing the index pulls them in. The pure modules `pricing.ts`, `build.ts`, `capabilities.ts` do not need `__BUILD__`.
  - `src/handoff/index.ts:1-4` exports delivery, hours, orderText, and handoff; pure.
  - `src/core/index.ts:1-5` exports `validateShop`, `validateMenu`, `sanitiseText`, `normaliseTarget`, storage helpers. `core/storage.ts` takes `KeyValueStore`.
  - Import rule: other modules may only be imported through each module's `index.ts` (CONTRACTS 12.2, `CONTRACTS.md:505`-`:510`), so a Worker should import `src/order/index.ts` and not `src/order/build.ts`. The AR-01 test parses imports and forbids `fetch`, `crypto`, `navigator`, `performance`, `setTimeout`, `window` etc. in pure modules (`imports.test.ts:21`, `:23`). A Worker outside `src/` is not scanned.
- **Order building:** `buildOrder` at `src/order/build.ts:65` (`BuildInput` at `src/contracts/order.ts:67-73`). It takes `quote` from `quoteDelivery`, takes pin and fee only from the quote (`build.ts:95`-ish), `makeOrderId` at `src/order/build.ts:18`, `customerText` (`customer.ts:9`), `normalisePhone` (`customer.ts:18`). Order text: `buildOrderText` `src/handoff/orderText.ts:48`; `itemLines` `:16`, `totalLines` `:26`, `customerLines` `:35`.
- **Order placement orchestration (app side):** `src/app/place.ts:17`-`:57` `placeOrder`: uses `Date.now()` (`place.ts:26`), `crypto.getRandomValues` (`place.ts:10`), `device.redeemStamps`, `device.saveOrderOrNothing`, `device.putBack`. Redeem then save then build order, refund on failure (CONTRACTS 9.5).
- **PromptPay QR:** exists. `src/payments/payload.ts:37` `buildPayload` (EMVCo-style TLV: `00=01`, `01=11|12`, `29` account with `AID`, `58=TH`, `53=764`, `54` amount, `63` CRC; `crc16` at `:11`), `:74` `parsePayload`. `src/payments/payments.ts`: `createOrderQr` `:25` (requires amount, round-trips through parse, `mismatch` check), `checkImage` `:39`, `qrToPng` `:49` (uses DOM canvas). Uses `qrcode-generator` (`payments.ts:1`, `render` at `:12`, error level M, byte mode). No Thai PromptPay library. Amount formatting `formatPlain` (`core/money.ts`).
- **Delivery payload:** QR amount from `order.totals.totalSatang` (`src/app/layers/OrderLayer.tsx:30`, `createOrderQr(cfg, order.totals.totalSatang)`).
- **Order storage (device):** `src/order/storage.ts` `saveOrder` `:41`; `MAX_AGE_MS = 7d` `:7`, `MAX_ORDERS = 20` `:8`; `loadOrders` `:25` (newest first, dedupe by id, drops bad orders). Keys `chumi:orders:${__BUILD__}` (`storage.ts:26,45`). Device layer `src/app/device.ts` (`browserStore` `:27`), `LANG_KEY` and `LEDGER_KEY` at `device.ts:6-7`.
- **Orders page and status:** order page `src/app/layers/OrderLayer.tsx` (reads storage only, `ShopStatus` shown only when `CLUB_ON` and not `closed_on_device`, `OrderLayer.tsx:171`); steps in `src/app/layers/OrderSteps.tsx`; orders list in `src/app/sections/Orders.tsx`. Order state transitions in `src/order/build.ts:138` `transition` with the `NEXT` table (`build.ts:125`).
- **Staff page:** `src/app/sections/Counter.tsx` (`Counter` at `:14`). Reached by typing `/counter`; no PIN, no password, no auth found (`grep -i pin|password|auth` in Counter.tsx returned none). Statuses: `STATUSES = ["received","making","ready","pickedUp"]` (`Counter.tsx:10`). Club types `Status` at `src/app/club/types.ts:7`; `ClubOrder` `:8`; `Club` interface `:10`-`:24` (`setStatus`, `setReadyIn`, `claimFree`, `noteOrder`). Club implementation: `src/app/club/store.ts` (`KEY = chumi:club:${__BUILD__}` at `:7`, `createClub` at `:26`, `Date.now` default at `:26`). `CLUB_ON = __BUILD__ !== "final"` (`src/app/club/types.ts:5`).
- **Route:** `src/app/route.ts` (pure, 52 lines): `viewOf` `:12`, `closing`, trail logic; `src/app/router.ts` (`routeOf` `:16`, `PAGES` table at `:11-13` with `/counter` only when `CLUB_ON`); `Route` union at `router.ts:5-7`. Paths: `/`, `/cart`, `/checkout`, `/orders`, `/find-us`, `/privacy`, `/counter`, `/item/:id`, `/order/:id` (`router.ts:21-30`). Order id is validated in `App.tsx:44` by regex `^CM-\d{6}-[0-9A-Z]{6}$`.
- **Capability wiring:** `src/app/App.tsx:51` preview-only override `orderingWhenClosed: "allow"`; `App.tsx:62` `getCapabilities(content, getOpenState(shop.hours, now))`; capabilities are passed through `AppState` (`App.tsx:64-70`). UI gates on `caps.*` and `caps.ordering.on` (`CheckoutLayer.tsx`). `getCapabilities` in `src/order/capabilities.ts:34`; `launchReadiness` at `:56`. Final-build gate: `scripts/check-content.mjs` runs validators and prints `launchReadiness` gaps (`check-content.mjs:19-30`).
- **Customer-facing texts:**
  - "Delivery is not offered on this site at the moment." = key `checkout.deliveryUnavailable`, `src/content/strings.en.json:155` (Thai `strings.th.json:155`: "ขณะนี้ยังไม่มีบริการจัดส่งผ่านเว็บไซต์"). Shown at `src/app/layers/CheckoutLayer.tsx:141` when `!caps.delivery`.
  - "Nothing on this page is sent to the shop." = key `checkout.nothingSent`, `strings.en.json:148` (Thai `strings.th.json:148`). Shown at `CheckoutLayer.tsx:128` under the place-order button.
  - Other delivery keys: `checkout.delivery` (`en:152`), `checkout.pickupAt` (`:153`), `checkout.quote` (`:174`), `checkout.estimateNote` (`:175`), `checkout.minimum` (`:176`), `checkout.tooFar`, `checkout.error.*` (`:198-209`), `checkout.locationOnly.*` (`:192`), `pin.*`.
  - Order text templates are not strings: they live in `src/contracts/orderText.ts` labels (`ORDER_TEXT_LABELS`, `NOT_A_REAL_ORDER_LINE` at `:38`, `ORDER_TEXT_SEPARATOR` at `:36`).
- **Capability flags on or off:** `shop.json` nulls drive `getCapabilities` (table at `CONTRACTS.md:184-204`). Preview only: `src/order/capabilities.ts:10-11` placeholders allow pickup with null address or location; `build === "preview"` check at `capabilities.ts:37`-ish.
- **String keys:** `src/content/strings.en.json` and `strings.th.json`, keys flat `area.name`. `StringKey` derived from en (`src/content/stringKey.ts:1-4`). Parity test: `tests/unit/content/strings.test.ts`.

### 4. Menu and content data
- `src/content/menu.json`: `ownerApprovedOn: null` (`menu.json:3`) so `final` shows "menu coming soon" and takes no orders (`CONTRACTS.md:153`; `capabilities.ts:21`). 5 categories (`menu.json:4-10`), 10 items, option groups, 1 `variants` list per item.
- Lychee Tea `menu.json:109` is unpriced (owner's price open, `CONTRACTS.md:517-523`; PROGRESS "Waiting for the owner").
- `src/content/shop.json`: `name` Chumi (`:3`); `address` Thai+English Pak Kret address (`:4`, now filled per D-8); `location` 13.8877101, 100.52237 (`:5`); `phone` "+66820908555" (`:6`); `hours` Mon-Sat 10:00-19:00, `sun: []` (`:7`); `orderingWhenClosed: "block"` (`:8`); `lineAccountId: "@171bjvhw"` (`:9`); `promptPay: null` (`:10`); `pickupEnabled: null` (`:11`); `delivery` all nulls (`:12`); `loyaltyEnabled: null` (`:13`); `loyalty` all nulls (`:14`); `map` OSM tiles (`:15-20`); `privacy` contact and noticeApprovedOn null (`:21`).
- So today: address, location, phone, hours, LINE, map set. Delivery (radius, minimum, fee, cashOnDelivery), PromptPay, pickupEnabled, privacy contact and notice, loyalty all null.
- Shop schema types: `src/contracts/shop.ts:6-32` (`PromptPayConfig`, `DeliveryFee` tiered or flat, `DeliveryConfig`, `Shop`). `Shop.delivery` has no zone list, only one radius (single circle around `shop.location`).
- Images: `src/content/images.ts` maps `lychee-tea` (`:13`) per 0.18 a.
- Phone: `shop.phone` E.164 `^\+[1-9]\d{7,14}$` (`CONTRACTS.md:183`). Delivery phone is normalised to Thai `0xxxxxxxxx` by `normalisePhone` (`src/order/customer.ts:18`).
- Thai names for the menu are drafts awaiting the owner (`DECISIONS.md:27`).
- `src/content/content.ts:21-23` validates menu and shop with `profile` (`test` or `production`), and refuses all content if any file fails (`content.ts:22-24`).

### 5. Order schema today (src/contracts/order.ts)
```ts
export type Fulfilment = "pickup" | "delivery";                       // :17
export type PaymentMethod = "promptpay" | "cash" | "none";            // :19 (none iff total = 0)
export interface CheckoutForm { fulfilment; payment; name: string; phone: string|null; addressDetail: string|null; note: string|null }  // :20-23
export interface Cart { readonly lines: readonly CartLine[] }         // :16
export type OrderState = "prepared" | "line_open_requested" | "text_copied" | "marked_sent" | "closed_on_device";  // :35
export interface Order {                                              // :36-45
  id; revision; createdAt: EpochMs; lang; lines: OrderLine[]; totals: OrderTotals; fulfilment; payment;
  customer: { name; phone: string|null; addressDetail: string|null; pin: LatLng|null; note: string|null };
  rewardUsed: boolean; state: OrderState; stateAt: EpochMs; build: BuildKind }
export interface OrderTotals { subtotalSatang; discountSatang; feeSatang; totalSatang }   // :32-34
export const MAX_LINES = 30;                                          // :8
```
- `Order` has no delivery status, no tracking link, no payment status, no server id, no `pinAccuracy`. `customer.pin` is stored on device (delivery point).
- `Satang` is branded `number` (`src/contracts/money.ts:2`), 100 satang = 1 baht, `MAX_SATANG = 999_999_999_999` (`money.ts:3`), `MAX_QTY = 99` (`:4`).
- `Quote` type (`src/contracts/delivery.ts:4-7`); `HandoffDevice`, `Handoff` (`src/contracts/handoff.ts`); `KeyValueStore` and `StoreKey` (`src/contracts/storage.ts:3-6`).
- Cart type: `CartLine { lineId; itemId; variantId; selections; qty; seenUnitSatang }` (`order.ts:12-15`).
- `LineError` codes at `order.ts:47-52`. `BuildError` list at `order.ts:64-66` (includes `pin_required`, `outside_radius`, `below_minimum`, `total_changed`).
- Capability type: `src/contracts/capabilities.ts:8-13`.

### 6. Tests and tooling
- **Layout:** `tests/unit/` (vitest, `*.test.ts`/`.tsx`, 78 files under `tests/` total), subfolders `architecture/`, `build/`, `content/`, `payments/`, `app/`, `support/`, `tables/`, plus flat `core-*.test.ts`, `order-*.test.ts`, `handoff-*.test.ts`, `loyalty.test.ts`, `place-rollback.test.ts`. `tests/e2e/*.spec.ts` (Playwright; 14 specs incl. `preview`, `payments`, `handoff`, `journeys`, `final-build`, `stage3/4/5`, `map`, `states`). `tests/golden/menu.json`, `tests/fixtures/content` (ZZFIX shop, `tests/fixtures/content/shop.json:3-4`), `tests/harness/`, `tests/oracle/gen_tables.py`, `tests/support/copy.ts`.
- **Naming and IDs:** tests tagged `[AR-01]`, `[B-02]`, `[B-03]`, `[B-05]` and in e2e by plan IDs. Example: `tests/unit/build/output.test.ts:1-10` (describes "B-03 fixture content in the output").
- **Unit imports:** tests import `from "vitest"` and modules through `../../src/...` (e.g. `imports.test.ts` uses `typescript`, `node:fs`, `node:path` to parse source trees; the build tests use helper `tests/unit/build/build.ts`).
- **Vitest config** `vitest.config.ts`: includes only `tests/unit/**/*.test.ts(x)`, environment `node`, aliases `@content-data` to `tests/fixtures/content`, `define` copied from vite e2e mode (so `__BUILD__ = "test"`). Test timeout 10 s.
- **Unit script** `package.json` `test:unit` runs vitest under `TZ=UTC`, `TZ=Asia/Bangkok` and `TZ=America/Los_Angeles` (`package.json` scripts).
- **Playwright config** `playwright.config.ts`: testDir `tests/e2e`, `workers: 4`, `timezoneId: "Asia/Bangkok"`, project `phone` (Pixel 5), baseURL `127.0.0.1:4317`, webServer runs `vite build --mode e2e --outDir dist-e2e` then `vite preview`.
- **Scripts:**
  - `scripts/check-content.mjs` (30 lines): validates menu, shop, strings with `validateMenu/validateShop/validateStrings` in production profile, then runs `launchReadiness`, prints gaps; fails on validation issues or unverified PromptPay (`check-content.mjs:23-27`). Build step: `node scripts/check-content.mjs && vite build && node scripts/check-dist.mjs dist final` (`package.json` build script).
  - `scripts/check-dist.mjs` (45 lines): fails on `shop.json` not JSON; fails if the PromptPay target matches a published example (`PUBLISHED` list at `check-dist.mjs:15`); fails if any fixture ID (`ZZFIX`, test-*) appears in output (`:30-45`). `kind === "test"` exits 0.
  - `scripts/no-pages.mjs` (2 lines): exits 1 if `process.env.CF_PAGES` is set, i.e. the preview build must never run on Cloudflare Pages.
  - `scripts/fixture-guard.ts` (47 lines): Vite plugin: `e2e` (`test`) bundles may import tests/; final and preview may not import from tests/ (`fixture-guard.ts:14-47`); output folder checks (`dist`, `dist-preview`, `dist-e2e`).
  - `scripts/hash-owned.mjs` (17 lines): file hashing of owned files (not read in depth).
  - No script forbids network calls or external URLs. The only network-related rules are in the architecture test (forbidden globals `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`, `navigator`, `geolocation` outside `src/app`, `tests/unit/architecture/imports.test.ts:21`) and in CONTRACTS 0.5.
- **Eslint:** `eslint.config.js`: ignores `dist*`, `source`, `verification` etc.; `tseslint.configs.recommended`; `react-hooks` rules for `src/**`. No import-restriction rule; import rules are enforced by the AR-01 unit test, not by eslint.
- **tsconfig** `tsconfig.json`: `strict`, `noUncheckedIndexedAccess`, `allowImportingTsExtensions`, `paths: { "@content-data/*": ["./src/content/*"] }`; includes `src`, `tests`, configs.
- **vite.config.ts:** `kindOf(mode)`: `e2e`->test, `preview`->preview, else final (`vite.config.ts:6`). `define: { __BUILD__, __CONTENT_REVISION__ }` (`:20`). `__CONTENT_REVISION__` = first 12 hex of SHA-256(menu.json + "\n" + shop.json) (`vite.config.ts:14`). Output `dist`. Plugins: fixtureGuard, react, tailwind.
- **public/_headers:** only two header lines: `Referrer-Policy: strict-origin-when-cross-origin` and `X-Content-Type-Options: nosniff` (`public/_headers:1-3`). **No CSP, no connect-src, no img-src, no form-action.** Nothing in the repo sets a Content-Security-Policy (grep found none in index.html, _headers, ts, mjs).
- **index.html** has an inline `<script>` boot-failure handler (`index.html:21-30`+) and `<meta name="theme-color">`; no CSP meta.

### 7. Deployment
- No `wrangler.toml`, no `functions/`, no `_redirects`, no `worker/` folder, no `.dev.vars` found (`ls` returned none; `public/` holds only `_headers` and `img/`).
- `.nvmrc` = `24.22.3` (`.nvmrc:1`); `package.json` engines `node >=24 <25`.
- `scripts/no-pages.mjs` blocks preview on Cloudflare Pages via `CF_PAGES` env (`no-pages.mjs:2`).
- Output dirs `dist`, `dist-e2e`, `dist-preview` (all ignored by `.gitignore` `dist*/`).
- `public/_headers` is the only Cloudflare Pages config; Pages SPA fallback is not configured explicitly, but research-summary (2026-11-29) said "No `_redirects` rule is needed" (`research-summary.md:13`).
- The repo is not a git repo (task statement; `ls -la` showed no `.git`). D-1 and PROGRESS say Cloudflare Pages not started (`PROGRESS.md` "Later, separately", `DECISIONS.md:7`).
- No Worker, D1, or Wrangler code exists. A new Worker needs its own build and config; `vite.config.ts` only emits static `dist`.

### 8. Surprises
- **Money:** all money is integer satang in branded `Satang` (`src/contracts/money.ts:2`). `toSatang` rejects fractions (`src/core/money.ts:4`). `formatPlain` produces "4.22" for 422 (`money.ts`, `CONTRACTS 1`). No `toFixed` or `Intl` for money (CONTRACTS 1.2, `CONTRACTS.md:81`). `formatBaht` uses `th` vs `en` styles.
- **Time zone:** Bangkok UTC+7, fixed (`src/order/build.ts:12` `BANGKOK_OFFSET_MS`, `src/handoff/bangkok.ts:6-8` `OFFSET_MS`, `src/app/format.ts:8`). `Date` only via UTC getters. Tests run under `TZ=UTC`, `Asia/Bangkok`, `America/Los_Angeles`. The app clock still reads `Date.now()` (`App.tsx:23`, `place.ts:26`, `orderEvents.ts:9`).
- **Order ID:** `CM-YYMMDD-XXXXXX` (`CONTRACTS.md:257`; `src/order/build.ts:18-30`), 6 Crockford base32 chars, one random byte each `& 31` (5 bits per char, 30 bits total). Retries: 4 attempts (`src/app/place.ts:11`). ID regex in `src/order/parse.ts:10` and `App.tsx:44`.
- **20-order cap:** `MAX_ORDERS = 20` (`src/order/storage.ts:8`). Purge older than 7 days first (`storage.ts:7`, `:42`). The order being written is never purged by its own write and counts as one of the 20 (`storage.ts:39`, `CONTRACTS.md:317` area). Future-dated orders are kept (`CONTRACTS.md:0.8 d`).
- **Text sanitising:** `sanitiseText` order matters: control/separator chars to space, delete format/private-use/surrogates, NFC, collapse whitespace, replace curly quotes with `'`, cap combining marks at 4, trim (`src/core/text.ts:18-26`). `customerText` returns null instead of truncating (`src/order/customer.ts:9-13`). Caps: name 40, address 200, note 200 (`customer.ts:4-6`). `CAP_MENU_TEXT = 80` in parse (`src/order/parse.ts:13`).
- **Phone:** Thai digits accepted and converted; `+66` converted to `0...`; 9-10 digits starting `0` or `+` with 8-15 digits (`src/order/customer.ts:18-25`). Contract says E.164 only for shop phone (`CONTRACTS.md:183`).
- **LINE URL:** `https://line.me/R/oaMessage/{enc(id)}/?{enc(text)}`; encoder replaces `! ' ( ) *` (`src/handoff/handoff.ts:5-7`). LINE's length limit is unknown (`CONTRACTS.md:431`, H-2 test). `planHandoff` picks LINE only on iOS/Android or iPad-as-Mac, else copy (`handoff.ts:19-24`). Order text sent to the shop is Thai labels (`CONTRACTS.md:402`).
- **Delivery distance is straight line** (haversine), not route (`CONTRACTS.md:352`); `roundPin` 5 decimals (`delivery.ts:17-21`); `mapsUrl` uses `toFixed(5)` (`delivery.ts:41`).
- **Radius inclusive:** `distanceMeters > radiusMeters` is outside (`delivery.ts:36`), so equal is inside. Fee tier `distance <= upToMeters` (`delivery.ts:24-26`).
- **Pin accuracy warning:** `GOOD_ACCURACY_METERS = 100` (`src/app/DeliveryPoint.tsx:13`).
- **PromptPay gating gap:** `promptPayOffered` (`src/order/capabilities.ts:5`) checks only `promptPay !== null && accountName !== null`. The `verified` scan check (`isScanned`, `capabilities.ts:52`) is used only in `launchReadiness` (`:66`), so a runtime PromptPay offer in `final` does not check `verified` (CONTRACTS 3.3 and 0.14 a). Build-time gate `scripts/check-content.mjs:23-27`/`check-dist.mjs` does catch an unverified ID in the final build.
- **Delivery offer depends on PromptPay or cash:** `offersDelivery` (`capabilities.ts:15-19`) returns true with PromptPay configured even if `cashOnDelivery` is false.
- **Min order for delivery:** `minimum === null` is an error even on a shop that has not set it, and `minimumSatang > 0` shown to user (`CheckoutLayer.tsx`, "shop.delivery.minimumSatang !== null && shop.delivery.minimumSatang > 0"). `0` = no minimum (`CONTRACTS.md:166`).
- **`__BUILD__` in storage** and the club KEY (above) mean a Worker cannot reuse `src/order/index.ts` unchanged (see section 3).
- **Stored orders are re-validated on read:** `readOrder(entry, __BUILD__)` (`storage.ts:30`), including totals arithmetic (`CONTRACTS.md:316`). A bad order is dropped alone (`storage.ts:31-32`). Duplicate ids dropped.
- **Order status states are only the device handoff states;** `status.state.*` strings are constrained by forbidden words (`CONTRACTS.md:310`). A real order-status page would need new state words, which must be allowed in `status.state.*` only via a new ruling (the 4.6.3 list is a test-checked rule; check `tests/unit/content/literals.test.ts` and strings tests).
- **Staff page has no auth:** `/counter` is only gated by `CLUB_ON` (`router.ts:12`), with no PIN; the feature's PIN will be new code.
- **Club stamps:** `stampsOf` uses 9 per free drink (`src/app/club/store.ts:14`) hard-coded, not from a config.
- **Counter and club are preview/test only;** `CLUB_ON` is false in final (`src/app/club/types.ts:5`), so the final build has no status page at all today.
- **Fixture guard:** a Worker or new server folder importing from `tests/` would be refused by the fixture guard in final/preview (`scripts/fixture-guard.ts:14-47`).
- **`qrcode-generator` allowed only in `payments`** by AR-01 (`tests/unit/architecture/imports.test.ts:17`), despite the "barred" wording in CONTRACTS 0.17 c (`CONTRACTS.md:51`). Current code uses it (`src/payments/payments.ts:1`).
- **Unit tests pin text:** `tests/unit/content/literals.test.ts` forbids literal letters in JSX text and some attributes (per PLAN-UI, `PLAN-UI.md:1-40` note on literals). New UI strings must go through `strings.*.json`.
- **Gaps in the test suite for delivery:** no test for `quoteDelivery` with a flat fee and no tiers in e2e found in the file list I read (tests/unit/handoff-delivery.test.ts exists; not read in full).

### Could not find / not read
- No `.git`, no Cloudflare config, no D1 schema, no PIN anywhere in the repo.
- Did not read full PLAN.md, PLAN-UI.md or tests/unit/handoff-delivery.test.ts; only grepped section headers and keywords.
- Did not check `scripts/hash-owned.mjs` contents in depth.
- The 0.14 fix-round text was not verified as implemented beyond the header (`CONTRACTS.md:37`) and PROGRESS "Known problems" (not read in full).
- No record of a PDPA, privacy-notice text or a data-retention rule beyond CONTRACTS 9.6 and 0.6 (`grep -i pdpa` empty). The privacy notice text itself lives in `strings.*.json` under `privacy.*` (not read).
