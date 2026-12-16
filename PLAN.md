# PLAN — Chumi website, Stage 1: working app
> **CURRENT (D-13, 2026-12-05): `PLAN-GRAB.md`.** Ordering and payment move to GrabFood; checkout = summary + "Order now on Grab". It overrules the Stage 6/7 lines below and every pickup, delivery, payment and LINE part of this plan.
Revised 2026-11-29 after critic round 1 (fix round 1 of 2). `CONTRACTS.md` is the authority on schemas, signatures and behaviour. Every command starts with `export PATH="$HOME/.local/node/bin:$PATH"`.
Later stages: `PLAN-STAGE2.md` to `PLAN-STAGE5.md` (site polish); **current: Stage 7, Grab-style delivery (stored quote, gateway PromptPay, GrabExpress booking, live status): `PLAN-STAGE7.md` (CONTRACTS 0.23 and section 15).**
Stage 6, delivery and pickup orders through a Cloudflare Worker (built on by Stage 7): `PLAN-STAGE6.md` (CONTRACTS 0.22 and section 14; it overrules the "Out" line below for delivery orders).
## 1. Scope
**In:** interactive menu with live price (D-3); drink builder; cart; checkout (pickup, delivery); PromptPay QR and cash (D-2); order text handed to LINE; device-local order status; stamp card (off until the owner gives a rule); open/closed; map; Thai and English; privacy notice; clear-my-data; cropped menu pictures and simple CSS transitions that respect reduced motion (D-4). Static build for Cloudflare Pages (D-1), not deployed.
**Out:** visual design and any animation beyond CONTRACTS 11.6 (Stage 2); payment Levels 2–3, slip checking, automatic confirmation; backend, login, admin, analytics; automatic owner messages; live shop-side status; stock; scheduled orders; stamps across devices; reviews and ratings. Git init, push, deployment, accounts and publishing each need the owner's explicit go-ahead.
### Facts
| Fact | State | Blocks work? | Blocks launch? | Until supplied |
|---|---|---|---|---|
| Menu pages 2–7 (English names, prices) | **Received**; draft until approved | No | Yes: owner approval | `final` says "menu coming soon"; `preview` orders from the draft |
| M-1 to M-12 | Missing | No: CONTRACTS 2.5 defaults | Yes, before approval | Lychee unpriced, not orderable, no picture; oat milk on no drink; note that pictures may show toppings not included; taste shown, benefits absent |
| Thai menu names | Our draft, unapproved | No | Yes | Preview banner |
| Shop name, address, location, pickup yes/no | Missing | No | Yes | No ordering, marker, directions or delivery |
| Opening hours | Missing | No | Yes | State "unknown"; ordering allowed with that text |
| LINE Official Account ID | Missing | No; blocks H-2 | Yes for DoD 3 | Copy text only; says the shop has not been told |
| PromptPay ID and payee name | Missing | No; blocks H-1 | Not launch; **yes for "done"** | No QR; cash only |
| Delivery radius, fee, minimum, cash rule | Missing | No | Not launch; **yes for "done"** | Pickup only |
| Stamp rule | Missing | No | No | Card hidden |
| Map tile provider | Missing | No; blocks H-3 | Yes for DoD 4 | Address and directions link, no tiles |
| Privacy contact and notice approval | Missing | No | Yes | `final` takes no orders |

With synthetic fixtures everything above can be built and tested. Only H-1 to H-3 and owner approvals cannot.
### Builds and the fixture guard
| Command | Output | Content | Orders from a draft menu |
|---|---|---|---|
| `build` (final) | `dist/`, the only output that may ever be deployed | production | No |
| `build:preview` | `dist-preview/`, never deployed; permanent bilingual PREVIEW banner | production | Yes |
| `build:e2e` (kind `test`) | `dist-e2e/` | `tests/fixtures/content` through `@content-data` | Yes |

- Fixtures live only under `tests/fixtures/**` as JSON. Every id starts `test-`; every text contains `ZZFIX`. LINE ID `@zzfix`, location 1.0, 1.0 (open sea), PromptPay target `0000000000`: other research IDs may be real people's and are never rendered on screen.
- A fixture cannot ship, three ways: the production validator rejects `test-` ids; a Vite plugin fails any non-e2e build that resolves a module under `tests/`, and any e2e build not writing to `dist-e2e/`; `scripts/check-dist.mjs` scans every output file, including copies from `public/`, for fixture ids and `ZZFIX`. The sentinel is in rendered text, so minification cannot drop it. Test PromptPay IDs: one rule only, the shop.json target check in that script (CONTRACTS 3.2). B-02 to B-05 plant each violation.
## 2. Scaffold (lead; after the gate)
Exact versions, committed lockfile, `npm ci --ignore-scripts`, each version at least 14 days old (registry read 2026-11-29). Upgrades only by the lead, with a DECISIONS.md row and a full re-run. `.nvmrc` = 24.22.3.

| Package | Version | Why |
|---|---|---|
| react, react-dom | 19.3.1 | Given stack |
| leaflet | 1.9.4 | Map with touch drag and pinch |
| qrcode-generator | 2.0.4 | QR encoding, no dependencies; own encoder is riskier |
| *dev* vite, @vitejs/plugin-react | 8.3.8, 6.3.0 | Given stack |
| *dev* typescript | 6.0.3 | typescript-eslint needs `<6.1.0` |
| *dev* tailwindcss, @tailwindcss/vite | 4.3.5 | Given stack |
| *dev* vitest | 5.1.0 | Unit tests, node environment |
| *dev* @playwright/test | 1.65.1 | Uses the cached Chromium 1255 |
| *dev* jsqr, pngjs | 1.4.0, 7.0.0 | Decode QR pixels in tests |
| *dev* eslint, typescript-eslint, eslint-plugin-react-hooks | 10.15.0, 8.72.2, 7.1.1 | Lint, import rules |
| *dev* @types/react, react-dom, node, leaflet, pngjs | 19.3.0, 19.3.0, 24.19.2, 1.9.22, 6.0.5 | Types |

None: router, state, i18n, date, schema, animation, PromptPay or property-test library. Lead owns: config, `scripts/**`, `public/_headers`, `public/img/**`. Scripts: `typecheck`, `lint`, `test:unit` (three runs: `TZ=UTC`, `Asia/Bangkok`, `America/Los_Angeles`), `test:e2e`, the three builds. `scripts/hash-owned.mjs` records SHA-256 of every file, after stubbing and around each wave, and lists changes against the owner table (there is no git repository). **Done when:** install, typecheck and lint exit 0 and Playwright opens a page without downloading a browser.
## 3. Test plan (Phase 4: written, run and seen failing before anything is built)
Order: (a) **golden table first**: the test author, before opening any other menu file (not menu-parsed.md, menu.json, or CONTRACTS 2.5), transcribes the pictures in `source/menu/` into `tests/golden/menu.json` with the page of each row; (b) test author writes types and constants in `src/contracts/**`; (c) lead adds typed stubs on every owned path including `src/core/**`, each throwing `NotImplementedError("<part>.<function>")`, stub `build` and `build:preview` scripts that make a plain Vite build into their folder (so e2e has a page) then print the same error and exit 1, a page with only `app-root`, an empty menu.json and an all-null shop.json; (d) test author writes the tests, one folder per part; (e) red run (3.12).
Expected values are never computed with `src/core`. `now`, storage and randomness are passed in. e2e: fixed clock; any request outside localhost fails the test; tiles are stubbed; `line.me` navigations are captured and aborted. Deleted IDs are not reused; ranges skip them.
### 3.1 Core (unit)
- S-01 every fixture content file validates under the test profile.
- S-02 each required key removed, one at a time, is rejected with its path.
- S-03 wrong type or unknown key (image, rating, review, badge) is `shape`.
- S-04 price null and 0 accepted; negative, fraction, NaN, Infinity, string and negative delta rejected.
- S-05 malformed, duplicate, unknown and doubly bound ids: the contract's code.
- S-06 group min/max/single rules; empty group or category; 0 and 13 variants; missing labels.
- S-07 missing language, whitespace, untrimmed, control character, non-NFC, over-cap text.
- S-08 hours: `25:00`, `24:01`, open = close, overlap, spill-over overlap incl. Sunday→Monday, bad special date.
- S-09 every owner fact null is accepted and stays null.
- S-10 shop: tier order and last tier = radius, (0,0), LINE ID without `@`, http tiles, phone, zoom range.
- S-11 `test-` ids rejected in production, required in test.
- MO-01 toSatang, add, sub, mul: 0, −0, MAX, MAX+1, fraction, non-number; qty 0, 1, 99, 100, 1.5 (`bad_qty`).
- MO-02 formatPlain and formatBaht: 0, 1, 10, 422, 42000, 99999950, MAX; both languages; ASCII digits.
- SA-01 sanitiseText: controls, bidi marks, lone surrogates, every listed quote look-alike, stacked marks, Thai text unchanged.
- SA-02 sanitiseText is idempotent over 50,000 seeded strings, including the critic's failing one.
- SG-01 bad envelope: `corrupt`; a read changes nothing in storage.
- SG-02 newer version: not read, overwritten or deleted.
- SG-03 null store, or throwing on get/set/keys: `unavailable`, no exception; quota on write: `quota`, old value intact.
- NT-01 normaliseTarget: every research spelling; exact error for empty, 9, 11 (not 66), 12, 14, 16 digits, `+` not 66, 13 digits from 0066, letters, Thai and full-width digits, double spaces.
### 3.2 Golden menu, pictures (unit, A; G-06, IM-03 e2e, F)
- G-01 menu.json equals the golden table: every English name, price and delta, matched by name, nothing missing and nothing extra.
- G-02 group bindings per item and variant equal CONTRACTS 2.5 (bindings are not printed on the pictures); oat milk on no item; Craft Tea 12 combinations; sweetness required, nothing preselected.
- G-03 every menu `th` text contains Thai script (allowlist `0%` … `100%`).
- G-04 each printed taste is on its tea option; no benefit wording in either language in menu or strings files.
- G-05 Lychee Tea: price null, visible, not orderable; pudding is not an item; no size, temperature or ice group.
- G-06 on the preview build, every name and price on screen is in the golden table, taste is shown, benefits are not, and Lychee says "ask the shop" with no picture.
- IM-01 every `images` key refers to the menu and every file exists and is a picture; the map equals the test author's own item-to-cutout table.
- IM-02 no Lychee key; no lychee file in `public/img/`, `dist/` or `dist-preview/`.
- IM-03 a missing picture shows no broken image; `alt=""`; the "pictures may show toppings" note is visible.
### 3.3 Prices and orders (unit, B1)
- PR-03 each variant, each option alone, and every valid combination in the fixture; at least 20 against hand-written prices.
- PR-04 group min and max: one under, at, one over.
- PR-05 qty 0, 1, 99, 100, −1, 1.5.
- PR-06 unknown item, variant, group, option; option for an inapplicable variant; duplicate option.
- PR-07 a 0 delta is selectable and adds nothing; null price and null delta are not orderable.
- PR-08 unavailable item, variant, option; required group with too few selectable options.
- PR-10 live price: lineTotal non-null iff the variant is priced and every error is `too_few`; `line` non-null iff no errors; several errors are all reported.
- PR-11 order of operations 1–8 on one worked order; reward never reduces the fee; total 0.
- PR-12 overflow at each step aborts.
- PR-13 1,000 seeded carts equal a naive BigInt implementation kept in `tests/`.
- PR-14 pruneSelections and fromPrice, including an item with required options.
- PR-15 price up, price down, item removed: reported; nothing changes until acceptPrices.
- PR-16 tampered seen price or stored total never affects the total.
- PR-17 addLine merges identical lines; 30/31 lines; merge to 99/100; setQty 0 removes; inputs not mutated.
- BO-01 buildOrder: one test per BuildError, each the only error returned.
- BO-02 shown total differs: `total_changed`.
- BO-03 a created order is a snapshot, unchanged by a later menu.
- BO-04 minimum before reward and fee: 1 satang under, at, over; 0; pin and fee only from the quote.
- BO-05 phone spellings normalised and rejected; pickup with a phone, address or pin is `unexpected_field`; text caps in code points, at and one over.
- BO-06 payment: cash on delivery off, QR off, `none` iff total 0.
- K-01 one test per row of CONTRACTS 3.3: that null gives exactly the stated capability, in each build kind.
- K-02 launchReadiness for all-null, complete, and each single null.
- K-03 each OrderingOff reason, and the order when several apply; `final` with a draft menu is `menu_not_ready`, `preview` is not.
- O-01 all 20 state × event cells; nothing expires, however old the order.
- O-03 a resend keeps the same ID.
- O-04 ID format, Bangkok date, every byte value; missing or throwing randomness gives no order.
- SG-05 one bad stored order is dropped alone and counted; bad cart is `corrupt`.
- SG-06 purge only when writing: 7 days and 20 orders, one either side; future-dated orders kept; loading never purges.
- SG-07 clear removes every `chumi:` key including newer versions, and nothing else.
### 3.4 PromptPay (unit, C; P-26 to P-29 e2e, F)
P-01 to P-15: exact equality with research-summary section 2; amounts in satang.
- P-01 0801234567, also 080-123-4567; no amount.
- P-02 +66-89-123-4567, also 0891234567 (the shared payload); no amount.
- P-03 1111111111111; no amount.
- P-04 0123456789012; no amount.
- P-05 012345678901234; no amount.
- P-06 000-000-0000; 422.
- P-07 0899999999; no amount.
- P-08 0000000000; no amount.
- P-09 1234567890123; no amount.
- P-10 089-123-4567; 1337133775.
- P-11 1234567890123; 42000.
- P-12 004999000288505; no amount.
- P-13 004999000288505; 10025.
- P-14 004000006579718; no amount.
- P-15 004000006579718; 20050.
- P-16 CRC of `123456789` is `29B1`; a CRC with leading zeros keeps 4 digits.
- P-17 tags exactly 00,01,29,58,53,54,63; 01=11 without and 12 with amount.
- P-19 amounts 0, −1, fraction, NaN, MAX+1 rejected; 1 and MAX accepted.
- P-20 parsePayload inverts buildPayload over 500 seeded pairs.
- P-21 changing any one character is rejected by parsePayload.
- P-22 QR matrix decodes (jsQR) to the payload for all 15 vectors and 200 seeded (target, amount) pairs.
- P-24 createOrderQr needs an amount; a mismatch gives an error and no QR.
- P-25 error correction M, quiet zone 4, black on white.
- P-26 on-screen QR screenshot decodes to the exact payload; amount = order total; widths 320, 390, 1280; scale 1, 2, 3.
- P-27 the saved PNG decodes to the same payload.
- P-28 QR appears only for PromptPay in states line_open_requested, text_copied, marked_sent; never in prepared or closed, for cash, total 0, or null payee.
- P-30 on-screen QR for {no reward, reward, reward above subtotal} × {pickup, flat fee, tiered fee}: decoded amount = stored total = LINE total = a hand-written value; no QR when the total is 0.
- P-29 beside the QR: payee, amount, order date and time, "wait for the shop's reply"; never paid or received; both languages.
### 3.5 Hours, delivery, order text, LINE (unit, B2; T under all three TZ; LN-11 to LN-13 e2e, F)
- T-01 opening instant open, 1 ms before closed.
- T-02 closing instant closed, 1 ms before open.
- T-03 midnight crossing: 23:59:59.999, 00:00, close − 1 ms, close.
- T-04 crossing from Saturday into a closed Sunday.
- T-05 special closed date; last night's crossing interval still runs to its close.
- T-06 special hours on a normally closed day; a crossing interval starting on a special date.
- T-08 split shifts and the gap; touching 24:00→00:00 is no change.
- T-09 24-hour day, closed day, week all closed, 24/7 (changesAt null).
- T-10 null hours or non-finite now: unknown.
- T-11 changesAt across a week and past a special closed date; null when an interval or gap reaches day +61, value 1 day earlier.
- T-12 year end, 29 February, Bangkok date differs from the UTC date.
- T-13 500 seeded instants give one identical result file under all TZ values.
- F-01 haversine against distances computed in Python beforehand; identical points 0.
- F-02 radius on the rounded whole-metre value: one under, at (allowed), one over.
- F-03 fee tiers at each edge and one metre either side; flat; 0.
- F-04 pin missing, NaN, out of range; rounded to 5 decimals first; mapsUrl format.
- LN-01 exact sent text: pickup cash, delivery PromptPay, every optional line, none; Thai labels, English item names.
- LN-03 LINE's documentation example URL reproduced exactly.
- LN-04 the decoded URL equals the text for Thai, emoji, newline and `& # % ? + ! ' ( ) * "`; nothing shortened for a 30-line order.
- LN-05 a name or note cannot forge another line or the end marker.
- LN-06 no LINE ID: `copy`, `not_configured`.
- LN-09 iPhone, Android, iPad reporting Macintosh, macOS, Windows.
- LN-10 pickup text has no phone, address or pin; nothing claims paid, accepted or received; resend text byte-identical.
- LN-11 clipboard missing (plain HTTP) or failing: selectable full text.
- LN-12 the copy button is also beside the LINE link; desktop shows copy; English customers also see the English-label version.
- LN-13 LINE opens by a normal link; `open_line` is stored first; nothing reads as sent.
### 3.6 Stamps (unit, D; L-09 e2e, F)
- L-01 any value null, or not enabled: hidden, nothing recorded.
- L-02 balance n−1, n, n+1 for reward n; earn basis order and piece, multi-quantity.
- L-03 earn only when marked_sent, once per order ID; a resend earns nothing.
- L-04 one redeem and one refund per order ID; second attempts give the contract's error.
- L-05 reward = min(reward, subtotal); minimum subtotal one under, at, over.
- L-06 expiry exact to the millisecond (exclusive); oldest stamps used first.
- L-07 refund restores original dates; balance never below 0.
- L-08 corrupt or tampered state: `corrupt`, no crash; storage unavailable: off.
- L-09 redeem, failed order save, refund, then a retry succeeds under a new order ID; closing a prepared order refunds; limits text in both languages.
### 3.7 Languages, content loading (unit, A; I-04, I-05 e2e, F)
- I-01 key sets and placeholders equal in both files; values non-empty, trimmed, NFC; key families of CONTRACTS 11.1 complete.
- I-02 Thai values contain Thai script, English values none (allowlist: language names).
- I-03 no literal letters in JSX text, aria-label, title, placeholder or alt, per part.
- I-04 every route and state in both languages: no raw key, no `undefined`, no Thai in English mode outside marked user and owner copy.
- I-05 `<html lang>` and title change; the choice survives reload.
- I-06 Translate: missing or extra parameter fails; parameters are never HTML; no fallback language.
- O-02 `status.state.*` passes the forbidden list: English whole words ("already" passes), Thai substrings.
- C-01 loadContent: each broken file gives its issue; the injected revision is the stated hash of the content bytes.
- C-03 production content validates; every non-null owner fact has a DECISIONS.md row; `ownerApprovedOn` is null without one.
### 3.8 Map (e2e, E; `tests/harness/map.html`, e2e build only; phone 390×844, touch through CDP)
- M-01 oneFinger: one-finger drag moves the centre and not the page; pinch changes zoom.
- M-02 oneFinger: the page scrolls from a touch above, below and beside the map (middle of the 32 px strip) at 320×568, 360×640, 375×667, 390×844, 412×915, 667×375 and 844×390; map height ≤ 60 % of the viewport.
- M-03 twoFinger: one finger scrolls the page, two fingers pan, pinch zooms, hint shown in both languages.
- M-04 attribution visible as text; tile URL and centre only from props; wheel does not zoom; mouse drag works.
- M-05 tiles failing (4 errors; 8 s silence): address, directions link, retry, no loop.
- M-06 PinPicker: returns the centre; location only on tap; denied, unavailable, timeout; 100 m warning; onTilesFailed; focus trap; Escape.
- M-07 arrows and +/−; Tab leaves ShopMap; controls ≥ 44 px; unmount leaves no listeners or requests.
### 3.9 Live price and journeys (e2e, F; fixture build unless stated)
- LP-01 tap an item, change variant, each option and quantity: the price on screen changes at once, with no reload, and equals the hand-written value each time.
- LP-02 a missing required choice: price so far shown, add blocked, the group named in both languages; completing it allows add.
- LP-03 changing variant drops options that no longer apply and reprices; the cart line equals the price shown.
- LP-04 preview build, real menu, even with ordering off for missing shop facts: every priced variant with each add-on shows the golden-table price.
- E-01 pickup + cash: the decoded LINE link equals the order text and cart.
- E-02 delivery + PromptPay: one total in cart, review, stored order, QR and LINE text; QR follows the LINE step.
- E-03 closed shop: menu browsable, ordering off with reason and next opening; allowed when the setting is `allow`.
- E-04 no LINE ID: copy text, no `line.me` in the page, says the shop has not been told.
- E-05 no PromptPay ID: QR option absent, cash works.
- E-06 find-us page on a phone: one-finger drag, pinch, page scroll beside and below the map, directions link.
- E-07 language switch on builder, checkout, review, QR: selections, form, total, scroll unchanged.
- E-08 back and reload at each step; double tap on place-order makes one order.
- E-09 hours unset: no open/closed claim, the unknown text shows, ordering works.
- E-10 location or map config unset: no tiles or marker; no delivery without location.
- E-11 tiles blocked: a 100 m fix with the check link and explicit confirm allows delivery; 101 m does not; pickup unaffected.
- E-12 reload of an order page; unknown ID; corrupt, dropped, newer and unavailable storage notices; clear-my-data.
- E-13 browser timezone America/Los_Angeles gives the same states as Asia/Bangkok.
- E-14 edited `localStorage` price or total never changes the total.
- E-15 preview and final builds, for every fact still unset: no invented hours, pin, phone, QR, LINE link or review on any route, both languages.
- E-16 every route loads directly; no `404.html`; no personal data in any URL or history state.
- E-17 no console error, unhandled rejection or unexpected request in any journey.
- E-18 price changed since carting: old and new shown, checkout blocked until accepted or removed.
- E-19 invalid content or strings: only the bilingual failure screen.
- E-20 one h1, labels, linked errors, privacy link at checkout, 320 px without sideways scroll.
### 3.10 Motion (e2e, F)
- V-01 with reduced motion: no transition or animation runs on any route, Leaflet included; every journey step still works.
- V-02 otherwise: only opacity and transform, at most 250 ms, no keyframes; the price text changes without transition.
### 3.11 Builds (unit, lead's tooling, in temporary copies; B-09, B-10 e2e)
- B-01 clean `build:preview` and `build` with the draft menu exit 0.
- B-02 a production import of a fixture or harness file fails the build.
- B-03 a fixture id or `ZZFIX` in `public/` fails the build.
- B-04 e2e mode writing to `dist/` or `dist-preview/` fails.
- B-05 a research-summary section 2 ID, in any spelling, as the shop.json target fails the build.
- B-06 (lead) `build` fails only for invalid content, fixtures, or PromptPay set without a `verified` entry equal to the current target and accountName (cases: null, changed target, changed name); every other gap is listed and it exits 0; `build:preview` accepts null. `build:preview` refuses to run when `CF_PAGES` is set.
- B-07 no hard-coded tile URL in `src/`; `_headers` sets `strict-origin-when-cross-origin`.
- B-09 the PREVIEW banner is on every route of `dist-preview/`, in Thai and English together, cannot be dismissed, stays after a language switch, and is there even when the menu is approved; it is never rendered in `dist/` and its test ID is absent from the files (the text itself stays in the bundled strings).
- B-10 `dist/` with a draft menu: "menu coming soon", no price, no add-to-cart, and a cart and an order planted in storage, including preview ones, give no order, no QR and no LINE link; the same content in `dist-preview/` can.
- AR-01 imports and forbidden globals of CONTRACTS 12.2, one case per module; contracts (no functions) are checked in the core case, so it too starts red.
### 3.12 Red run: failing for the right reason
1. Typecheck and lint pass on contracts, stubs and tests, so a red test is not a typing or import mistake. Three harness checks outside the suite must work first: Vitest collects every file, Playwright finds `app-root`, the network guard blocks an outside URL.
2. **Every test ID must fail; there are no "starts green" exceptions.** Core, money, validators, storage, guards and scans are stubs too. Source scans (AR-01, I-03, B-07) first assert that their target contains no `NotImplementedError`, which is their accepted reason; build tests assert the exact message, so a stub that merely exits 1 does not satisfy them; every "absent" assertion follows a positive one, so a blank page cannot pass.
3. Accepted reasons only: `NotImplementedError` of the part under test (or of `core` under it); the first positive test-id missing while `app-root` is there; a golden or content mismatch against the empty menu. Not accepted: cannot find module, syntax or config error, `is not a function`, skipped, zero collected.
4. The lead reads the red run by hand. Evidence: list of ID and reason, counts per part, commands and exit codes. Rejection tests assert the exact error code, never just "throws".
## 4. Build waves (Phase 5; at most 3 agents at once)
All parts: edit own files only; import only as CONTRACTS 12.2; invent no shop data; contract, test, string-key or dependency change → ask the lead, who passes it to that file's owner; two failed attempts at one problem → stop and report with output. **No builder verifies its own work**: a builder reports results, the lead re-runs typecheck, lint, tests and `hash-owned` after each wave, and QA decides. The test author builds nothing under `src/` except types and constants in `src/contracts`.

| Wave | Parts | Needs | Must turn green |
|---|---|---|---|
| 1 | Core (lead finishes build scripts meanwhile) | red run | S, MO (including meetsMinimum one under, at, over), SA, SG-01 to SG-03, NT, AR-01 core case |
| 2 | B1 order, C payments, A content | Core | B1: PR, BO, K, O-01, O-03, O-04, SG-05 to SG-07. C: P-01 to P-25. A: G-01 to G-05, IM-01, IM-02, I-01, I-02, I-06, O-02, C-01, C-03. Lead: B-02 to B-06 (need core, B1, A) |
| 3 | B2 handoff, E map, D loyalty | Core | B2: T, F, LN-01 to LN-10. E: M. D: L-01 to L-08 |
| 4 | F frame | all above | G-06, IM-03, I-04, I-05, P-26 to P-30, LN-11 to LN-13, L-09, LP, E, V, B-01, B-07, B-09, B-10 |

AR-01 and I-03 have one case per module and turn green with it. By CONTRACTS 12.2 A, B1, B2, C, D and E import only contracts and core, so Waves 2 and 3 have no dependency on each other; the split is only the three-agent limit. F depends on all.
- **Core** `src/core/**`. In: CONTRACTS 1, 2.1, 3.1, 4.7, 6.2, 7.1, 8.3, 11.1. Out: money, validators, envelope, normaliseTarget, sanitiseText. No clock, DOM, storage or network. Done: its tests green under all TZ, 3 runs.
- **B1 order** `src/order/**`. In: 3.4, 4. Out: capabilities, pricing, cart, buildOrder, status, IDs, stored cart and orders. Prices always from the menu. Done: as Core.
- **C payments** `src/payments/**`. In: 7, research-summary 1–2. Out: payload, parse, CRC, QR, PNG, PromptPayQr. No network, no PromptPay package, text through props. Done: P-01 to P-25 green, 3 runs.
- **A content** `src/content/**`. In: 2, 3, 4.1, 11, menu-parsed.md, pictures. Out: menu.json, shop.json (nulls), strings, images.ts, loadContent, Translate. Transcribe, never invent; unclear items and draft Thai go to the owner sheet. Never opens `tests/golden/`. Done: its tests green; list of non-null facts with their rows.
- **B2 handoff** `src/handoff/**`. In: 5, 6, 8. Out: hours, delivery, order text, LINE URL, device plan. Bangkok = UTC+7 arithmetic. Done: as Core.
- **E map** `src/map/**`. In: 10. Out: ShopMap, PinPicker, directionsUrl; both gestures; text through props. Done: M green, 3 runs.
- **D loyalty** `src/loyalty/**`. In: 9. Out: pure ledger and its storage; off when any value is null. Done: L-01 to L-08 green.
- **F frame** `src/app/**`, `index.html`. In: A–E through `index.ts`, 11, 12. Out: routes, pages, wiring, language, motion, banners, failure screen; no price, hours, payload or text logic. Done: its tests green, 3 runs.
## 5. Verification (Phase 6)
Two fresh agents that built nothing and wrote no tests; they work in temporary copies.
**QA:** (1) clean copy, `npm ci --ignore-scripts`, typecheck, lint, unit, three builds, e2e; every ID of section 3 appears, none skipped. (2) `hash-owned`: contracts and tests unchanged by builders. (3) Two one-line mutations in each of core, A, B1, B2, C, D, E, F; each must turn a test red. (4) Golden table against the pictures, row by row, by eye. (5) Every route in both languages at 320, 390 and 1280 px, keyboard only: invented facts, wrong language, dead ends. (6) CONTRACTS.md against behaviour, mismatches as `file:line`.
**Payments checker** (writes its scripts before reading `src/payments` or `src/core`): (1) CRC and TLV in Python, proved on `29B1` and the 15 payloads. (2) The on-screen and saved QR decoded with a second decoder, macOS CoreImage `CIDetector` through Swift; target, amount and CRC recomputed. (3) **At least 3 consecutive runs, each with 100 carts and a new seed**: a Python oracle working only from fixture JSON and CONTRACTS 1.4 must equal cart, review, stored order, QR amount and LINE text to the satang, at least 10 carts per run through the real browser; every run must include carts with a reward and a delivery fee together, reward above subtotal, and both fee kinds. (4) Every run must pass; a failure that passes on repeat is still a finding and the count restarts. (5) Attacks: total 0, 13-character amount, edited storage, double submit, language switch and reload on the QR page, price change between cart and QR, QR sought before the LINE step.
**Evidence:** scripts in full, seeds, commands with output and exit codes, per-ID results, decoded QR screenshots, mismatch table. No output means not done.
**Fix rounds:** each finding has steps, expected, actual, part. It goes to that part's builder; a wrong test goes to the test author with the CONTRACTS.md line quoted, and QA confirms it was not weakened. The **same** verifier re-checks, with the whole suite; the payments runs restart after any source change. Maximum 2 rounds, then stop and report. Payments must pass on every run. Phase 7: PROGRESS.md and DECISIONS.md.
## 6. Human checks (owner)
**What machines cannot show:** automated tests run only Chromium on this Mac. Safari, real iPhones and Android phones, LINE and banking apps are checked only by the steps below. They use the real preview build with the owner's facts in shop.json, served over the local Wi-Fi **only after the owner permits it**, then stopped. Anyone on that Wi-Fi can open it meanwhile; nothing goes on the internet. Never scan a fixture QR. On plain Wi-Fi HTTP the copy button falls back to selectable text and "use my location" does not work; both are rechecked after a separately approved deployment.

**H-1 QR in a banking app. Do not pay.** Needs: shop facts, PromptPay ID, payee name.
1. On the laptop, add one drink, choose pickup and PromptPay, place the order, and tap Copy text. The QR appears. Write down the amount.
2. In your banking app on your phone choose Scan and point it at the laptop.
3. **Stop at the screen that shows who receives the money and how much. Do not confirm, slide, enter a PIN, or use face or fingerprint.** If your app would pay without asking, do not scan; tell us.
4. The name must be yours, and the amount exactly what you wrote, including the two decimals.
5. Press Back or Cancel, close the app, and check the account history: no new transaction.
6. On a phone, open the preview, make an order, tap Save image, use "scan from gallery" in the banking app, check the same two things and cancel.
7. Tell us bank, name, amount, and that no money moved. Anything wrong: do not launch. If right, the lead records it in DECISIONS.md and fills in `verified` with the date, target and payee name that were scanned.

**H-2 Order in LINE.** Needs: shop facts, LINE Official Account ID, a second person with a phone.
1. They open the address, order as "TEST", pickup, cash, and tap the LINE button.
2. LINE opens your shop's chat with the order already typed. They press **Send**.
3. On your phone: Thai is readable; items, total, order ID and the last line "=== จบออเดอร์ …" are all there.
4. Repeat with a very long order (many drinks, long note), on iPhone, on Android, and on a phone without LINE. Tell us if any text was cut.
5. Repeat once **without** pressing Send: nothing arrives, and the site does not say it was sent.

**H-3 Map on a phone.** Needs: location, tile provider. On an iPhone in Safari and on an Android phone: drag the map with one finger; pinch in and out; scroll the page from beside the map and from below it; compare the pin with the real entrance; open directions. If delivery is on, place a delivery pin.

**H-4 Reading.** Compare every name and price with your printed menu, answer M-1 to M-12, read all the Thai, and look for anything that is not yours.
## 7. Risks
| Risk | Mitigation |
|---|---|
| PromptPay source is third-party | 15 vectors, strict parse-back, Python CRC, second decoder, H-1; `verified` (tied to the scanned ID) enforced by the final build |
| Site cannot see payment, sending or acceptance; customer may pay before the reply | Never claims it (O-02, P-29, LN-10); owner matches amount and ID in the bank app |
| LINE needs an Official Account; LINE for PC unsupported; length limit unknown | Copy text always (E-04, LN-12); H-2 long order; a limit found becomes one constant |
| Customer does not tap Send | Said before and after; only their own tap records it (O-01, LN-13) |
| Old price in an open tab; tampered totals or stamps | Reprice and accept (PR-15, E-18), revision in the text; tampering is unpreventable without a server, so the text lists every line; stamps off by default and "please check" |
| Tiles withdrawn | Config only (B-07), address and directions (M-05), location-only delivery (E-11) |
| Personal data in LINE text and on the device | Minimum fields (BO-05, LN-10), purge, clear, none in our URLs (E-16); notice approved by the owner; not legal advice |
| Draft Thai or default menu answers wrong | Draft until `ownerApprovedOn`; `final` takes no orders from a draft (B-10) |
| Preview published by mistake | Banner (B-09), separate folder, no deployment without go-ahead |
| One-finger map traps scrolling on real phones | Height cap and margins (M-02), H-3; one constant switches to two fingers |

No open conflicts: preview banner, live price while ordering is off, and `meetsMinimum` in core were settled by the lead in CONTRACTS 0.7, 2.8 and 12.4.
## 8. Gate packet
The owner sees PLAN.md, CONTRACTS.md, the critic's findings and lead rulings, the facts table, and in plain words: the site cannot see payment, sending or acceptance, and orders are unauthenticated text.
- [ ] CONTRACTS 13, decisions 1–10, one answer each (that list is the single source; it includes the menu sheet, QR timing, map touch, stamp rule, and permission to install packages and to run the Wi-Fi preview).
- [ ] Whether Stage 1 may count as done without PromptPay or delivery.

No answer means the unset behaviour; nothing is guessed. Answers go into DECISIONS.md. Git, GitHub and deployment are separate later questions.
## 9. Definition of done (from the owner's brief)
| # | Item | Tests | Human | Phase |
|---|---|---|---|---|
| 1 | All tests green | every ID in section 3, red first (3.12); payments on every run (section 5) | – | 4, 5, 6 |
| 2 | QR shows exact total in a banking app | MO, NT, PR, BO, P-01 to P-30, E-02, E-05, payments checker | H-1 | 4, 5, 6, H |
| 3 | Order text arrives in LINE | SA, LN-01 to LN-13, E-01, E-02, E-04 | H-2 | 4, 5, 6, H |
| 4 | Map drags/zooms on phone | M-01 to M-07, E-06, E-10, E-11 | H-3 | 4, 5, 6, H |
| 5 | TH/EN complete | G-03, I-01 to I-06, O-02, E-07, LP-02, B-09 | H-4 | 4, 5, 6, H |
| 6 | No invented content | S-03, S-09, S-11, G-01, G-02, G-04 to G-06, IM-01 to IM-03, C-03, LP-04, E-15, B-02 to B-06, B-10 | H-4 | 4, 5, 6, H |

Until the owner's facts and H-1 to H-4 are in, the honest status is "built, not done", with each open item named in PROGRESS.md.
