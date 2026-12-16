# CONTRACTS — Chumi website, Stage 1

Binding interfaces and behaviour. Sources: `research-summary.md` (R), `menu-parsed.md` (M-n), `DECISIONS.md` (D-n). **[DEF]** = a default chosen where nothing was decided. **[UNV]** = needs a human check. Anything prefixed `test-` and every PromptPay ID in R§2 is test-only.

## 0. Global rules
0.1 TypeScript `strict`. Every type is deeply readonly. Expected failures return `Result`; functions below never throw and never mutate inputs.
0.2 Pure functions never read clock, randomness, storage, network, DOM or locale; F passes these in.
0.3 Fail closed: a null or invalid value removes a feature; it is never replaced by a guess.
0.4 There is no server. The site cannot know that an order was sent, received, accepted, paid or made, and never says so. What the owner receives is unauthenticated customer text: the owner must check prices, totals and the bank account.
0.5 No analytics, remote fonts, scripts or QR services. Third-party requests: map tiles, and LINE or Google Maps links on customer action.
0.6 No personal data in this site's URLs, history state or logs. LINE and maps links necessarily contain it.
0.7 `src/contracts/**` holds **types and constants only**. Executable shared code is `src/core/**` (marked "core" below), including `meetsMinimum(subtotal: Satang, minimum: Satang): boolean` (>=).

```ts
export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };
export type Lang = "th" | "en";
export interface Bilingual { th: string; en: string }   // both required
export type EpochMs = number;
export interface LatLng { lat: number; lng: number }
export type Profile = "production" | "test";
export type BuildKind = "final" | "preview" | "test";   // final and preview use the production profile
export interface ValidationIssue { file: "menu" | "shop" | "strings"; path: string; code: string }
```

0.8 **Rulings (lead, Phase 4).** (a) Issue paths may use `a.0.b`, `a[0].b` or `/a/0/b`. (b) `NotImplementedError` lives in `src/core/notImplemented.ts`, re-exported from `core/index.ts`; it stays until wave 4. (c) `load*`/`save*` read `__BUILD__`; Cart needs no `build` field because the key is per build. (d) The 20-order cap counts future-dated orders. (e) Strings always come from `src/content`, not `@content-data`. (f) A delivery fee of 0 still prints its line with 0. (g) `cashPickup` is false when pickup is off and `cashDelivery` is false when delivery is off. (h) `priceLine` with `variantId` null on a one-variant item uses that variant. (i) `pruneSelections` drops unavailable options. (j) The `map` capability is false when location is null; F shows the preview overview (3.3) only when tiles are configured. (k) `fromPrice` is the lowest, over all orderable variants, of that variant's price plus its own cheapest required choices. (l) Test author 1's other assumptions stand: null price is `unavailable`; delivery with a null quote is `pin_required`; independent `buildOrder` errors are returned together; short randomBytes is `no_random`; `buildOrderText` re-sanitises; duplicate earn/redeem entries are `corrupt`; `rewardUsed` iff discount > 0.

0.9 **Rulings (lead, end of Phase 4).** (a) Build messages are those in `tests/unit/build/build.ts` (`chumi-build: ...`). (b) C-03's accepted facts stand (name `Chumi`, OSM tiles, `orderingWhenClosed` `block` under D-6); any other non-null shop fact needs an Owner row in DECISIONS.md. (c) A failed save when a reward was redeemed: refund and no order; without a reward the order continues in memory with the storage notice. (d) The Craft Tea item may show one of its own cups. (e) `ShopMap` itself guarantees the 32 px side margins and the 60svh cap, and renders the address, directions link and fallback. (f) The frame and wording expectations listed by test author 2 (placement of stamps, open-state, clear-data, copy-fallback, location-only; "ask the shop", "location coming soon", "tap Send", "wait for the shop's reply") are binding for A, E and F: read the spec files for exact ids and text.

0.10 **Rulings (lead, wave 2).** (a) `Translate` throws on an unknown key or wrong parameters; F catches it and shows the boot-failure screen (exception to 0.1). (b) PromptPay targets: tag 01 must start `0066`, tag 02 must not; accepted. (c) `buildOrder` ignores a reward when the loyalty capability is off. (d) `stateAt` does not move on a "same" transition.

0.11 **Rulings (lead, wave 3).** (a) `ShopMap` accepts `location: LatLng | null` and `tiles: MapTileConfig | null`; F passes `map.overviewLabel` as the label for the overview, `""` as a null address, and never renders the overview in `final`. (b) F unmounts `PinPicker` on confirm, cancel and tiles-failed. (c) The picker's radius message is a warning only; the quote decides. (d) F gates stamps on `isConfigured(config, loyaltyEnabled)` and delivery on the capability; `order-time` is rendered once, by F. (e) `earn`, `redeem` and the ledger never see `loyaltyEnabled`, so (d) is the only gate.

0.12 **Rulings (lead, wave 4).** (a) Withdrawn: see 4.7 and 0.13. (b) F may run the pure `buildOrder` before `redeem`, so a form error never writes ledger entries. (c) With loyalty switched off, closing a prepared order refunds nothing. (d) While the menu, shop facts or privacy notice are not ready, saved orders show no LINE link, copy, text or QR; being closed does not hide them. (e) Checkout may preselect pickup and cash when they are offered.

0.13 **Rulings (lead, Phase 6, fix round 1).** (a) `saveOrder` always keeps the order it writes (4.7). (b) The text saying that the shop has not been told (`order.notConfigured`) is shown only in state `prepared`. In `line_open_requested`, `text_copied` and `marked_sent` with no LINE ID the page shows `order.notConfiguredAgain`, which says only that this site cannot send the order and does not know whether the shop has it. (c) A `closed_on_device` order shows no handoff section: no next-step heading, copy instructions or LINE link. (d) `QrText` gains `saveFailed`. If the QR picture cannot be made, `PromptPayQr` shows it in a `role="status"` element with test id `qr-save-failed`, and clears it on the next successful save. F passes `qr.saveFailed`: "The picture could not be saved. Use a screenshot, or copy the amount and the name into your banking app." Neither text claims a payment. (e) `fromPrice`: 0.8(k) as corrected. (f) A closed order keeps its details and its order text, and shows no ordering-off notice; its phone link goes with the handoff section. (g) The orders page and the privacy text say that orders over 7 days old, and all but 20, are removed when another order is saved. (h) Where section 8 says the page states that the shop has not been told, read "only while prepared". (i) **Failed reward order.** If the order is not stored after `redeem` was saved, F refunds. If that refund cannot be saved, F writes back the exact ledger it read before `redeem`, unless the stored ledger has since changed in another way (another tab); undoing a failed attempt is not pruning (9.3). If that also fails, or is skipped because the ledger has changed, the page says the stamps could not be put back. It never reports an order that is not stored. (j) The privacy text may say data stays until the customer or the browser clears it.

0.14 **Rulings (lead, Phase 6, fix round 2). NOT IMPLEMENTED: the owner stopped before this round; the code follows 0.13, and the changed `promptPay.verified` row in 3.3 and the `stamp-retry` id in 12.4 belong to this round too.** Only these would change; everything else stays.
(a) PromptPay at run time: 3.3 as changed. B1 decides it in the capability; F and the order page use only the capability.
(b) `qr.saveFailed`: "The picture could not be saved. Take a screenshot of the QR instead, or ask the shop how to pay." Nothing that is not on screen is named.
(c) Closing a `prepared` reward order: the refund is saved first. If it is not stored, the order is not closed and the page says the stamps could not be put back and the order is still open. If the close is then not stored, the ledger read before the refund is written back (same rule as 0.13 i) and the order stays open.
(d) `marked_sent` with loyalty configured and no earn entry for that order: the order page shows a button, test id `stamp-retry`, that tries the earn again. It is never shown otherwise. The earn stays at most once per order.
(e) Storage texts. `storage.newer`: says that what is done on this page is kept only until the page is closed, reloaded or left, so the order text must be copied or sent first; a reload is offered only after that sentence. `storage.unavailable` and `storage.writeFailed`: lost when the page is closed, reloaded **or left, also when LINE opens**; copy the order text first. `checkout.rewardNotSaved`: no order was placed, the reward could not be used on this device, and the total shown is now without it; it does not say "try again" alone.
(f) `order.cannotKnow` says only what the site cannot know. "Please wait for the shop's reply" is a separate text (`order.waitForShop`), shown only in `line_open_requested`, `text_copied` and `marked_sent`, and it names no chat. The QR's own `waitForShop` stays.
(g) Advice that cannot be followed: "choose pickup" only when pickup is offered; "send the slip in LINE" and "open LINE" only with a LINE ID (otherwise "send the slip to the shop"; `qr.sendSlip` gets a second text); "you can move the map" only while the map is shown; "correct the marked parts" only when a field is marked; an item that cannot be ordered shows its name, description and "ask the shop", with no selectable choices, no quantity and no add button.
(h) Accepted and left for Stage 2: a failed state write at the moment LINE opens, followed by a reload; the memory copy winning over another tab after a failed write; a cart that could not be emptied after an order was saved; focus after some buttons; "1 stamps".

0.15 **Rulings (lead, 2026-12-01, redesign D-7). These overrule any older text they contradict; PLAN-UI.md gives the detail.** (a) **One page.** The site is one scrolling page (hero, menu, find us, orders, privacy, footer). The paths of 12.3 stay valid: `/item/:id`, `/cart`, `/checkout` and `/order/:id` open a layer over the page; `/find-us`, `/orders` and `/privacy` scroll to a section. The header with `lang-switch` and `cart-link` stays usable above every layer. Exactly one `h1` at any time. Every id in TEST_IDS stays on the element with the same role; the same id may now also exist on the page behind a layer. (b) **Motion replaces 11.6.** Keyframes, the Web Animations API and the `motion` package are allowed. Kept: movement uses transform and opacity only; nothing needs motion to work; no animation blocks a tap; under `prefers-reduced-motion: reduce` nothing moves, scales or rotates and no loop runs (opacity and colour up to 150 ms may remain; Leaflet's animations stay off); the elements `item-price`, `cart-subtotal` and `total` carry no transition or animation themselves and hold the exact final text at once, never a counted number; the QR is fully drawn in its first frame. (c) **Imports (12.2).** `src/app` may also import `motion`. Fonts are self-hosted `@fontsource` packages imported from CSS; no request to a font host. `src/map` stays on Leaflet and React. (d) **No map without a location, in any build.** This replaces the Thailand overview of 3.3, 0.8 (j) and 0.11 (a): with `location` null the find-us section shows a designed "location coming soon" panel, mounts no Leaflet and requests no tile. Preview ordering by pickup with the placeholder address is unchanged. (e) **Map gesture (10.2, D-6).** The page map uses the two-finger mode: one finger and a plain wheel scroll the page; two fingers, pinch, mouse drag, the buttons, the keyboard and Ctrl or Cmd + wheel move the map; the hint is always visible. No side gutters in this mode. The pin picker stays one-finger. `MAP_GESTURE` in the contracts file is left as it is and no longer read by the app. (f) **Pin picker (10.3)** is full screen under 1024 px and a centred dialog above. (g) **Ownership for this work.** The coder may change `src/app/**`, `src/map/**` except `directions.ts`, `index.html` outside the boot-failure block, new keys in both strings files, `package.json` dependencies and lock file. Frozen: `src/core`, `src/order`, `src/payments`, `src/handoff`, `src/loyalty`, `src/contracts`, `menu.json`, `shop.json`, and the files PLAN-UI.md lists under "must not change". The coder does not edit `tests/**`; the checker updates tests that encode an overruled rule and lists each change. (h) The printed slogan "Bubble Up Your Happiness" is shown as printed in both languages from `src/app/brand.ts`; no Thai slogan is invented. (i) 0.14 is still not implemented and is not part of this work.

0.16 **Rulings (lead, 2026-12-01, Stage 2, D-8 and D-9). They overrule older text.** (a) **No server exists yet.** Accounts, stamps, order status and referral codes go through one small interface (`src/app/club/`) with a single on-device implementation (localStorage, live across tabs). Nothing pretends to be a server: where a customer sees them, the page says they are kept on this device. They are offered in `preview` and `test` only; in `final` they stay hidden until a real backend replaces the implementation. (b) **Status** (received, being made, ready, picked up) and the pickup estimate are only ever set by a person on the staff page `/counter`, reachable in `preview` and `test` only; the page never advances a status by timer and never invents a time. (c) **Stamp card:** buy 9, get 1 free (owner). One stamp per drink, granted when staff mark an order picked up. The free drink is claimed at the counter; checkout totals never change, and `src/loyalty` stays off and untouched. No tiers: the owner's note calls them too much for one shop. (d) **Login** is optional: name and phone, on this device, no password, not called verified. It is never needed to order. (e) **Bestsellers** are the four Chumi Classics (owner: "best sellers are the boba"); the signature is Assam Milk Tea with pearls. **New** is only what the owner's printed menu calls new or seasonal: Pudding ("new topping") and Lychee Tea ("seasonal"). (f) **Allergen and caffeine notes** state only what an item's printed name or description itself says ("made with tea", "made with milk"), plus "ask the shop about allergies". Never "free from", never "caffeine-free". (g) **3D:** `three` is allowed in `src/app`, loaded only when needed; the boba section scrubs with normal scrolling in a sticky stage and never captures the wheel or touch. With reduced motion or no WebGL a still picture stands in. Foam is drawn as the froth on a finished milk drink, never as a thing to buy. (h) **Preview ordering** is not blocked by opening hours, so that the owner can try it at night; the open or closed state shown stays true. (i) Signature colour: the logo's pink. (j) The logo is the owner's own (`source/store/logo-mark.png`). (k) Test changes stay minimal: only tests that encode an overruled rule.

0.17 **Rulings (lead, after PLAN-STAGE2).** (a) PLAN-STAGE2.md is accepted, with no lid. (b) 0.16 (f): the printed category heading counts, so Genmai, Matcha and Hojicha get `notes.tea`; a printed "Latte" counts as milk, so Matcha and Hojicha Latte also get `notes.milk`. (c) AR-01 may allow `three`; `qrcode-generator` stays barred. (d) The ponytail rules apply: smallest complete change, no unasked options or abstractions, one small test for each new piece of non-trivial logic (club stamps, recipe mapping, timeline).

0.18 **Rulings (lead, 2026-12-02, Stage 3, owner's requests; detail in PLAN-STAGE3.md). They overrule older text.**
(a) **Lychee picture.** The owner allowed the picture `source/drinks/lychee-creamer.png` for Lychee Tea (2026-12-02). It is copied byte for byte to `public/img/lychee-tea.png` and mapped in `images.ts` under `lychee-tea`. This replaces the ban in 2.7 and M-1; IM-02 is rewritten to assert the picture is present. Lychee Tea stays unpriced, cannot be added, and has no 3D recipe. `images.ts` and `public/img/` may change for this one entry only.
(b) **Intro.** A short intro overlay (at most 2.2 s) on each full load of `/` is allowed despite older "no entrance animation" text and 11.6 (already replaced by 0.15 b). It never blocks input (pointer-events none; any key, click, tap, wheel or tab switch skips it), is `aria-hidden`, has no heading, never plays with reduced motion, on `/counter`, on a deep link to a layer or section, or twice in one page load, moves only transform, opacity and clip-path, and waits for no font, image or 3D chunk.
(c) **Map still picture.** A one-off capture of the OSM tiles around the shop (`src/app/assets/map-still.jpg`, made by `tools/capture-map-still.mjs`) lies under the live tiles and replaces them when they fail, with the pin, the attribution, the directions link outside the map and a retry button (10.6 otherwise kept, `map-fallback` kept). The 8 s timer counts visible time only and never fails once a tile has loaded. Tiles of the shop map may be tinted by a CSS filter; the pin and the pin picker are not.
(d) **Map extras.** A recentre button and a pin that opens a small card (store photo, today's hours as already shown, directions link) are allowed; gestures stay as 0.15 (e). The S3 tests are written by the checker; the coder still edits no test.

0.19 **Rulings (lead, 2026-12-02, Stage 4, owner's requests; detail in PLAN-STAGE4.md). They overrule older text.**
(a) **Owner asked (2026-12-02):** the hero photo must read as boba with nothing cut off; the intro may be polished and get a click sound; the menu sections must be bolder and more colourful with little blank space; the rest of the page cleaned up.
(b) **Hero.** A new cut-out of the Assam cup from `source/store/classics-poster.png` (`src/app/assets/hero-cup.webp`, made by `tools/cut-hero-cup.mjs`) shows the whole rim and a faded base; no pixel of the price badge or the splash. `hero-assam.png` stays until the lead approves the new cut. Decorative CSS pearls may drift around it; nothing else is added to the picture.
(c) **Sound.** Short synthesized clicks (Web Audio, no file, ≤ 60 ms, low volume) on the intro's pearl and straw landings and on add to cart. Never before the visitor has interacted (`navigator.userActivation.hasBeenActive`), never with reduced motion or a hidden tab, never queued, never throws. **Limitation:** browsers block page audio until the visitor clicks, taps or types, and those inputs skip the intro, so on a normal load or refresh the intro is silent; the owner is told so.
(d) **Menu bands.** Each category gets a band colour taken from its drinks (Classics #a30b55, Craft Tea #8a4a12, Fruit Tea #ffb547, Japanese Tea #4f6b2a, Seasonal #f4b6cb), allowed beside the one pink family; every text pair ≥ 4.5:1, focus ring ≥ 3:1. Only menu.json names, prices, descriptions and option names appear; test ids, links and the category bar are unchanged.
(e) Tests: S4-1..S4-12 in `tests/e2e/stage4.spec.ts` and `tests/unit/app/sound.test.ts`, written by the checker; the coder edits no test.

0.20 **Rulings (lead, 2026-12-02, Stage 5, owner's requests; detail in PLAN-STAGE5.md). They overrule older text.**
(a) **Owner asked (2026-12-02):** a slower, dramatic intro that matches the theme, and a good scroll-in effect like lusion.co.
(b) **Intro.** 0.18 b stands except the length: about 3.3 s, hard cap 3.6 s (never above 3.8 s). A dark stage that lights up, the cup rising with a 3D tilt, pearls, straw, logo writing in, a held beat, then the cup zooms out under the bloom and the hero picture settles from scale 1.06. `filter` may also animate. Any input still skips it in ≤ 160 ms.
(c) **Scroll-ins.** Extended `data-reveal` variants (`head`, `pop`, `group`, `wipe`, band flow via `:has`) move only transform, opacity and clip-path, play once, each ≤ 700 ms with 40–80 ms staggers; the hidden start exists only while script has set `data-reveal-state="wait"`; reduced motion = opacity only. Text is split into word spans only with its text content and accessible name unchanged.
(d) **No scroll-jacking (0.15 e kept).** Native scrolling; no smooth-scroll library, no pinning, no wheel/touch handler. The only scroll-linked motion is the hero picture's parallax (transform, passive), off under reduced motion, paused loops or Save-Data. The 3D section keeps its own scroll; only its heading's word spans are added.
(e) Tests: S5-1..S5-6 in `tests/e2e/stage5.spec.ts`, written by the checker, plus the intro timeouts in stage3, stage4 and preview specs; the coder edits no test.

0.21 **Ruling (owner, 2026-12-04).** The boba section ends with a sealing machine pressing a film lid with the Chumi logo onto the cup; this overrules "with no lid" in 0.17 (a). The drink builder stays without a lid.

0.22 **Ruling (owner, 2026-12-05, Stage 6: delivery and pickup orders that reach the shop; detail in PLAN-STAGE6.md, schemas in section 14). It overrules older text.**
(a) **Owner asked:** a customer can choose Delivery (and, by the owner's later answer, Pickup) and pay drinks + delivery fee by PromptPay QR; the order reaches the shop on LINE; the shop confirms payment, books GrabExpress/Lalamove in the courier's own app and pastes the tracking link; the customer sees it on a status page. Decisions D-1 (Cloudflare Pages + one Worker + D1), D-2 (PromptPay dynamic QR + slip upload, owner confirms by hand), D-3 (shop books couriers by hand; Lalamove API is a later Phase B).
(b) **Overruled, for orders (delivery and pickup) sent through the Worker only** (pickup orders, and builds with no API base, keep the old text and behave exactly as today, existing tests unchanged): **0.4** (there is now a server; the site says an order was received only when the Worker answered 201, and says payment was confirmed only when the shop set that status); **0.5** (one more third-party request is allowed: the Worker at `VITE_API_BASE`, only on the customer's tap on "Place order", on slip upload, on the status page and on the shop page); **0.6** (a status URL carries a 128-bit token, which is not personal data; names, phones, addresses and pins stay out of every URL, history state and log); **0.16 a and b** (for delivery orders the status comes from the Worker; `/counter` and the on-device club stay as they are, preview and test only); **4.6.2 and 4.6.3** (the forbidden words stay forbidden in `status.state.*`; the new words live only in `remote.*` and `shop.*` keys); **5.4** (for a delivery order the fee is binding, computed by the Worker); **0.16 and 4.2 on cash** (with an API base set, orders are PromptPay only); **7.7 and 13.5** (the QR of a delivery order is shown as soon as the Worker has accepted the order, never before, with text that the shop confirms payment after it sees the slip); **12.1 and 12.2** (new folders `src/remote/`, pure, and `worker/`; `fetch`, `crypto` and `Date.now` may be used in `worker/` and `src/app/remote/`, never in `src/remote/`; Builder B also owns `tsconfig.json`, `package.json` and `eslint.config.js` for this stage; `app` may import `remote`); **4.7** (`StoreKey` gains `"remote"`); **12.3 and 12.4** (routes `/status/:token` and `/shop`; the new test ids of PLAN-STAGE6 §5); **PLAN.md "Out"** (backend, admin, automatic owner messages and live shop-side status are in, for delivery orders).
(c) **New rules.** (1) The Worker recalculates every order from the menu and shop bundled with it and refuses any difference; no client price is read. (2) `courier_booked` cannot be set unless `payment_confirmed_at` is set; the handler and a D1 CHECK both enforce it. (3) Secrets exist only as Worker secrets. (4) Stored personal data: name, phone, pin, address note, order note. Unpaid and cancelled orders are deleted 30 days after creation, delivered or picked-up orders 30 days after that event, and every order 90 days after creation at most; slips go with their order. LINE chats are outside this deletion, so the LINE text carries no name, phone, address, note or pin, and the owner is told to delete old chats. (5) Customer text has Thai and English; the LINE text for the shop is Thai (14.5), one push per order. (6) Tests use no network and take no real payment. (7) A customer whose order could not be sent is told so and can retry or use the old LINE handoff; an order is never silently lost.
(d) **Owner answers (2026-12-05, recorded in the plan's gate).** (1) Unpaid orders are cancelled automatically 2 hours after creation; the customer's status page says so plainly with the cancel time in Bangkok time, Thai and English; a slip adds 2 hours once and never stops the cancel; the Worker checks on the 5-minute cron and lazily on every read. (2) Pickup orders also go through the Worker, the LINE push and the shop page, with the same PromptPay QR, no fee, no minimum, no pin or address; with no API base pickup is exactly as today. (3) Zones, fees and minimum match the owner's GrabFood settings and are data in `src/content/shop.json`, supplied by the owner from the GrabMerchant app; nothing in the code or the tests depends on them (tests use fixtures); what the shop pays GrabExpress or Lalamove can differ from the GrabFood price. (4) Retention counts "picked up" like "delivered".
(e) **Still open at the gate:** zone, fee and minimum numbers, PromptPay account, LINE token and receiver, shop PIN, Cloudflare account, privacy contact (PLAN-STAGE6.md, "Gate: owner choices"). Until shop.json holds the values and `VITE_API_BASE` is set, the site behaves as before (0.3).
0.23 **Ruling (owner, 2026-12-05, Stage 7: Grab-style delivery; detail in PLAN-STAGE7.md, schemas in section 15). It overrules older text.**
(a) **Owner asked:** "Use my location" gives a stored delivery quote; the customer pays by PromptPay and watches a live status page (paid, making, rider assigned, picked up, delivered); the shop taps Accept and "Ready in 5 min" and the Worker books GrabExpress; an "Order on Grab instead" sheet that says the basket does not move, lists the items with a Copy button, links to `GRAB_URL` and never claims items were added to Grab.
(b) **Overruled:** D-2 and 0.22 (a) on payment (with `PAY_MODE=gateway` a verified gateway webhook confirms payment; `manual`, the Stage 6 slip + staff confirm, stays the permanent fallback); D-3 and PLAN-STAGE6 "Out" on courier APIs (with `GRAB_MODE=sandbox|live` the Worker books GrabExpress; `manual`, staff booking + pasted link, stays the fallback); 14.1 (types grow as 15.1); 14.2 (replaced by 15.2: `payment_confirmed → ready` now passes `accepted`); 14.3 (endpoints added in 15.3); 14.4 (migration 0002, 15.4); 14.5 and 0.22 (c)(5) "one push per order" (a gateway order's push is sent when it is paid, plus at most one alert per cause, 15.5); 14.7 (additions in 15.6); PLAN-STAGE6 polling every 20 s (now 5 s while open and visible); 0.22 (b) on 0.5 (the Worker also calls the gateway and Grab; the browser calls only the Worker and loads the gateway's QR image).
(c) **New rules.** (1) Totals come from the menu plus a stored, unexpired server quote; no client price is read. (2) PAID is set only by a verified payment webhook (gateway orders) or by the staff (manual-pay orders). (3) Rider states need PAID + ACCEPTED, enforced by the handler and a D1 CHECK. (4) Statuses move only forward along 15.2. (5) Webhooks are verified before parsing and are idempotent on the stored event id; every Grab status is stored. (6) Delivery at most 5 km in a straight line from the shop pin. (7) Secrets only in Worker env; tests use provider fakes, no real charge or booking. (8) Maps stay on Leaflet; MapLibre needs the owner's yes. (9) `GRAB_MODE=live` stays off until Grab's webhook authentication is confirmed in sandbox; a Grab booking is claimed in D1 before Grab is called and never retried automatically; a cancelled unpaid gateway charge is voided.
(d) **Open at the gate (PLAN-STAGE7 "Gate"):** pay-then-accept (recommended), who covers a booked Grab price above the quote (recommended: the shop), the Stripe and GrabExpress accounts, Leaflet instead of MapLibre.
0.24 **Ruling (owner, 2026-12-05, D-12): the gateway is Opn Payments (Omise), not Stripe; the customer picks the method per order: card, TrueMoney Wallet, K PLUS or PromptPay QR (section 15.1, 15.3, 15.5). Refunds stay manual. Overrules the Stripe parts of 0.23 and section 15.**

## 1. Money (core)
```ts
export type Satang = number & { readonly __brand: "Satang" };   // 100 satang = 1 baht
export const MAX_SATANG = 999_999_999_999;                      // 13 characters in a QR amount
export const MAX_QTY = 99;
export type MoneyError = "not_integer" | "negative" | "overflow" | "bad_qty";
export function toSatang(n: unknown): Result<Satang, MoneyError>;             // integer, 0..MAX_SATANG
export function addSatang(a: Satang, b: Satang): Result<Satang, MoneyError>;
export function subSatang(a: Satang, b: Satang): Result<Satang, MoneyError>;  // a < b: "negative"
export function mulSatang(a: Satang, qty: number): Result<Satang, MoneyError>; // qty not an integer 1..MAX_QTY: "bad_qty"
export function formatPlain(s: Satang): string;            // 422 -> "4.22", 42000 -> "420.00"
export function formatBaht(s: Satang, lang: Lang): string; // th "1,234 บาท", en "฿1,234"; ".50" only if satang are not 0
```
1.1 `toSatang`: non-number, NaN, ±Infinity or fraction → `not_integer`; `-0` → 0.
1.2 Integer and string arithmetic only: baht = `(s - s % 100) / 100`. No `toFixed`, `parseFloat`, `Intl`. ASCII digits.
1.3 JSON stores integer satang in fields ending `Satang`.
1.4 **Order of operations**, checked at each step; any error aborts the order:
1. `unit = variant.priceSatang + Σ selected option.deltaSatang`
2. `lineTotal = unit × qty`
3. `subtotal = Σ lineTotal`
4. minimum (delivery only): `subtotal >= minimumSatang`, so **before reward and before fee**
5. `discount = min(rewardSatang, subtotal)`, 0 with no reward
6. `goods = subtotal − discount`
7. `fee` = delivery fee, 0 for pickup; never reduced by a reward
8. `total = goods + fee`

Prices are final: no tax, service charge or rounding step.

## 2. menu.json (`src/content/menu.json`)
```ts
export type Id = string;      // ^[a-z0-9]+(-[a-z0-9]+)*$, 1..48 chars; never reused for another thing
export interface Variant {    // any priced column; nothing else is assumed
  id: Id; label: Bilingual | null; priceSatang: Satang | null; available: boolean }
export interface Option {
  id: Id; label: Bilingual; description: Bilingual | null; deltaSatang: Satang | null; available: boolean }
export interface OptionGroup {
  id: Id; label: Bilingual; selection: "single" | "multi"; min: number; max: number; // required: min >= 1
  options: Option[] }
export interface MenuItem {
  id: Id; categoryId: Id; name: Bilingual; description: Bilingual | null; available: boolean;
  variants: Variant[];                                       // 1..12
  optionGroups: { groupId: Id; variantIds: Id[] | null }[] } // [] = no options; null = all variants
export interface Category { id: Id; name: Bilingual }
export interface Menu {
  schemaVersion: 1; ownerApprovedOn: string | null;          // YYYY-MM-DD; null = draft
  categories: Category[]; optionGroups: OptionGroup[]; items: MenuItem[] }
export function validateMenu(raw: unknown, p: Profile): Result<Menu, ValidationIssue[]>; // core
```
2.1 **Validation.** All issues are collected; any issue invalidates the whole menu.

| code | rule |
|---|---|
| `shape` | wrong type, missing or unknown key (so no image, rating, review or badge), wrong schemaVersion, variant count outside 1..12 |
| `missing_language` | th or en empty or whitespace-only |
| `bad_text` | untrimmed, over cap (names/labels 80, descriptions 300), not NFC, or contains Unicode Cc/Cf/Zl/Zp |
| `bad_id` / `duplicate_id` | IDs unique: category, item, group per kind; variants in item; options in group |
| `bad_money` | not null and fails `toSatang`; negative prices and deltas are rejected |
| `unknown_ref` / `duplicate_ref` | ref not found / group bound twice to an item, or repeated or empty `variantIds` |
| `bad_min_max` | not integers with `0 <= min <= max <= options.length`, max = 0, or single with max ≠ 1 |
| `empty` | category with no items, or group with no options |
| `label_required` | more than one variant and any label null |
| `bad_date` | not a real calendar date |
| `test_data` | production: any category, item or group ID starts `test-`; test: any does not |

2.2 **0 and null.** `0` = a choice at no extra charge. `null` = price unknown. A null-priced variant shows "ask the shop" and is not orderable; a null-delta option is not selectable.
2.3 **Orderability.** An option is selectable iff `available` and delta is not null. A variant is orderable iff item and variant are available, its price is not null, and every group applying to it has at least `min` selectable options. An item is orderable iff some variant is. Unorderable entries stay visible, marked.
2.4 Each option is chosen at most once per unit. Nothing is preselected, except the variant when the item has exactly one.
2.5 **The real menu** (transcribed from `menu-parsed.md`; A records it, the owner approves it):
- English text exactly as printed. Thai text is **our draft translation** until `ownerApprovedOn` is set; that date needs a DECISIONS.md row.
- Teas, fruits and sweetness levels have no printed price: recorded as `0`, confirmed by the owner's approval. Classics: one unlabelled variant each.
- Craft Tea: styles are variants (70/75/80 baht); tea is a required single group, "Taste" lines go in `Option.description` and "Benefit" lines are omitted (M-9). All 12 combinations [DEF, M-7].
- Fruit Tea: one item, required single group "fruit" [DEF, M-6]. "Alpine tea base" and "roasted rice tea" are item descriptions, asterisks dropped (M-8).
- Sweetness: required single choice on every drink, nothing preselected (M-5). Toppings: one multi group on every drink, min 0, max = number of toppings [DEF, M-3]. Oat milk: a separate group bound to **no** item until M-2 is answered. Pudding is a topping, never an item.
- Lychee Tea: one unlabelled variant, price null, visible, not orderable, **no picture** (M-1).
- No size, temperature or ice group exists.

2.6 **Golden test.** The test author writes a table from the pictures in `source/menu/`, not from menu.json. The table covers items, variants, options, prices and deltas; these must equal it, matched by English name with case, spaces and hyphens folded, with nothing extra. Where nothing is printed the table says `none printed`: expected 0 for tea, fruit and sweetness, null for Lychee Tea. Category and group labels have their own allowlist. Bindings are checked against 2.5 instead. **Only the test author edits the table, and only from a DECISIONS.md row that states the owner's value**; QA compares it with that row. Every menu `th` text contains Thai script, except an allowlist (`0%`, `30%`…).
2.7 **Pictures (A).** `src/content/images.ts`: `export const images: Record<string, string>`, keys `itemId`, `itemId/variantId` or `groupId/optionId`, values file names in `public/img/`. Tests: every key refers to the menu and every file exists. `lychee-creamer.png` is not copied to `public/img/`. A missing picture shows nothing. `alt=""` because the name is beside it. Until M-4 is answered, the menu page says that pictures may show toppings that are not included.
2.8 **Draft menus.** With `ownerApprovedOn` null, `final` shows "menu coming soon" and takes no orders; `preview` and `test` show it and order from it. `preview` also shows `preview-banner` on every route, in Thai and English together, always and not dismissible, even when the menu is approved; `final` never renders it and has no `preview-banner` test ID. The live price (D-3) works whenever the menu is shown, even while ordering is off; only add-to-cart is disabled. An empty menu is "coming soon" in every build.

## 3. shop.json (`src/content/shop.json`)
All keys are required; unknown is an explicit `null`.
```ts
export interface PromptPayConfig {
  target: string;                     // §7.1
  accountName: string | null;         // payee name the bank app should show
  verified: { on: string; target: string; accountName: string } | null }   // what the owner scanned; enforced only by the final build
export type DeliveryFee =
  | { kind: "flat"; feeSatang: Satang }                          // 0 = owner said free
  | { kind: "tiered"; tiers: { upToMeters: number; feeSatang: Satang }[] };
export interface DeliveryConfig {
  radiusMeters: number | null; minimumSatang: Satang | null;     // 0 = owner said no minimum
  fee: DeliveryFee | null; cashOnDelivery: boolean | null }
export interface MapTileConfig {
  urlTemplate: string;                // https with {z} {x} {y}; no credentials
  attribution: { label: string; url: string }[];                 // at least 1; text and https URLs
  minZoom: number; maxZoom: number }
export interface Shop {
  schemaVersion: 1;
  name: Bilingual | null; address: Bilingual | null; location: LatLng | null;
  phone: string | null;               // E.164
  hours: Hours | null; orderingWhenClosed: "allow" | "block" | null;
  lineAccountId: string | null;       // Official Account, ^@[0-9a-z._-]{1,30}$
  promptPay: PromptPayConfig | null; pickupEnabled: boolean | null; delivery: DeliveryConfig;
  loyaltyEnabled: boolean | null; loyalty: LoyaltyConfig; map: MapTileConfig | null;
  privacy: { contact: string | null; noticeApprovedOn: string | null } }
export function validateShop(raw: unknown, p: Profile): Result<Shop, ValidationIssue[]>; // core
```
3.1 `validateShop`: strict keys; text as §2.1; coordinates finite and in range, (0,0) rejected; distances positive integers; tiers strictly ascending with the last `upToMeters === radiusMeters`; §6.2; §7.1; §9.1 (non-null values); real dates; E.164 `^\+[1-9]\d{7,14}$`; `privacy.contact` 1..120; integers `0 <= minZoom <= maxZoom <= 22`.
3.2 **Test IDs.** `scripts/check-dist.mjs` (lead) normalises the shop.json target, compares it with a list kept only in that script, and fails the build on a match. `dist` is scanned for fixture IDs and `ZZFIX`, not for PromptPay IDs.
3.3 **Consequence of each null.**

| Field null | Consequence |
|---|---|
| name | neutral placeholder; no ordering |
| address or location | pickup not offered; without location also no marker, directions or delivery |
| phone | hidden |
| hours | state `unknown`, never "closed"; ordering allowed, with text that hours are unknown |
| orderingWhenClosed | treated as `block` [DEF] |
| lineAccountId | copy-text only, saying the site cannot send the order |
| promptPay or accountName | QR not offered |
| promptPay.verified | `final`: PromptPay is not offered and no QR is shown, also on stored orders, unless `verified` equals the current target and accountName. `preview`, `test`: none. **The final build also fails** if promptPay is set and `verified` is null, or its target or accountName differs from the current value (so editing the ID later needs a new scan) |
| pickupEnabled | pickup not offered |
| delivery radius, minimum or fee | pickup only |
| cashOnDelivery | no cash for delivery; if QR is off too, no delivery |
| loyaltyEnabled, or any loyalty value | loyalty hidden, nothing recorded |
| map | address and directions link, no tiles |
| privacy.contact or noticeApprovedOn | `final`: no ordering. `preview`, `test`: allowed |

**Placeholders (D-6).** The shop name is `Chumi`, as printed on the menu, in both languages. In `preview` only, a null address, location or pickupEnabled does not stop pickup: the page shows the "coming soon" placeholder instead, and ordering works by pickup and cash. In `final` every row above applies unchanged. A null location with tiles configured: `preview` shows a country-level Thailand overview (no marker, no directions, text "location coming soon"); `final` shows no map. The map config may hold the OpenStreetMap tile URL and attribution (gate item 8). No PromptPay ID, LINE ID, hours, address, coordinates, delivery or stamp value may be filled in as a placeholder.

Cash at pickup is on (D-2). The final build fails only for invalid content, fixtures, or an unverified PromptPay ID. Other gaps are reported. Stage 1 is not "done" without PromptPay and delivery unless the owner says so.

3.4 **Capabilities (B1).** The UI is gated on these, never on raw nulls. D-13 (2026-12-05): `no_fulfilment` and `privacy_not_ready` are no longer returned (the site collects no personal data, so a missing privacy contact does not stop ordering; the shop-name gate stays, because shop.json has the name). A missing address, pin or pickup fact does not turn ordering off, because the order is made on GrabFood; checkout needs only the menu and a clean cart.
```ts
export interface Content { menu: Menu; shop: Shop; revision: string; build: BuildKind }
export type OrderingOff = "menu_not_ready" | "shop_not_ready" | "privacy_not_ready" | "no_fulfilment" | "nothing_orderable" | "closed";
export interface Capabilities {
  ordering: { on: true } | { on: false; reason: OrderingOff };   // first that applies, in the order above
  pickup: boolean; delivery: boolean; cashPickup: boolean; cashDelivery: boolean; promptPay: boolean;
  handoff: "line" | "copy_only"; loyalty: boolean; map: boolean; openState: OpenState }
export function getCapabilities(c: Content, openState: OpenState): Capabilities;
export interface LaunchGap { field: string; effect: "fails_final_build" | "ordering_off" | "feature_off" }
export function launchReadiness(c: Content): LaunchGap[];
```
`menu_not_ready` = empty menu, or `final` with a draft menu. `handoff` is `line` iff `lineAccountId` is set. `promptPay` = config and `accountName` set.

## 4. Order
### 4.1 Content loading (A)
```ts
export function loadContent(): Result<Content, ValidationIssue[]>;   // sync, bundled, cached
```
The build injects `__BUILD__` and `__CONTENT_REVISION__` = first 12 lowercase hex of SHA-256(menu.json bytes + "\n" + shop.json bytes). JSON comes through alias `@content-data`: `src/content`, except in Vite mode `e2e` (build kind `test`) where it is `tests/fixtures/content`. Residual risk: a tab left open across a price change sends the old price; the revision in the text lets the shop see it.

### 4.2 Types
```ts
export interface Selection { groupId: Id; optionIds: Id[] }
export interface LineDraft { itemId: Id; variantId: Id | null; selections: Selection[]; qty: number }
export interface CartLine { lineId: string; itemId: Id; variantId: Id; selections: Selection[]; qty: number; seenUnitSatang: Satang }
export interface Cart { lines: CartLine[] }
export type Fulfilment = "pickup" | "delivery";
export type PaymentMethod = "promptpay" | "cash" | "none";   // none iff total = 0
export interface CheckoutForm {
  fulfilment: Fulfilment; payment: PaymentMethod;
  name: string;                  // 1..40, a nickname is enough
  phone: string | null;          // delivery: required; pickup: null, never asked
  addressDetail: string | null;  // delivery: 1..200; pickup: null
  note: string | null }          // 1..200 or null
export interface OrderLine { itemId: Id; variantId: Id; itemName: Bilingual; variantLabel: Bilingual | null;
  selections: { groupId: Id; groupLabel: Bilingual; options: { id: Id; label: Bilingual; deltaSatang: Satang }[] }[];
  unitSatang: Satang; qty: number; lineTotalSatang: Satang }
export interface OrderTotals { subtotalSatang: Satang; discountSatang: Satang; feeSatang: Satang; totalSatang: Satang }
export type OrderState = "prepared" | "line_open_requested" | "text_copied" | "marked_sent" | "closed_on_device";
export interface Order {
  id: string; revision: string; createdAt: EpochMs; lang: Lang;
  lines: OrderLine[]; totals: OrderTotals; fulfilment: Fulfilment; payment: PaymentMethod;
  customer: { name: string; phone: string | null; addressDetail: string | null; pin: LatLng | null; note: string | null };
  rewardUsed: boolean; state: OrderState; stateAt: EpochMs;
  build: BuildKind }                  // the build that created it; never changed afterwards
```

### 4.3 Order ID (B1)
`makeOrderId(now: EpochMs, randomBytes: (n: number) => Uint8Array): Result<string, "no_random">` gives `CM-YYMMDD-XXXXXX`: Bangkok Gregorian date, then 6 Crockford base32 characters (`0123456789ABCDEFGHJKMNPQRSTVWXYZ`), one random byte each, `& 31`. F passes `crypto.getRandomValues`; missing or throwing → `no_random`, no order. Never `Math.random`. If the ID is already on the device F retries up to 3 times, then stops. It is a reference, not proof.

### 4.4 Pricing and cart (B1)
```ts
export const MAX_LINES = 30;   // [DEF]
export interface LineError { groupId: Id | null; code: "unknown_item" | "choose_variant" | "unknown_variant" | "unavailable"
  | "unknown_group" | "group_not_applicable" | "unknown_option" | "option_unavailable" | "duplicate_option"
  | "too_few" | "too_many" | "bad_qty" | "overflow" }
export interface LinePrice { unitSatang: Satang | null; lineTotalSatang: Satang | null;
  line: OrderLine | null; errors: LineError[] }
export function priceLine(menu: Menu, d: LineDraft): LinePrice;
export function pruneSelections(menu: Menu, d: LineDraft): LineDraft;      // drops groups and options that no longer apply
export function isOrderable(menu: Menu, item: MenuItem): boolean;
export function fromPrice(menu: Menu, item: MenuItem): Satang | null;       // lowest of (variant price + its cheapest required options) over orderable variants; 0.8(k)
export function addLine(cart: Cart, menu: Menu, d: LineDraft, newId: string): Result<Cart, LineError[] | "cart_full">;
export function setQty(cart: Cart, lineId: string, qty: number): Result<Cart, "bad_qty" | "unknown_line">;  // 0 removes
export interface RepricedLine { line: CartLine;
  result: { kind: "ok"; priced: OrderLine } | { kind: "price_changed"; priced: OrderLine; was: Satang } | { kind: "invalid"; errors: LineError[] } }
export function repriceCart(cart: Cart, menu: Menu): RepricedLine[];
export function acceptPrices(cart: Cart, menu: Menu): Cart;  // seen := current, drops invalid lines; explicit customer action only
export function computeTotals(lines: OrderLine[], rewardSatang: Satang, feeSatang: Satang): Result<OrderTotals, MoneyError>;
```
`priceLine` is the **only** pricing function. It drives the live price (D-3): the UI recalculates on every change of variant, option and quantity. `line` is non-null iff `errors` is empty. `lineTotalSatang` is non-null iff the variant is known, has a price, and every error is `too_few`, so the price so far shows while a required choice is missing. Selections are stored in menu order, empty groups omitted. `addLine` requires `line` non-null, merges a line equal in item, variant, selections and seen price; a merge above 99 gives `bad_qty`. `addLine` never mutates `cart`.

### 4.5 Price changes and building (B1)
Every cart view reprices; the stored price only detects change. Any `price_changed` (up or down) or `invalid` line blocks checkout until the customer sees old and new prices and accepts or removes it. Place-order passes the total the customer saw; a difference gives `total_changed`, and review is shown again. An order is a snapshot, never repriced.
```ts
export type BuildError = "ordering_off" | "empty_cart" | "lines_changed" | "line_invalid" | "bad_name" | "bad_phone" | "bad_address"
  | "bad_note" | "unexpected_field" | "fulfilment_unavailable" | "payment_unavailable" | "pin_required" | "outside_radius"
  | "below_minimum" | "total_changed" | "overflow";
export interface BuildInput { content: Content; cart: Cart; form: CheckoutForm; lang: Lang; now: EpochMs; orderId: string;
  openState: OpenState; quote: Quote | null;        // quote: from quoteDelivery; null for pickup
  rewardSatang: Satang; confirmedTotalSatang: Satang }
export function buildOrder(i: BuildInput): Result<Order, BuildError[]>;  // state "prepared"
export function normalisePhone(s: string): Result<string, "bad_phone">;
```
`buildOrder` takes pin and fee only from `quote` (§5), and openState from F; `lines_changed` = any price change not accepted. Text goes through `sanitiseText` (§8.3) before length checks; over-cap is rejected, never truncated. Phone: ASCII and Thai digits, spaces, hyphens, parentheses, leading `+`; stored as `0` + 8–9 digits, or `+` + 8–15 digits (`+66…` becomes `0…`).

### 4.6 Status machine (B1)
```ts
export type OrderEvent = "open_line" | "copy_text" | "customer_says_sent" | "close_on_device";
export function transition(o: Order, e: OrderEvent, now: EpochMs): Result<Order, "not_allowed">;
```
| From | open_line | copy_text | customer_says_sent | close_on_device |
|---|---|---|---|---|
| prepared | line_open_requested | text_copied | not_allowed | closed_on_device |
| line_open_requested | same | text_copied | marked_sent | closed_on_device |
| text_copied | line_open_requested | same | marked_sent | closed_on_device |
| marked_sent | same (resend) | same | not_allowed | closed_on_device |
| closed_on_device | not_allowed | not_allowed | not_allowed | not_allowed |

4.6.1 A resend is byte-identical, same ID; the UI warns that it may already have been sent. There is no expiry; the order date and time are shown beside the QR and on the order page. `copy_text` is recorded only after the clipboard succeeds or the customer taps "I copied it".
4.6.2 Displayed meaning: prepared "saved on this device, not sent"; line_open_requested "we tried to open LINE; you must tap Send"; text_copied "text copied; you must paste and send it"; marked_sent "you told us you sent it"; closed_on_device "closed on this device only; the shop is not told".
4.6.3 **Forbidden in `status.state.*`**: paid, payment received or verified, received, accepted, confirmed, preparing, ready, out for delivery, delivered, cancelled; ชำระแล้ว, จ่ายแล้ว, ได้รับเงิน, ได้รับออเดอร์, รับออเดอร์แล้ว, ยืนยันแล้ว, กำลังเตรียม, กำลังทำ, พร้อมรับ, กำลังจัดส่ง, จัดส่งแล้ว, ยกเลิกแล้ว; any ETA or queue number. English is matched as **whole words** (so "already" passes), Thai as substrings. Elsewhere such words appear only in the negative.

### 4.7 Device storage
```ts
export interface KeyValueStore { get(k: string): string | null; set(k: string, v: string): void; remove(k: string): void; keys(): string[] }
export type StoreKey = `chumi:${"cart" | "orders" | "loyalty" | "lang"}:${BuildKind}`;   // separate per build
export type StoreRead<T> = { kind: "ok"; value: T; dropped: number } | { kind: "absent" } | { kind: "corrupt" } | { kind: "newer" } | { kind: "unavailable" };
export type StoreWriteError = "unavailable" | "quota" | "newer";
// core
export function readVersioned<T>(s: KeyValueStore | null, key: StoreKey, version: number, parse: (x: unknown) => Result<{ value: T; dropped: number }, unknown>): StoreRead<T>;
export function writeVersioned(s: KeyValueStore | null, key: StoreKey, version: number, data: unknown): Result<void, StoreWriteError>;
// B1
export function loadCart(s: KeyValueStore | null): StoreRead<Cart>;
export function saveCart(s: KeyValueStore | null, c: Cart): Result<void, StoreWriteError>;
export function loadOrders(s: KeyValueStore | null): StoreRead<Order[]>;      // newest first
export function saveOrder(s: KeyValueStore | null, o: Order, now: EpochMs): Result<void, StoreWriteError>; // upsert by id, then purge
export function clearDeviceData(s: KeyValueStore | null): Result<void, "unavailable">;
// D
export function loadLoyalty(s: KeyValueStore | null): StoreRead<LoyaltyState>;
export function saveLoyalty(s: KeyValueStore | null, l: LoyaltyState): Result<void, StoreWriteError>;
```
- Value is `{"v": <int>, "data": ...}`, current v = 1. B1 owns cart and orders, D loyalty, F lang. Null or throwing store = unavailable.
- **Reads never change storage.** Stored data is untrusted: every order is fully validated, including its totals arithmetic. A bad **order** is dropped alone, counted in `dropped`, and the customer is told; it disappears at the next write. Bad envelope, cart or loyalty → `corrupt`: start empty, tell the customer, the next write replaces it.
- **Newer version**: not read, overwritten or deleted; run in memory and ask for a reload. **Unavailable or quota**: run in memory, orders work, a notice says they are lost when the tab closes; loyalty is off. A failed write leaves the old value.
- **Purge only when writing orders**: older than 7 days (`now - createdAt`), then beyond 20. **The order being written is never purged by its own write**, whatever its age and however many others are dated later; it counts as one of the 20, and the oldest of the others go first. Orders dated after `now` are kept. Checkout fields are never saved for reuse.
- A build reads only its own keys, and drops any cart or order whose `build` differs from its own: a preview order can never show a QR or a LINE link in `final`.
- **Clear** (after confirming that it cancels nothing at the shop) removes every `chumi:` key, newer versions and other builds included.
- Re-read before each write and apply the change to the newest value; tabs may still race (accepted).

## 5. Delivery (B2)
```ts
export function haversineMeters(a: LatLng, b: LatLng): number;   // R = 6371008.8, Math.round to whole metres
export function roundPin(p: LatLng): Result<LatLng, "bad_pin">;  // 5 decimals, finite, in range
export type Quote = { kind: "ok"; pin: LatLng; distanceMeters: number; feeSatang: Satang }
  | { kind: "not_offered" } | { kind: "pin_required" } | { kind: "bad_pin" } | { kind: "outside_radius"; distanceMeters: number };
export function quoteDelivery(shop: Shop, pin: LatLng | null): Quote;
// meetsMinimum is in core
export function mapsUrl(p: LatLng): string;   // https://www.google.com/maps/search/?api=1&query={lat}%2C{lng}, 5 decimals [UNV]
```
5.1 The pin is placed on the map, or comes from geolocation, requested **only** on a tap. Accuracy above 100 m shows a warning. No geocoding.
5.2 The pin is rounded first; distance and fee come from the rounded pin. Radius is **inclusive on the whole-metre distance**, which can accept a point up to half a metre over; F-02 tests the rounded value. Tiered fee: first tier with `distance <= upToMeters`.
5.3 No pin → no delivery. **Tiles failing or no map config**: a location fix of accuracy 100 m or better is accepted, with a "check this point in Google Maps" link (`mapsUrl`) and an explicit confirm; otherwise pickup. The written address is required in every delivery.
5.4 Straight line, not route: checkout and order text call fee and delivery an estimate until the shop replies. If the shop changes the total, the QR is not valid and the UI says to follow the shop's amount.

## 6. Hours and open-now (B2)
```ts
export type Weekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";
export interface Interval { open: string; close: string }   // "HH:MM" 00:00..23:59; close may be "24:00"
export interface SpecialDate { date: string; intervals: Interval[]; note: Bilingual | null }   // [] = closed
export interface Hours { timezone: "Asia/Bangkok"; weekly: Record<Weekday, Interval[]>; special: SpecialDate[] }
export type OpenState = { kind: "unknown" } | { kind: "open" | "closed"; changesAt: EpochMs | null };
export function getOpenState(hours: Hours | null, now: EpochMs): OpenState;
```
6.1 Half-open `[open, close)`. `close < open` crosses midnight and belongs to its starting date. `open === close` is invalid; a full day is 00:00–24:00.
6.2 Validation (core): all 7 weekdays (`[]` = closed); intervals sorted, non-overlapping, including the spill into the next weekday (Sunday→Monday too); at most one crossing interval, last; special dates unique and real.
6.3 A special date replaces intervals **starting** on it; a crossing interval from the evening before still runs to its close.
6.4 Build absolute intervals for Bangkok dates yesterday to +60 days; merge overlapping and touching ones; test `now`. `changesAt` = end of the containing interval, or start of the next. **If no change lies before the end of that range (00:00 of day +61), including an interval reaching it, `changesAt` is null.**
6.5 Bangkok = UTC+7 arithmetic; device timezone and `Intl` unused. Null hours or non-finite `now` → `unknown`. The UI says it uses this device's clock and refreshes at `changesAt`, on focus, and every 60 s.
6.6 `open` → ordering allowed. `closed` → per `orderingWhenClosed`. `unknown` → allowed, with text that hours are unknown. No scheduled orders.

## 7. PromptPay (C; `normaliseTarget` in core)
```ts
export type PromptPayError = "bad_characters" | "bad_length" | "ambiguous" | "bad_amount" | "parse_failed" | "bad_crc" | "mismatch" | "render_failed";
export interface PromptPayTarget { tag: "01" | "02" | "03"; value: string }
export function normaliseTarget(input: string): Result<PromptPayTarget, PromptPayError>;   // core
export function buildPayload(target: PromptPayTarget, amountSatang: Satang | null): Result<string, PromptPayError>;
export function crc16(s: string): string;                                                  // "123456789" -> "29B1"
export function parsePayload(p: string): Result<{ target: PromptPayTarget; amountSatang: Satang | null }, PromptPayError>;
export interface QrImage { payload: string; modules: boolean[][] }
export function createOrderQr(cfg: PromptPayConfig, orderTotalSatang: Satang): Result<QrImage, PromptPayError>;
export function qrToPng(q: QrImage): Promise<Result<Blob, PromptPayError>>;
export interface QrText { checkNameAndAmount: string; waitForShop: string; cannotKnow: string; sendSlip: string; shopTotalWins: string; save: string; saveFailed: string; orderedAt: string }
export interface PromptPayQrProps { qr: QrImage; accountName: string; amount: string; text: QrText }
export function PromptPayQr(p: PromptPayQrProps): JSX.Element;
```
7.1 `normaliseTarget`: input must match `^\+?\d([ -]?\d)*$` (ASCII), else `bad_characters`. `d` = its digits. In order: `^66[1-9]\d{8}$` → mobile, tag 01, value `"00" + d`; leading `+` otherwise → `bad_length`; `^0\d{9}$` → mobile, tag 01, `"0066" + d.slice(1)`; 13 digits starting `0066` → `ambiguous`; other 13 digits → tag 02; 15 digits → tag 03; else `bad_length`.
7.2 `buildPayload` emits tags exactly 00, 01, 29, 58, 53, 54 (only with an amount), 63 per R§1. Amount text = `formatPlain`. Amount 0, negative, non-integer or above MAX_SATANG → `bad_amount`. Target tag and value length are re-checked.
7.3 **Known-good vectors**: all R§2 rows and spellings (15 distinct payloads), baht converted to satang as integers in tests. Output equals the listed string exactly.
7.4 `parsePayload` is strict (tag order, lengths, no unknown tags, CRC); `parsePayload(buildPayload(t, a))` equals `{t, a}`.
7.5 **`createOrderQr` requires an amount.** It builds, parses back, and requires target and amount to equal the inputs, else `mismatch`; on any error no QR is shown. An amountless QR is never shown.
7.6 **Round trip (tests)**: on-screen and PNG pixels decoded (jsQR) equal `payload` exactly; parsed amount = `order.totals.totalSatang`. Error correction M, quiet zone 4, black on white in every theme, at least 240 CSS px, generated locally.
7.7 **When shown**: payment `promptpay`, state `line_open_requested`, `text_copied` or `marked_sent` (after the LINE or copy step), with payee, amount, order date and time, "wait for the shop's reply before paying", "check the name and amount in your bank app", the statement that the site cannot see payment and to send the slip in LINE, and a save-image button (a phone cannot scan its own screen).

## 8. Order text and LINE (B2; `sanitiseText` in core)
```ts
export function sanitiseText(s: string): string;                                          // core
export function buildOrderText(o: Order, lang: Lang): string;
export function buildLineUrl(officialAccountId: string, text: string): string;
export type Handoff = { kind: "line"; url: string; text: string } | { kind: "copy"; text: string; reason: "not_configured" | "desktop" };
export function planHandoff(o: Order, shop: Shop, device: { userAgent: string; maxTouchPoints: number }): Handoff;
```
8.1 The text carries the whole order and only the personal data the customer typed (§4.2).
8.2 When `build` is not `final`, the first and last lines of the text are exactly `ทดสอบ / TEST - NOT A REAL ORDER`. **Template**, one `\n` between lines, no trailing newline, `[x]` omitted when absent. The **sent** text always uses Thai labels. Item, variant, group and option names are always the **printed English names**, because the menu is English only and staff match it. An English-language customer also sees the English-label version on screen (`lang` = labels only). Labels are constants in `contracts/orderText.ts` (th | en):

```
ออเดอร์ใหม่ {id}                                          | New order {id}
เวลา {YYYY-MM-DD HH:MM} (เวลาไทย)                         | Time {YYYY-MM-DD HH:MM} (Thailand time)
รวม {total} / {n} รายการ / {pieces} ชิ้น                    | Total {total} / {n} lines / {pieces} pieces
---
{i}. {item}[ ({variant})] x{qty} = {lineTotal}            | same
[   - {group}: {opt}[ (+{delta})], {opt}...]              | same; one line per selected group
---
ค่าสินค้า: {subtotal}                                      | Items: {subtotal}
[ใช้สแตมป์: -{discount} (ร้านกรุณาตรวจสอบ)]                  | [Stamp reward: -{discount} (shop please check)]
[ค่าส่งโดยประมาณ: {fee} (รอร้านยืนยัน)]                      | [Estimated delivery fee: {fee} (shop to confirm)]
ยอดรวม: {total}                                          | Total: {total}
---
วิธีรับ: รับที่ร้าน / จัดส่ง                                   | Method: Pickup / Delivery
ชื่อ: "{name}"                                            | Name: "{name}"
[โทร: {phone}]                                           | [Phone: {phone}]
[ที่อยู่: "{addressDetail}"]                                | [Address: "{addressDetail}"]
[พิกัด: {mapsUrl}]                                        | [Pin: {mapsUrl}]
[หมายเหตุ: "{note}"]                                      | [Note: "{note}"]
ชำระเงิน: เงินสด / พร้อมเพย์ (เว็บไซต์ไม่ทราบว่าโอนแล้วหรือไม่) / ไม่มียอดชำระ | Payment: Cash / PromptPay (the website cannot know if it was paid) / Nothing to pay
รุ่นเมนู: {revision}                                        | Menu revision: {revision}
ราคาคำนวณบนเครื่องลูกค้า กรุณาตรวจสอบ                       | Prices computed on the customer's device, please check
=== จบออเดอร์ {id} ===                                    | === End of order {id} ===
```
`(+{delta})` only when delta > 0. Group label and variant label are English in both versions. The counts and end marker let the owner notice truncation or editing. Money by `formatBaht(_, lang)`, so the sent text reads `45 บาท`.

8.3 **`sanitiseText`** (all customer text), in order: replace every Cc, Zl, Zp with a space; delete Cf, Co and lone surrogates (Cs); **then** NFC; collapse whitespace runs to one space; replace `"` `“` `”` `„` `‟` `«` `»` `＂` (U+FF02) `″` (U+2033) with `'`; limit runs of `\p{M}` to 4; trim. Cn is not deleted (it depends on the Unicode version). It is idempotent. Every value is one quoted line, so a field cannot be forged.
8.4 **URL**: `https://line.me/R/oaMessage/{enc(id)}/?{enc(text)}`, `enc` = `encodeURIComponent` then `! ' ( ) *` → `%21 %27 %28 %29 %2A`. Decoding returns the text exactly. R§3's published example is a test vector. LINE's length limit is unknown: H-2 tests a long order; a limit found there becomes one constant. Text is never shortened, split or dropped.
8.5 **Device**: `line` when the account ID is set and the device is iOS/Android (an iPad reporting Macintosh with `maxTouchPoints > 1` counts as iOS); otherwise `copy`. The copy button is always present, also beside the LINE link. If the clipboard fails, a selectable read-only textarea shows the full text. Desktop shows the account ID, if known.
8.6 F opens LINE with a normal `<a href>`, records `open_line` synchronously first, and shows "you must tap Send in LINE" before and after. Not configured: the screen says the site cannot send the order and the shop has **not** been told; phone shown if known.

## 9. Loyalty (D)
```ts
export interface LoyaltyConfig {
  earnBasis: "order" | "piece" | null; stampsPerUnit: number | null; minSubtotalSatang: Satang | null;
  stampsForReward: number | null; rewardSatang: Satang | null;
  expiry: { kind: "never" } | { kind: "days"; days: number } | null }
export interface LedgerEntry { kind: "earn" | "redeem" | "refund"; orderId: string; stamps: number; at: EpochMs }
export interface LoyaltyState { entries: LedgerEntry[] }
export type LoyaltyError = "not_configured" | "not_sent" | "already_earned" | "below_minimum" | "already_redeemed" | "not_enough" | "nothing_to_refund" | "already_refunded";
export function parseLoyalty(x: unknown): Result<LoyaltyState, "corrupt">;
export function isConfigured(c: LoyaltyConfig, enabled: boolean | null): boolean;
export function balance(s: LoyaltyState, c: LoyaltyConfig, now: EpochMs): number;
export function availableReward(s: LoyaltyState, c: LoyaltyConfig, now: EpochMs, subtotal: Satang): Satang; // 0 or min(rewardSatang, subtotal)
export function earn(s: LoyaltyState, c: LoyaltyConfig, o: { id: string; state: OrderState; pieces: number; subtotalSatang: Satang }, now: EpochMs): Result<LoyaltyState, LoyaltyError>;
export function redeem(s: LoyaltyState, c: LoyaltyConfig, orderId: string, now: EpochMs): Result<LoyaltyState, LoyaltyError>;
export function refund(s: LoyaltyState, orderId: string, now: EpochMs): Result<LoyaltyState, LoyaltyError>;
```
9.1 **Off until the owner supplies every value.** Configured iff enabled and every field non-null; counts positive integers, `rewardSatang > 0`, `minSubtotalSatang >= 0` (0 = owner said none). `order` → `stampsPerUnit`; `piece` → `pieces × stampsPerUnit`.
9.2 **When earned**: the site cannot know payment or completion, so a stamp is recorded once, when the customer taps "I sent it" (`marked_sent`), labelled "recorded on this device; the shop decides whether to honour it". Never called verified or guaranteed. Subtotal is before the reward.
9.3 At most one earn, one redeem and one refund per order ID. Entries are never pruned, except by clearing device data.
9.4 Balance replays entries oldest first; redemptions use the oldest unexpired stamps; a refund restores that redemption's stamps with their original dates. Earn entries expire at `at + days × 86_400_000` (exclusive). Never below 0.
9.5 **Reward**: one per order; every place-order attempt makes a new order ID, so a refunded attempt can be retried; `min(rewardSatang, subtotal)`, so never below zero and never on the fee. F: `redeem` and save → build and save order → on failure `refund`. Closing an order still `prepared` refunds; after any handoff there is none, since the shop may have it. A failed save at `redeem` means no reward.
9.6 **Limits, shown in both languages**: per device and browser, lost when data is cleared, editable by the device's owner, not proof; the shop sees a "please check" line.

## 10. Map (E) — Leaflet
```ts
export const MAP_GESTURE: "oneFinger" | "twoFinger" = "oneFinger";   // owner chooses at the gate
export interface MapText { label: string; directions: string; zoomIn: string; zoomOut: string; gestureHint: string; tilesFailed: string; retry: string; shopMarker: string }
export interface ShopMapProps { location: LatLng; tiles: MapTileConfig; gesture: "oneFinger" | "twoFinger"; address: string; text: MapText }
export function ShopMap(p: ShopMapProps): JSX.Element;
export interface PinText { title: string; help: string; confirm: string; cancel: string; useMyLocation: string; denied: string; unavailable: string; timeout: string; accuracyWarning: string; outsideRadius: string; zoomIn: string; zoomOut: string }
export interface PinPickerProps { shop: LatLng; tiles: MapTileConfig; radiusMeters: number; value: LatLng | null; text: PinText;
  requestLocation: () => Promise<Result<{ point: LatLng; accuracyMeters: number }, "denied" | "unavailable" | "timeout">>;
  onConfirm: (p: LatLng) => void; onCancel: () => void; onTilesFailed: () => void }
export function PinPicker(p: PinPickerProps): JSX.Element;
export function directionsUrl(p: LatLng): string;   // https://www.google.com/maps/dir/?api=1&destination={lat}%2C{lng} (5 decimals) [UNV]
```
10.1 Attribution always visible as plain text links; never `innerHTML`. Tile URL only from config; no prefetch or cache-busting; `Referrer-Policy: strict-origin-when-cross-origin`. Markers are bundled inline SVG.
10.2 **ShopMap gestures** (`gesture` prop, F passes `MAP_GESTURE`). `oneFinger`: drag pans and pinch zooms, always on; the map is at most 60 % of the viewport height, with at least 32 px of page on each side and page content above and below, so it can be scrolled around. Heights use `svh`, not `vh`. Leaflet `inertia`, `zoomAnimation` and `fadeAnimation` are off under reduced motion. `twoFinger`: one finger scrolls the page, two fingers pan and pinch zooms, and a bilingual hint is shown. Mouse drag and zoom buttons work in both. Wheel zoom stays off. Real-phone check [UNV].
10.3 **PinPicker** is a full-screen modal; gestures are always on (nothing to scroll). A fixed crosshair marks the centre; radius circle and shop marker drawn. Confirm returns the centre; "use my location" calls `requestLocation` only on tap, recentres, warns above 100 m, and never confirms by itself. Escape cancels; focus is trapped and returned.
10.4 **Keyboard**: arrows pan, +/− zoom; Tab always leaves ShopMap. Controls at least 44×44 CSS px.
10.5 The directions link is an ordinary link outside the map container, in both map states.
10.6 **Tile failure**: no tile loaded 8 s after first request, or 4 errors with none loaded → address text and directions (ShopMap, with a retry button, no automatic loop) or `onTilesFailed` (PinPicker, §5.3).

## 11. Text, languages, motion
```ts
export type Strings = Record<string, string>;
export type Translate = (key: string, params?: Record<string, string>) => string;
export function validateStrings(th: unknown, en: unknown): Result<Record<Lang, Strings>, ValidationIssue[]>; // core
export function makeTranslate(s: Strings): Translate;   // A
export function getStrings(lang: Lang): Strings;         // A
```
11.1 A owns `strings.th.json` and `strings.en.json` and **adds keys on request**. `StringKey` in `src/content` is derived from `strings.en.json`; F's `t` takes only `StringKey`. Parity: equal key sets, non-empty trimmed one-line NFC values, equal placeholder sets in both languages. Fixed key families, because tests scan them: `status.state.{OrderState}`, `checkout.error.{BuildError}`, `checkout.off.{OrderingOff}`, `item.error.{LineError code}`.
11.2 C and E take their text as props (`QrText`, `MapText`, `PinText`); B1, B2, D return codes, never text.
11.3 **No fallback**: `Translate` never returns a key or the other language. Invalid strings fail `loadContent`; the app shows only the hard-coded bilingual failure screen in `index.html`. Params are inserted as text, never HTML; missing or extra params fail tests and, at runtime, show that screen.
11.4 **Language**: saved choice, else `th` [DEF]. A switch on every page keeps route, cart, form and scroll, and sets `<html lang>` and title. Saved orders keep their `lang`.
11.5 **Tests**: parity; Thai values contain Thai script, English values none (allowlist: language names); the §4.6.3 scan; lint: no literal letters in JSX text, `aria-label`, `title`, `placeholder`, `alt`; Playwright visits every route in both languages and finds no raw key, no `undefined`, no Thai in English mode outside `data-user-content` and `data-owner-copy` (the sent text). Menu English names may appear in Thai mode.
11.6 **Motion (D-4)**: CSS `transition` only, at most 250 ms, on opacity and transform; no keyframes or animation library. Under `prefers-reduced-motion: reduce` every transition is off, including Leaflet's. Nothing depends on motion, and the price text changes instantly.
11.7 Accessibility floor: one `h1` per page, labelled inputs, errors linked to fields and announced, 44 px targets, AA contrast, 200 % zoom, 320 px width.

## 12. Modules, ownership, test hooks
12.1 **Ownership**: contracts and tests, test author; `src/core/**` Core; A `src/content/**`; B1 `src/order/**`; B2 `src/handoff/**`; C `src/payments/**`; D `src/loyalty/**`; E `src/map/**`; F `src/app/**` + `index.html`. Lead: `package.json`, config, `public/img/` cropped pictures (D-4), `_headers`, scripts. Core is built in a wave of its own after its tests have been seen failing; then B1, C, A → B2, D, E → F (at most 3 at once). The test author writes no code in `src/core`. No builder edits another owner's files; if a contract is wrong, work stops and the lead changes it here first.
12.2 **Imports.** Through each module's `index.ts` only.

| Module | May import |
|---|---|
| contracts | nothing in `src` |
| core | contracts |
| A | contracts, core, `@content-data` |
| B1, B2, D | contracts, core |
| C | contracts, core, QR library, React |
| E | contracts, core, Leaflet, React |
| F | contracts, core, A–E, React; no router library |
| tests | anything |

Only F touches `localStorage`, `crypto`, `Date.now`, `fetch`, geolocation. Exceptions: E uses the DOM for Leaflet; C uses canvas in `qrToPng`. Nothing pure imports React or the DOM. `tests/architecture` parses imports and fails on a violation.
12.3 **Routes (F, no router library)**: `/` menu, `/item/:itemId`, `/cart`, `/checkout`, `/order/:orderId`, `/orders`, `/find-us`, `/privacy`, in-app not-found. No `404.html` (R§6). The order page reads storage only; an unknown ID says "not on this device".
12.4 **Stable `data-testid`s**: `app-root`, `lang-switch`, `menu-item-{id}`, `item-picture`, `item-unavailable`, `menu-coming-soon`, `preview-banner`, `variant-{id}`, `option-{groupId}-{id}`, `qty`, `item-price`, `add-to-cart`, `cart-link`, `cart-line-{n}`, `price-changed`, `accept-prices`, `cart-subtotal`, `fulfilment-pickup`, `fulfilment-delivery`, `pay-cash`, `pay-promptpay`, `field-name`, `field-phone`, `field-address`, `field-note`, `error-{field}`, `privacy-link`, `open-pin-picker`, `pin-picker`, `pin-confirm`, `pin-cancel`, `use-my-location`, `location-only`, `check-point-link`, `quote`, `total`, `place-order`, `ordering-off`, `order-id`, `order-state`, `order-time`, `order-text`, `order-text-translated`, `line-link`, `copy-text`, `copy-fallback`, `says-sent`, `close-order`, `qr`, `qr-save`, `qr-save-failed`, `qr-amount`, `qr-unavailable`, `stamps`, `stamp-retry`, `use-reward`, `open-state`, `shop-map`, `gesture-hint`, `map-fallback`, `directions-link`, `clear-data`, `clear-confirm`, `storage-notice`, `boot-failure`.
12.5 F is wiring: content → capabilities → UI; hours and quote from B2 into B1; events → `transition` → save → loyalty. F contains no price, distance, hours, payload or text-building logic.

## 13. Owner decisions needed
1. **Menu sheet (M-1 to M-12).** Recommend: Lychee Tea "ask the shop"; toppings on every drink, each once; sweetness required on every drink; one fruit per cup; all 12 tea × style combinations; taste shown, health benefits hidden. **Owner only, no recommendation:** which drinks take oat milk, whether Classics include pearls, the Lychee price, current prices, pages 1 and 8, the asterisks. Thai names: we draft, the owner approves every one; until then the menu is a draft.
2. **PromptPay ID and payee name.** Supply, then scan our QR once before launch. A wrong ID pays a stranger.
3. **LINE Official Account ID.** Create one; a personal account means copy-paste only.
4. **Shop facts:** name, address, map point, hours, pickup, orders while closed (recommend no), privacy contact and notice approval. Phone optional.
5. **When customers see the QR (answer needed before Phase 4; the other two options are contract changes):** after the LINE step with advice to wait (default), or only after the shop's reply, or at once. Earlier means some will pay for sold-out drinks.
6. **Map touch:** one finger (default, literal "drags", page scrolls beside and below the map) or two fingers (page always scrolls, needs a hint).
7. **Delivery:** radius, fee, minimum, cash on delivery. Pickup only until supplied; whether Stage 1 may count as done without PromptPay or delivery.
8. **Stamp rule:** what earns a stamp, how many stamps, the reward in baht, expiry, minimum. The reward is a baht discount only, and a stamp is recorded when the customer taps "I sent it", without payment. The card is off until all are given; stamps are stored on the customer's device and can be edited there.
9. **Map tiles:** OpenStreetMap (free, access may be withdrawn at any point) or a keyed account. Recommend OpenStreetMap now; the directions link is always present.
10. **Permission:** install packages; Wi-Fi preview for H-1 to H-3.

## 14. Delivery and pickup orders, Worker, D1 (Stage 6; ruling 0.22)
> Superseded by D-13 (2026-12-05): ordering and payment are on GrabFood; kept for the record.
Types live in `src/contracts/remote.ts` (types and constants only, 0.7). Pure helpers in `src/remote/` (B). All money is `Satang`; all times are `EpochMs`.

### 14.1 Types
```ts
export type RemoteStatus = "awaiting_payment" | "payment_confirmed" | "ready" | "courier_booked" | "delivered" | "picked_up" | "cancelled";
// awaiting_payment is the customer-facing "received, waiting for payment"; courier_booked and delivered are delivery only; picked_up is pickup only
export const AUTO_CANCEL_MS = 7_200_000;  export const SLIP_EXTENSION_MS = 7_200_000;   // 2 h; a first slip adds 2 h once
export const REMOTE_STATUSES: readonly RemoteStatus[];                 // the order above
export const SLIP_MAX_BYTES = 1_000_000;  export const SLIP_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const TRACKING_MAX = 300;  export const REQUEST_MAX_BYTES = 16_384;

/** POST /orders. Lines carry NO price. Unknown fields are rejected. */
export interface CreateOrderRequest {
  id: string;                         // ^CM-\d{6}-[0-9A-Z]{6}$, made by the client (existing makeOrderId)
  fulfilment: Fulfilment;             // "delivery" | "pickup" (4.2)
  token: string;                      // ^[A-Za-z0-9_-]{22}$, 128 random bits; the Worker stores only SHA-256
  lang: Lang;
  lines: { itemId: string; variantId: string | null; selections: { groupId: string; optionIds: string[] }[]; qty: number }[];
  form: { name: string; phone: string | null; addressDetail: string | null; note: string | null };   // delivery: phone and address required; pickup: phone and address must be null (4.2)
  pin: LatLng | null;                 // delivery: required, rounded by the Worker to 5 decimals (5.2); pickup: must be null
  confirmedTotalSatang: Satang;       // what the customer saw; must equal the server total
}
export interface Totals { subtotalSatang: Satang; feeSatang: Satang; totalSatang: Satang; distanceMeters: number | null }   // pickup: fee 0, distance null
/** What the customer's status page may see. No name, phone, address, pin, note or items. */
export interface PublicOrder {
  id: string; fulfilment: Fulfilment; status: RemoteStatus; createdAt: EpochMs; statusAt: EpochMs; totals: Totals;
  slipReceived: boolean; trackingUrl: string | null;      // trackingUrl only when status is courier_booked or delivered
  cancelAt: EpochMs | null;           // only while status is awaiting_payment: when the Worker will cancel it (shown in Bangkok time)
}
/** What the shop page sees (admin routes only). */
export interface AdminOrder extends PublicOrder {
  lang: Lang; lines: { name: Bilingual; variantLabel: Bilingual | null; options: string[]; qty: number; lineTotalSatang: Satang }[];
  customer: { name: string; phone: string | null; addressDetail: string | null; pin: LatLng | null; note: string | null };   // null for pickup
  paymentConfirmedAt: EpochMs | null; lineNotifiedAt: EpochMs | null; mapsUrl: string;   // mapsUrl from handoff mapsUrl
  allowedNext: RemoteStatus[];        // from 14.2, so the page never decides rules
}
export type RemoteErrorCode =
  | "bad_request" | "payload_too_large" | "unsupported_media" | "rate_limited" | "unauthorized" | "not_found"
  | "not_offered" | "shop_closed" | "outside_radius" | "below_minimum" | "total_changed" | "invalid_order" | "id_taken"
  | "bad_transition" | "stale_status" | "tracking_required" | "slip_not_allowed" | "server_error";
export interface RemoteError { error: RemoteErrorCode; totals?: Totals; retryAfterSeconds?: number }
```

### 14.2 Statuses and allowed transitions (`canMove(fulfilment, from, to, actor, now)`, the only source of truth)
| from | allowed to (delivery) | allowed to (pickup) | needs |
|---|---|---|---|
| `awaiting_payment` | `payment_confirmed`, `cancelled` | same | `cancelled` by the shop at any time; by `system` only when `now >= cancelAt` (auto-cancel) |
| `payment_confirmed` | `ready`, `cancelled` | same | |
| `ready` | `courier_booked`, `cancelled` | `picked_up`, `cancelled` | |
| `courier_booked` | `delivered`, `cancelled` | not reachable | `trackingUrl` set at the move into this status |
| `delivered` | nothing | not reachable | |
| `picked_up` | not reachable | nothing | |
| `cancelled` | nothing | nothing | |
Rules: no skipping, no going back; a same-status move is `stale_status`; a move that is not in the row for the order's fulfilment is `bad_transition`. `courier_booked` and `picked_up` are unreachable without passing `payment_confirmed`, because `ready` is reached only from it; `payment_confirmed_at` is set on that move and D1 refuses (CHECK, 14.4) any row in `payment_confirmed`, `ready`, `courier_booked`, `delivered` or `picked_up` without it. **Auto-cancel:** `cancel_at` is created + 2 h (`AUTO_CANCEL_MS`); the first slip upload sets it to created + 4 h (`SLIP_EXTENSION_MS`, once; a slip never stops the cancel). An order still `awaiting_payment` with `now >= cancel_at` becomes `cancelled` (actor `system`, `closed_at = cancel_at`), by the 5-minute cron and lazily before `GET /orders/:token`, `GET /admin/orders` and `POST /admin/orders/:id/status` answer; one conditional UPDATE, so a shop confirm at the same moment gives exactly one winner. `trackingUrl`: `https:` only, at most 300 characters, no user info, no control characters. A customer's slip upload does not change the status. Customer wording (`remote.status.*`, both languages): awaiting payment "Waiting for your payment / รอการชำระเงิน"; confirmed "Payment confirmed / ยืนยันการชำระเงินแล้ว"; ready "Your order is ready / ออเดอร์พร้อมแล้ว"; booked "Courier booked / เรียกคนส่งแล้ว"; delivered "Delivered / ส่งแล้ว"; picked up "Picked up / รับสินค้าแล้ว"; cancelled "Cancelled / ยกเลิกแล้ว". While `awaiting_payment` the page also shows `remote.unpaidNote`: "This order is not paid yet. It will be cancelled automatically at {time} if payment is not confirmed / ออเดอร์นี้ยังไม่ได้ชำระเงิน และจะถูกยกเลิกอัตโนมัติเวลา {time} หากยังไม่ยืนยันการชำระเงิน", `{time}` = `cancelAt` in Bangkok time. No text says "paid" before `payment_confirmed`.

### 14.3 Endpoints
All JSON, UTF-8, `Cache-Control: no-store`; errors are `RemoteError` with the HTTP status shown. CORS: 14.6. Admin routes need `Authorization: Bearer <session>`.
| Method and path | Auth | Request | Success | Errors |
|---|---|---|---|---|
| `POST /orders` | none; 10/h/IP | `CreateOrderRequest` | 201 `{ id, status, createdAt, totals }`; 200 same body when id and token hash match a stored order (idempotent) | 400 `bad_request`; 413 `payload_too_large`; 409 `total_changed` (with `totals`), `id_taken` (same id, other token); 422 `outside_radius`, `below_minimum` (delivery only), `invalid_order`; 503 `not_offered`, `shop_closed`; 429 `rate_limited` |
| `GET /orders/:token` | token | | 200 `PublicOrder` (after the lazy auto-cancel check) | 404 `not_found` (unknown or purged) |
| `PUT /orders/:token/slip` | token; 10/h | body = image bytes, `Content-Type` in `SLIP_TYPES` | 204; sets `cancel_at` to created + 4 h if it was the first slip; no LINE push (a slip that exists when the order's push is sent or retried is named in it) | 404; 413 `payload_too_large`; 415 `unsupported_media` (type or magic bytes); 409 `slip_not_allowed` (status not `awaiting_payment`) |
| `POST /admin/login` | none; 5 failures per 15 min per IP (/64 for IPv6), no global lock | `{ pin: string }` | 200 `{ token, expiresAt }` | 401 `unauthorized`; 429 `rate_limited` with `retryAfterSeconds`; 415 `unsupported_media` unless `Content-Type: application/json` (checked before an attempt is counted) |
| `GET /admin/orders?scope=open\|closed` | session | | 200 `{ orders: AdminOrder[] }`, newest first, at most 200; `open` = not delivered, picked up or cancelled | 401 |
| `GET /admin/orders/:id/slip` | session | | 200 image bytes with the stored type | 401; 404 (none, or deleted) |
| `POST /admin/orders/:id/status` | session | `{ to: RemoteStatus, expectedStatus: RemoteStatus, trackingUrl?: string }` | 200 `AdminOrder` | 401; 415 `unsupported_media` unless JSON; 404; 409 `bad_transition` or `stale_status`; 400 `tracking_required` when `to` is `courier_booked` without a valid link; 409 `bad_transition` also for a status that does not exist for the order's fulfilment |
| `OPTIONS *` | none | | 204 with CORS headers for an allowed origin | |
**`recalculate` mapping.** Fixed inputs: `payment` `"promptpay"`, `rewardSatang` 0, `seenUnitSatang` from `priceLine`, `variantId` resolved (0.8 h), `Content.build` from the Worker var `BUILD`, preview applies `orderingWhenClosed: "allow"` as `App.tsx` does. Pickup: `quote` null, `fulfilment` `"pickup"`, requires `pickupEnabled` true (else 503 `not_offered`), no minimum, fee 0, a pin or address in the request is 400 `bad_request`. `BuildError` to response: schema failure or any unknown/price field gives 400 `bad_request`; `bad_name`, `bad_phone`, `bad_address`, `bad_note`, `pin_required`, `empty_cart`, `line_invalid`, `lines_changed`, `overflow` give 422 `invalid_order`; `outside_radius`, `below_minimum` give 422 with those codes; `total_changed` gives 409 with `totals`; `ordering_off`, `fulfilment_unavailable`, `payment_unavailable` give 503 `not_offered`; a closed shop gives 503 `shop_closed`.
Scheduled: `*/5 * * * *` retries LINE pushes for orders with `line_notified_at` null (up to 12 tries, oldest first, within the daily cap of 14.5); `17 20 * * *` (03:17 Bangkok) runs the purge (14.7). No `GET /admin/orders/:id` is needed; no endpoint returns a PIN, hash, secret or token hash.

### 14.4 D1 (`worker/migrations/0001_init.sql`)
```sql
CREATE TABLE orders (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  build TEXT NOT NULL,
  lang TEXT NOT NULL CHECK (lang IN ('th','en')),
  fulfilment TEXT NOT NULL CHECK (fulfilment IN ('delivery','pickup')),
  status TEXT NOT NULL CHECK (status IN ('awaiting_payment','payment_confirmed','ready','courier_booked','delivered','picked_up','cancelled')),
  cancel_at INTEGER NOT NULL,                -- created_at + 2 h; first slip: created_at + 4 h
  status_at INTEGER NOT NULL,
  payment_confirmed_at INTEGER,
  closed_at INTEGER,                         -- set when status becomes delivered, picked_up or cancelled
  tracking_url TEXT,
  subtotal_satang INTEGER NOT NULL, fee_satang INTEGER NOT NULL, total_satang INTEGER NOT NULL, distance_m INTEGER,                        -- null for pickup
  lines_json TEXT NOT NULL,                  -- server-built OrderLine[] snapshot
  customer_name TEXT NOT NULL, customer_phone TEXT, address_detail TEXT, note TEXT,
  pin_lat REAL, pin_lng REAL,                -- null for pickup
  slip_at INTEGER,
  line_notified_at INTEGER, line_attempts INTEGER NOT NULL DEFAULT 0,
  CHECK (total_satang = subtotal_satang + fee_satang),
  CHECK (status NOT IN ('payment_confirmed','ready','courier_booked','delivered','picked_up') OR payment_confirmed_at IS NOT NULL),
  CHECK (status NOT IN ('courier_booked') OR tracking_url IS NOT NULL),
  CHECK (status NOT IN ('courier_booked','delivered') OR fulfilment = 'delivery'),
  CHECK (status <> 'picked_up' OR fulfilment = 'pickup'),
  CHECK (fulfilment <> 'delivery' OR (customer_phone IS NOT NULL AND address_detail IS NOT NULL AND pin_lat IS NOT NULL AND pin_lng IS NOT NULL AND distance_m IS NOT NULL)),
  CHECK (fulfilment <> 'pickup' OR (fee_satang = 0 AND address_detail IS NULL AND pin_lat IS NULL)),
  CHECK (status NOT IN ('delivered','picked_up','cancelled') OR closed_at IS NOT NULL)   -- closed_at = time of that event
);
CREATE INDEX orders_status_created ON orders (status, created_at);
CREATE INDEX orders_unpaid_cancel ON orders (status, cancel_at);
CREATE TABLE slips (
  order_id TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
  mime TEXT NOT NULL, bytes BLOB NOT NULL, size INTEGER NOT NULL CHECK (size <= 1000000), created_at INTEGER NOT NULL
);
CREATE TABLE status_events (                 -- no personal data
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE, at INTEGER NOT NULL, from_status TEXT, to_status TEXT NOT NULL,
  actor TEXT NOT NULL DEFAULT 'shop' CHECK (actor IN ('shop','system'))   -- 'system' = auto-cancel
);
CREATE TABLE rate_limits (key TEXT NOT NULL, window_start INTEGER NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (key, window_start));
```
`status_events.from_status`/`to_status` hold the status, and a system auto-cancel is recorded with `actor` `system`. `key` is `login:<sha256(ip)>`, `order:<sha256(ip)>`, `slip:<tokenHash>` (IPv6 reduced to its /64 before hashing) and `push:all` (daily). There is no global login key. Foreign keys are on (`PRAGMA foreign_keys = ON` in D1 by default). A cancelled order with a `payment_confirmed_at` keeps it.

### 14.5 LINE message (Thai only, minimum data)
`POST https://api.line.me/v2/bot/message/push`, `Authorization: Bearer <LINE_CHANNEL_TOKEN>`, body `{ "to": <LINE_TO>, "messages": [{ "type": "text", "text": <text> }] }`. `LINE_TO` is the owner's own LINE user ID (`U` + 32 hex), so no webhook is needed; a group is out of scope. **One push per order** (delivery or pickup; the title says which), sent when the order is created (retried by the cron if it failed); a slip uploaded later sends nothing; the image is never pushed. A global cap of 60 pushes per UTC day (`push:all`): past it the push is skipped, the order is still stored and shown on the shop page. **Thai only**, because the reader is the shop and the existing shop text (CONTRACTS 8) is Thai labels; item names are printed as on the menu (Thai names are unapproved drafts). The text holds the order id, the items, the total and the shop link, and **no name, phone, address, note, pin or distance** (built from the server `Order` lines and totals, not from `buildOrderText`'s customer part). At most 2,000 characters (30 lines maximum):
```
ออเดอร์{จัดส่ง|รับที่ร้าน}ใหม่ {id}
{n}. {item name} ({variant}) x{qty}     (one line per item; options on one indented line)
รวม {total} บาท (รอชำระเงินด้วยพร้อมเพย์){ · แนบสลิปแล้ว only if a slip exists when sent}
ข้อมูลลูกค้าและการจัดการ: {SHOP_PAGE_URL}/shop
หมายเหตุ: แชท LINE ไม่ถูกลบอัตโนมัติ โปรดลบข้อความเก่าเป็นระยะ
```
No token, PIN, session or status link is ever put in LINE. A push that fails leaves `line_notified_at` null.

### 14.6 Security and configuration
Worker vars (`wrangler.toml`, not secret): `ALLOWED_ORIGINS` (comma list, never `*`), `SHOP_PAGE_URL`, `LINE_API_URL` (default the real URL; tests and preview point elsewhere), `BUILD` (`final`, `preview` in `[env.preview]`, `test` in tests). Worker secrets (`wrangler secret put`): `LINE_CHANNEL_TOKEN`, `LINE_TO` (owner's LINE user ID), `ADMIN_PIN_HASH` (`pbkdf2$sha256$<iterations>$<saltB64>$<hashB64>`, iterations 100000 or 50000; PIN at least 8 digits; constant-time compare), `SESSION_SECRET` (32+ random bytes). A status move is one conditional `UPDATE ... WHERE id=? AND status=?` (changes = 1) in the same batch as its `status_events` row; a slip insert is conditional on status `awaiting_payment`. Session token `v1.<expSeconds>.<base64url HMAC-SHA256>`, 12 h. CORS echoes only an allowed `Origin`, with `Vary: Origin`; no credentials mode. The Worker logs codes and order ids only. Customer pages never put an order id, name, phone or address in a URL; `/status/:token` and `/shop` are `noindex`.

### 14.7 Retention
Daily run (times in UTC seconds):
- `awaiting_payment` or `cancelled`, `created_at` older than 30 days: row deleted.
- `delivered` or `picked_up`, `closed_at` (the delivery or pick-up time) older than 30 days: row deleted.
- (An unpaid order is auto-cancelled after 2 hours, so it is normally deleted 30 days after creation as `cancelled`.)
- Any status, `created_at` older than 90 days: row deleted (paid orders nobody closed). The shop page marks orders open for more than 2 days.
- Slip, `status_events` and the order go together (ON DELETE CASCADE). `rate_limits` rows older than 24 hours are deleted by the same run.
- Not covered: LINE chats (14.5 has no personal data in them; the owner is told to delete old chats) and the courier's own records. Device copies (CONTRACTS 9.6, 7 days, 20 orders) are unchanged. The privacy text (`privacy.*`, F) lists the stored fields, the 30 and 90 days, the contact (3.3 `privacy.contact`), that LINE chats are outside the deletion, and that the shop passes name, phone and address to the courier it books; it needs the owner's approval before `final` takes delivery orders.

## 15. Grab-style delivery: quotes, gateway payment, GrabExpress (Stage 7; ruling 0.23)
> Superseded by D-13 (2026-12-05): ordering and payment are on GrabFood; kept for the record.
Extends section 14; where this section is silent, 14 holds. Types in `src/contracts/remote.ts` (B); pure rules in `src/remote/` (B); provider code only in `worker/src/pay.ts` and `worker/src/grab.ts`. Money `Satang`, times `EpochMs`.

### 15.1 Types (additions to 14.1)
```ts
export type RemoteStatus = "awaiting_payment" | "payment_confirmed" | "accepted" | "ready" | "rider_requested" | "rider_assigned"
  | "rider_picked_up" | "no_rider" | "courier_booked" | "delivered" | "picked_up" | "cancelled";   // REMOTE_STATUSES in this order
export type PayMode = "manual" | "gateway";  export type GrabMode = "manual" | "sandbox" | "live";
export const QUOTE_TTL_MS = 600_000;  export const PAY_TTL_MS = 900_000;      // quote 10 min; gateway order unpaid 15 min (= cancel_at = charge expiry)
export const NO_RIDER_MS = 600_000;   export const MAX_DELIVERY_METERS = 5_000;  // straight line from shop.location; min(shop radius, this)
export const PAY_GRACE_MS = 300_000;  // a gateway order is auto-cancelled only at cancel_at + 5 min, by the cron
export interface QuoteRequest { pin: LatLng }                                   // strict; rounded to 5 decimals by the Worker
export interface QuoteResponse { quoteId: string; feeSatang: Satang; distanceMeters: number; expiresAt: EpochMs }   // quoteId ^[A-Za-z0-9_-]{22}$, 128 random bits
// 0.24 PayMethod = "promptpay" | "card" | "truemoney" | "kplus";  PAY_METHODS lists them in this order.
// CreateOrderRequest gains (0.24, all optional; absent = promptpay in gateway mode): payMethod?: PayMethod; cardToken?: string (^tokn_[A-Za-z0-9_]{1,64}$, only with card);
//   truemoneyPhone?: string (^0\d{9}$, only with truemoney). Any of the three in manual pay mode, a method without its field, or a field without its method = 400 bad_request. No card data is ever sent.
// QuoteResponse gains (0.24): payMethods: PayMethod[]   // [] in manual pay mode, all four in gateway mode; the checkout shows the choice only when it is not empty
// CreateOrderRequest gains:  quoteId: string | null;   // delivery: required; pickup: null. The request pin must equal the quote's pin.
export interface Rider { name: string; plate: string | null; lat: number | null; lng: number | null; at: EpochMs }   // no phone, no photo
// PublicOrder gains:  payMode: PayMode; payQrUrl: string | null; payUrl: string | null;   (0.24: payUrl = Opn authorize_uri; same rule as payQrUrl) rider: Rider | null; refundDue: boolean;
//   payQrUrl only on a gateway order while awaiting_payment; rider only in rider_assigned and rider_picked_up;
//   trackingUrl also in rider_assigned and rider_picked_up (Grab's link); refundDue = cancelled and (payment_confirmed_at set or refund_flag = 1).
// AdminOrder gains:  acceptedAt: EpochMs | null; bookingAt: EpochMs | null; noRiderAlertedAt: EpochMs | null; deliveryId: string | null; grabStatus: string | null; grabFailedReason: string | null; bookedFeeSatang: Satang | null;
// RemoteErrorCode gains:  "quote_expired" | "delivery_paused" | "grab_unavailable" | "pay_unavailable" | "cancel_not_allowed" | "grab_cancel_failed" | "bad_signature";
// Actor (src/remote/status.ts) becomes "shop" | "system" | "customer" | "payment" | "grab".
```

### 15.2 Statuses and transitions (`canMove(order, to, actor, now, grabAuto)`, the only source of truth; replaces 14.2)
`grabAuto` = `GRAB_MODE` is not `manual` and its secrets are present. P = pickup, D = delivery. Every move is one conditional UPDATE (`WHERE id=? AND status=?from`) with its `status_events` row in one batch; `status_at` is set on every move, `closed_at` on the move into `delivered`, `picked_up` or `cancelled`.
| from | to | actor | flow | needs |
|---|---|---|---|---|
| `awaiting_payment` | `payment_confirmed` | `payment` | P, D | gateway order; verified paid event for its `charge_id`, amount and currency equal to the order's; allowed past `cancel_at` while still unpaid (`moveStatus` skips the `cancel_at > now` guard for `payment`) |
| `awaiting_payment` | `payment_confirmed` | `shop` | P, D | manual-pay order; `now < cancel_at` (14.2) |
| `awaiting_payment` | `cancelled` | `payment` | P, D | gateway order; the verified `charge.complete` event whose re-fetched charge is `failed` or `expired` (0.24); no refund due, `closed_at` set; `moveStatus`-style batch like the paid move |
| `awaiting_payment` | `cancelled` | `customer`, `shop`; `system` | P, D | `system`: manual-pay order when `now >= cancel_at` (cron or lazy); gateway order only by the cron when `now >= cancel_at + PAY_GRACE_MS`. Every cancel of a gateway order here calls `pay.cancelCharge` (best effort) |
| `payment_confirmed` | `accepted` | `shop` | P, D | sets `accepted_at` |
| `accepted` | `ready` | `shop` | P, D | D: "Ready" (manual Grab) or "Book rider myself" |
| `accepted` | `rider_requested` | `shop` | D | `grabAuto`; claim first: `UPDATE … SET booking_at=? WHERE id=? AND status='accepted' AND booking_at IS NULL` (changes = 1, else 409 `stale_status`); then `grab.book`; on success `delivery_id`, `booked_fee_satang`, `tracking_url` (if any) are written with the move. On any error or timeout the order stays `accepted` with `booking_at` set and is never booked again automatically |
| `ready` | `picked_up` | `shop` | P | |
| `ready`, `no_rider` | `courier_booked` | `shop` | D | valid `trackingUrl` (14.2); from `no_rider` this is the manual booking |
| `rider_requested`, `rider_assigned` | `courier_booked` | `shop` | D | valid `trackingUrl` and `grab.cancel` returned `cancelled` or `gone`, else 409 `grab_cancel_failed` |
| `rider_requested` | `rider_assigned`, `rider_picked_up`, `delivered` | `grab` | D | event `deliveryID` = order `delivery_id` (skips allowed) |
| `rider_assigned` | `rider_picked_up`, `delivered` | `grab` | D | same |
| `rider_picked_up` | `delivered` | `grab` | D | same |
| `rider_assigned`, `rider_picked_up` | `delivered` | `shop` | D | fallback when Grab's final webhook is missing |
| `rider_requested`, `rider_assigned` | `no_rider` | `grab` | D | `FAILED` or `CANCELED`/`CANCELLED`; `grab_failed_reason` stored |
| `rider_requested` | `no_rider` | `system` | D | `now >= status_at + NO_RIDER_MS` and `grab.cancel` returned `cancelled` or `gone` |
| `no_rider` | `cancelled` | `customer`, `shop` | D | refund due |
| `courier_booked` | `delivered` | `shop` | D | |
| any open status after `awaiting_payment` | `cancelled` | `shop` | P, D | from `rider_requested`/`rider_assigned` only after `grab.cancel` returned `cancelled` or `gone`, else 409 `grab_cancel_failed` |
| `delivered`, `picked_up`, `cancelled` | nothing | | | |
**Forward only.** `STATUS_RANK`: awaiting_payment 0, payment_confirmed 1, accepted 2, ready 3, rider_requested 3, rider_assigned 4, no_rider 5, courier_booked 6, rider_picked_up 6, delivered / picked_up / cancelled 7. Every edge raises the rank; anything not in the table is `bad_transition` (same status: `stale_status`). A webhook naming an earlier, equal or unmapped stage is stored and ignored (200). **Paid and accepted first:** `ready`, every rider state, `courier_booked`, `delivered` and `picked_up` are reachable only through `payment_confirmed` and `accepted` (D1 CHECKs, 15.4). A verified payment for a cancelled order leaves it cancelled and sets `payment_confirmed_at` (refund due, one LINE alert). **No-rider alert:** at `status_at + NO_RIDER_MS` an order still in `rider_requested` gets one LINE alert, whatever `grab.cancel` returns, claimed by `UPDATE … SET no_rider_alerted_at=? WHERE … AND no_rider_alerted_at IS NULL`; a Grab move into `no_rider` claims the same column. The shop's `allowedNext` lists only `shop` edges (with `grabAuto` applied). Customer wording (`remote.status.*`, drafts): accepted "Making your order / กำลังทำออเดอร์"; rider_requested "Finding a rider / กำลังหาไรเดอร์"; rider_assigned "Rider assigned / ได้ไรเดอร์แล้ว"; rider_picked_up "Rider picked up your order / ไรเดอร์รับออเดอร์แล้ว"; no_rider "No rider yet / ยังไม่พบไรเดอร์". The 14.2 wording for the other states stands; no text says "paid" before `payment_confirmed`.

### 15.3 Endpoints (new and changed; everything else as 14.3)
| Method and path | Auth | Request | Success | Errors |
|---|---|---|---|---|
| `POST /quote` | none; 30/h per IP (/64 for IPv6); 300/h in all (`quote:all`) | `QuoteRequest` | 200 `QuoteResponse`; row in `quotes` | 400 `bad_request`; 422 `outside_radius` (checked before any Grab call); 503 `not_offered`, `shop_closed`, `delivery_paused`; 502 `grab_unavailable`; 429 |
| `POST /orders` | as 14.3 | 14.1 + `quoteId` | as 14.3 | adds 400 `bad_request` (delivery without `quoteId`, pickup with one, pin ≠ quote pin); 409 `quote_expired` (unknown, `now >= expires_at`, or already used by another order id); 503 `delivery_paused` (delivery only); 502 `pay_unavailable` (gateway charge failed; nothing stored) |
| `GET /orders/:token` | token | | 200 `PublicOrder` (15.1) | 404 |
| `PUT /orders/:token/slip` | as 14.3 | | | adds 409 `slip_not_allowed` for a gateway order |
| `POST /orders/:token/cancel` | token; 10/h/token | empty | 200 `PublicOrder`; from `awaiting_payment` on a gateway order, `pay.cancelCharge` (best effort) | 404; 409 `cancel_not_allowed` (not `awaiting_payment` or `no_rider`) |
| `POST /webhooks/payment` | signature (15.5) | raw gateway event, ≤ 65,536 bytes counted while reading (never `Content-Length`) | 200 `{}`, also for a duplicate, an unknown charge or an ignored type; a paid event with no matching charge, or with a wrong amount or currency, stores the charge id in `detail` and sends one refund alert; a mismatch on a known order sets `refund_flag` | 401 `bad_signature`; 400; 413; 404 while `PAY_MODE=manual`; 500 on a D1 failure (the gateway retries) |
| `POST /webhooks/grab` | header pair (15.5) | raw Grab delivery JSON, ≤ 65,536 bytes counted while reading | 200 `{}`, also for a duplicate or an unknown `deliveryID` | 401 `bad_signature`; 400; 413; 404 while not `grabAuto`; 500 |
| `GET /admin/orders` | session | | 200 `{ orders: AdminOrder[], deliveryOpen: boolean }` | 401 |
| `POST /admin/orders/:id/status` | session | 14.3 body; `to` any `shop` edge of 15.2 | 200 `AdminOrder` | adds 502 `grab_unavailable` (book or cancel failed or timed out; status unchanged; after a book attempt `booking_at` stays set); 409 `grab_cancel_failed`; 409 `stale_status` when a booking was already claimed |
| `POST /admin/settings` | session | `{ deliveryOpen: boolean }` | 200 `{ deliveryOpen }` | 401; 400; 415 unless JSON |
**Quote fee.** Not `grabAuto`: `quoteDelivery` on shop.json with the radius capped at `MAX_DELIVERY_METERS`. `grabAuto`: the Grab quote amount rounded **up** to whole baht (Gate 2 A). `delivery_open` (15.4 `settings`) is checked by `/quote` and delivery `POST /orders`; pickup ignores it. **Order creation, gateway:** recalculate with the stored quote, then `createCharge` (amount = server total, `expiresAt` = now + `PAY_TTL_MS`), then the insert with `pay_mode='gateway'`, `charge_id`, `pay_qr_url`, `cancel_at` = that expiry; the replay of a stored id + token returns it without a new charge. **Quote use:** before the charge, `UPDATE quotes SET used_order_id=? WHERE id=? AND expires_at>? AND (used_order_id IS NULL OR used_order_id=?)` must change one row, else 409 `quote_expired`. **Scheduled** `* * * * *` (new): `checkNoRider` only (alert step, then cancel-and-move step, at most 20 orders each; worst-case alert delay 10 min + 1 minute). `*/5 * * * *`: `cancelExpired` (gateway orders with the grace and a `cancelCharge` each), then `retryPushes` (only orders whose push is due: manual-pay orders, or gateway orders once paid). `17 20 * * *`: purge (15.6).

### 15.4 D1 (`worker/migrations/0002_grab_pay.sql`)
SQLite cannot alter a CHECK, so 0002 rebuilds and keeps every row: `PRAGMA defer_foreign_keys = on;` create `orders_v2`, `slips_v2`, `status_events_v2` (children referencing `orders_v2`), copy all rows, drop `status_events`, `slips`, `orders` (children first, so no cascade fires), rename the three `_v2` tables, recreate the two 14.4 indexes.
```sql
CREATE TABLE orders_v2 (
  -- every 14.4 column, same type and default (id … line_attempts), then:
  pay_mode TEXT NOT NULL DEFAULT 'manual' CHECK (pay_mode IN ('manual','gateway')),
  charge_id TEXT UNIQUE, pay_qr_url TEXT, refund_flag INTEGER NOT NULL DEFAULT 0 CHECK (refund_flag IN (0,1)), quote_id TEXT,
  accepted_at INTEGER, booking_at INTEGER, no_rider_alerted_at INTEGER,
  delivery_id TEXT UNIQUE, booked_fee_satang INTEGER, grab_status TEXT, grab_failed_reason TEXT,
  rider_name TEXT, rider_plate TEXT, rider_lat REAL, rider_lng REAL, rider_at INTEGER,
  -- status CHECK lists all 12 statuses of 15.1; the 14.4 CHECKs on totals, pickup/delivery fields and closed_at stay; these replace the status ones:
  CHECK (status IN ('awaiting_payment','cancelled') OR payment_confirmed_at IS NOT NULL),
  CHECK (status IN ('awaiting_payment','payment_confirmed','cancelled') OR accepted_at IS NOT NULL),
  CHECK (status NOT IN ('rider_requested','rider_assigned','rider_picked_up','no_rider') OR delivery_id IS NOT NULL),
  CHECK (status <> 'courier_booked' OR tracking_url IS NOT NULL),
  CHECK (status NOT IN ('courier_booked','delivered','rider_requested','rider_assigned','rider_picked_up','no_rider') OR fulfilment = 'delivery'),
  CHECK (status <> 'picked_up' OR fulfilment = 'pickup'),
  CHECK (pay_mode <> 'gateway' OR charge_id IS NOT NULL)
);
-- copy: accepted_at = payment_confirmed_at for rows in ready, courier_booked, delivered, picked_up; new columns otherwise null / default
-- status_events_v2: as 14.4 but actor CHECK (actor IN ('shop','system','customer','payment','grab')); slips_v2: as 14.4
CREATE TABLE quotes (
  id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
  pin_lat REAL NOT NULL, pin_lng REAL NOT NULL, distance_m INTEGER NOT NULL CHECK (distance_m <= 5000),
  fee_satang INTEGER NOT NULL CHECK (fee_satang >= 0), source TEXT NOT NULL CHECK (source IN ('table','grab')),
  used_order_id TEXT                         -- single use: set by the order that consumed it
);
CREATE TABLE webhook_events (                -- idempotency store and the record of every Grab status; no personal data
  source TEXT NOT NULL CHECK (source IN ('payment','grab')), event_id TEXT NOT NULL,
  order_id TEXT REFERENCES orders(id) ON DELETE CASCADE,   -- null when no order matched
  kind TEXT NOT NULL, detail TEXT, at INTEGER NOT NULL, received_at INTEGER NOT NULL,
  PRIMARY KEY (source, event_id)
);
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL);
INSERT INTO settings VALUES ('delivery_open', '1', 0);
```
`event_id`: the gateway's event id; for Grab `<deliveryID>:<status>:<timestamp>`. `kind`: the gateway event type or the Grab status; `detail`: Grab `failedReason`, or the charge id of a paid event that matched no order or the wrong amount; never personal data. A webhook is one batch: `INSERT OR IGNORE` the event, the conditional move, its `status_events` row; a LINE alert is sent only when the event insert changed a row. Rider columns are updated from any event whose `timestamp` is newer than `rider_at`.

### 15.5 Providers, webhooks, configuration
```ts
// worker/src/pay.ts
export interface Charge { chargeId: string; qrImageUrl: string | null; payUrl: string | null; expiresAt: EpochMs }   // 0.24: QR for promptpay, payUrl (authorize_uri) for the rest; a card with no 3-D Secure has neither
export interface PayEvent { eventId: string; kind: "paid" | "ignored"; chargeId: string | null; amountSatang: Satang | null; currency: string | null }
export interface PayProvider {
  createCharge(i: { orderId: string; idempotencyKey: string; amountSatang: Satang; expiresAt: EpochMs; method: PayMethod; returnUri: string; cardToken?: string; phone?: string }): Promise<Result<Charge | null, "pay_unavailable">>;   // null = manual: Stage 6 own QR
  cancelCharge(chargeId: string): Promise<Result<null, "pay_unavailable">>;   // void an unpaid charge so its QR cannot be paid; manual: no-op
  verifyWebhook(headers: Headers, raw: Uint8Array, now: EpochMs): Promise<Result<PayEvent, "bad_signature" | "bad_request">>;
}
export const manualPay: PayProvider;  export function opnPay(secretKey: string, webhookSecret: string): PayProvider;
// worker/src/grab.ts
export interface Booking { deliveryId: string; feeSatang: Satang | null; trackingUrl: string | null }
export interface GrabProvider {
  quote(i: { pin: LatLng; distanceMeters: number }): Promise<Result<{ feeSatang: Satang }, "grab_unavailable" | "outside_radius">>;
  book(i: { orderId: string; pin: LatLng; addressDetail: string; name: string; phone: string }): Promise<Result<Booking, "grab_unavailable">>;
  cancel(deliveryId: string): Promise<Result<"cancelled" | "gone", "too_late" | "grab_unavailable">>;   // gone = already FAILED/CANCELED; too_late = Grab 409
}
export function manualGrab(shop: Shop): GrabProvider;  export function grabExpress(baseUrl: string, clientId: string, clientSecret: string): GrabProvider;
export function grabWebhookAuthorised(headers: Headers, env: Env): Promise<boolean>;
export interface Providers { readonly pay: PayProvider; readonly grab: GrabProvider; readonly grabAuto: boolean }
// worker/src/index.ts
export function makeWorker(pick?: (env: Env) => Providers): { fetch: …; scheduled: … };   // default export = makeWorker(); tests pass fakes
```
**Payment webhook and charges (Opn, 0.24; https://docs.omise.co/api-webhooks, /charges-api, /promptpay, /truemoney-wallet, /mobile-banking-kbank, /omise-js):** base `https://api.omise.co`, `Authorization: Basic base64(OPN_SECRET_KEY:)`, form bodies, `Idempotency-Key: <order id>:<first 16 hex of the token hash>`; amount in satang, `currency=THB`, `metadata[order_id]`. Per method: `promptpay` = `source[type]=promptpay` + `expires_at`, the QR is `source.scannable_code.image.download_uri` (becomes `pay_qr_url`); `truemoney` = `source[type]=truemoney` + `source[phone_number]`; `kplus` = `source[type]=mobile_banking_kbank`; `card` = `card=<tokn_ token>` from Omise.js in the browser (OmiseCard pop-up; the Worker never sees card data). Every non-QR charge also sends `return_uri` = `<SHOP_PAGE_URL>/status/<token>` and returns `authorize_uri` as `payUrl` (stored in `orders.pay_url`, migration 0004; only https). Webhooks are signed: headers `Omise-Signature` (hex HMAC-SHA256; several comma-separated during rotation, any may match) and `Omise-Signature-Timestamp`; signed text `<timestamp>.<raw body>`; key = the base64-decoded `OPN_WEBHOOK_SECRET`; `|now - t| <= 300 s`; constant-time compare. After the signature, `charge.complete` is **re-fetched** with `GET /charges/:id` (secret key) and only that answer counts: `paid` only when its `status` is `successful`; its `amount` and `currency` (`THB`) are checked against the order; a failed re-fetch is 400 so Opn delivers again; every other event key is `ignored`. `cancelCharge` = `POST /charges/:id/expire`; A card charge with no 3-D Secure is `successful` in the create answer: `createCharge` then returns `paid: true` (status, amount and currency checked), and `POST /orders` moves the new order to `payment_confirmed` (actor `payment`) and sends the paid push; its later `charge.complete` is a no-op. Opn can expire only some methods (not PromptPay, TrueMoney, K PLUS), so a 4xx is final (PromptPay already expires by `expires_at`; a late payment of the others is the paid-after-cancel refund case) and only a 5xx or network failure is retried by the cron. Any other gateway implements the same two methods and nothing else changes. **Grab webhook:** headers `Authorization-Id` and `Authorization` must equal `GRAB_WEBHOOK_ID` and `GRAB_WEBHOOK_SECRET` (both compared in constant time, Stage 6 helper; a shared secret, not a signature: UNCONFIRMED in Grab's docs; sandbox and live values differ). Every event must also carry the stored `delivery_id` and `merchantOrderID` = the order id, else it is stored and ignored. **`GRAB_MODE=live` stays blocked until the scheme is confirmed with real sandbox webhooks.** Status map: `ALLOCATING` none; `PENDING_PICKUP`, `PICKING_UP` → `rider_assigned`; `PENDING_DROP_OFF`, `IN_DELIVERY` → `rider_picked_up`; `COMPLETED` → `delivered`; `FAILED`, `CANCELED`, `CANCELLED` before pick-up → `no_rider`; `IN_RETURN`, `RETURNED`, `FAILED` after pick-up → no move, one LINE alert. `trackURL` or `trackingURL` → `tracking_url` if valid (14.2). `grab_status` holds the last status received. **LINE (adds to 14.5, Thai, no personal data):** a gateway order's one push is sent when it is paid (text "ชำระเงินแล้ว" instead of the awaiting-payment words); alerts at most once per cause and order: no rider (`no_rider_alerted_at`), refund due (customer cancel after payment, payment after cancel, amount mismatch, paid event with no order), Grab return or failure after pick-up; each holds the order id, the cause and the shop link; alerts count toward the daily cap and are not retried. **Config:** vars `PAY_MODE` (`manual` default), `GRAB_MODE` (`manual` default; `sandbox` only in `[env.preview]`). Secrets: `OPN_SECRET_KEY`, `OPN_WEBHOOK_SECRET`, `GRAB_CLIENT_ID`, `GRAB_CLIENT_SECRET`, `GRAB_WEBHOOK_ID`, `GRAB_WEBHOOK_SECRET`. A non-manual mode with an empty secret uses the manual provider and logs `config_missing`. Grab base URLs: sandbox `https://partner-api.grab.com/grab-express-sandbox`, live `https://partner-api.grab.com/grab-express`; token `https://partner-api.grab.com/grabid/v1/oauth2/token`, cached in memory until expiry or a 401, never stored. The test `fetch` mock throws on any URL it was not given. Order links stay the 128-bit token of 14.1 (stored as SHA-256; enough: not guessable, and the 30-bit order id never grants access); quote ids are 128 random bits made by the Worker.

### 15.6 Retention (additions to 14.7)
- `quotes`: deleted 24 hours after `expires_at` (they hold a pin).
- `webhook_events`: go with their order (cascade); rows with `order_id` null are deleted 30 days after `received_at`.
- Rider name, plate and position are order columns and go with the order. An order delivered through Grab (`COMPLETED` sets `closed_at`) is deleted 30 days after delivery; `no_rider` and the other open statuses fall under the 90-day rule.
- A cancelled order with refund due is deleted 30 days after `closed_at` (not after creation), so the shop sees the refund-due badge for 30 days; `privacy.*` says refunds are made within that time.
- `settings` is kept. Not covered: the gateway's own payment records and Grab's delivery records (named in `privacy.*`, which also says Grab receives the customer's name, phone, pin and address to deliver).
