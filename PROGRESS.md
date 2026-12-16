# PROGRESS — Chumi website

**2026-12-05. D-12: pay methods via Opn.** Checkout "Deliver to my home (Grab)" + choice of PromptPay QR, card (Omise.js popup token; no card data on our side), TrueMoney (phone), K PLUS. Stripe adapter replaced by Opn (signed webhook + charge re-fetch; card without 3-D Secure confirmed at create; failed/expired charge cancels the order). Migration 0004 (pay_url). Secrets OPN_SECRET_KEY, OPN_WEBHOOK_SECRET; build var VITE_OPN_PUBLIC_KEY. Checks: unit 3359 x 3 time zones, Playwright stage7 + delivery + journeys 66/66. Opus recheck in review.md "D-12 Opn recheck", findings fixed. Known: a retry from the order page falls back to PromptPay; Opn cannot expire non-QR charges (late pay -> refund alert); a webhook that beats the insert can send a spurious refund alert. Refunds manual.

**2026-12-05. Stage 7 built (Grab-style delivery), not deployed.** Plan PLAN-STAGE7.md, CONTRACTS 0.23 + section 15, gate D-11 (pay then accept; shop covers Grab price rise; launch GRAB_MODE=manual + PAY_MODE=manual, Stripe as gateway; Leaflet). Added: /quote with stored single-use 10-min quotes and a 5 km cap; Stripe PromptPay adapter (signed webhook, idempotent, cancelCharge + cron void retry); GrabExpress adapter (OAuth, book once via booking_at claim, header-auth webhook matching delivery id + merchantOrderID, forward-only); no-rider LINE alert once at 10 min (minute cron), customer wait/cancel, shop manual booking; Accept, Ready in 5 min, Open-for-delivery switch; status page timeline with 5 s polling, rider card + Leaflet map; "Order on Grab instead" sheet (no basket-transfer claim, item list + Copy, opens GRAB_URL). Migrations 0002 (table rebuild, rows kept) and 0003 (charge_voided_at). Checks: typecheck + lint clean; unit 3340 x 3 time zones; build:e2e OK; Playwright stage7 + delivery + journeys 64/64 (S5-5a pre-existing failure elsewhere). Review: review.md "Stage 7 code review" + re-check, all findings fixed or accepted. Not done: wrangler install, deploy, Stripe test mode and Grab sandbox runs on a phone, live mode (blocked until Grab's webhook auth is confirmed), CSP img-src for the Stripe QR host, shop.json delivery values. Open: a changed Grab fee on a late retry makes the customer reorder; the backend's 60 s booking-pending lock.

**2026-12-05. Stage 6 built, not deployed** (PLAN-STAGE6.md, CONTRACTS 0.22 and section 14, DECISIONS D-10): delivery and pickup orders go to a Cloudflare Worker (`worker/`, D1, LINE push to the owner) when an API base is set; the server recalculates every total (`src/remote/recalculate.ts`); customer status page `/status/:token` (server-total QR, slip upload, 2-hour unpaid note, tracking link); PIN shop page `/shop` (confirm payment, ready, courier booked + link, delivered/picked up, cancel). With no API base the site behaves as before. Plan critic (plan-review.md) and code review + re-check (review.md) by Opus: 3 important and 2 minor code findings fixed. Checks: typecheck 0, lint 0, unit 3,218 in 3 time zones, Playwright delivery + journeys 53/53 (system Chrome via a scratch config; S5-5a fails on the pre-change copy too, so it is pre-existing). Not done: wrangler not installed, no deploy, no real LINE push, CSP not set, shop.json delivery values and PromptPay still empty; known minor: the 5-minute cron can push an order created in the last ~8 s a second time. Node 24 lives in `~/.local/node` (not on PATH); node_modules were reinstalled with `npm ci` on 2026-12-04.

**2026-12-02 night. Pearl heaps** (owner, after Gong Cha's footer): `src/app/PearlPit.tsx` (canvas, physics in `src/app/pearls.ts`) in the footer only (rounded top, 2.2 rows, big pearls r 22–46 px, slow heavy physics: gravity 0.16, drag 0.982, soft eased push); the hero heap was removed at the owner's request. Pearls fall in, collide and roll from the pointer read on window; the canvas never takes a click; sleeps when still or out of view; still heap under reduced motion, Save-Data or paused loops; no Math.random (AR-01). Test tests/unit/app/pearls.test.ts. Checks: typecheck 0, lint 0, unit 3,027; full browser run 432 of 432 (before the Math.random swap, which only changes start positions).

**2026-12-02 evening. Stage 5 built** (PLAN-STAGE5.md, CONTRACTS 0.20): slower dramatic intro (dark stage lights up, cup rises with tilt, pearls, logo, zoom under the bloom; release 3000 ms, cap 3600), scroll-in reveals on every section via `data-reveal` (masked heading words, springy cards, band wipe, photo clip and zoom), gentle hero parallax; native scrolling kept. Tests S5-1..S5-6. Checks: typecheck 0, lint 0, unit 3,025, full browser run 432 of 432.

**2026-12-02 later. Stage 4 built** (PLAN-STAGE4.md, CONTRACTS 0.19): hero cut `src/app/assets/hero-cup.webp` (right edge colour-keyed with `grow` in tools/cut-hero-cup.json so no strip of the cup is lost; fade 1560–1622) (from the poster by `tools/cut-hero-cup.mjs`, whole cup in frame, base faded because the poster badge hides it; old hero-assam.png kept unused), drifting pearls; glossier intro plus Web Audio clicks (`src/app/sound.ts`; silent until the visitor has interacted, so a plain refresh is usually silent; add-to-cart clicks); menu categories as full-bleed colour bands (pink, amber, mango, matcha, light pink), feature and trio cards; 5 clean-ups. Tests S4-1..S4-12. Checks: typecheck 0, lint 0, unit 3,025 in 3 time zones, full browser run 424 of 424.

**2026-12-02. Stage 3 built** (plan: PLAN-STAGE3.md, rules: CONTRACTS 0.18), on the local preview. Lychee Tea shows the owner's lychee-creamer picture (`public/img/lychee-tea.png`); intro overlay on each full load of "/" (`src/app/Intro.tsx`, ≤ 2 s, skipped by any input and by reduced motion); strip cups moved below the tags; map: saved still picture under the live tiles and as the failure view (`src/app/assets/map-still.jpg`, made by `tools/capture-map-still.mjs`), brand tint, logo pin with pulse and open chip, recentre button, pin card. Tests S3-1..S3-10 (3 changed, 7 new). Checks after the last change: typecheck 0, lint 0, unit 3,022 in 3 time zones, full browser run 409 of 409. Owner saw "The map could not be loaded" once; not reproduced here (tiles 200 in 0.1 s), so the cause is unconfirmed; the still picture makes it cosmetic. New Thai strings are drafts.

**2026-12-01 about 22:30. Stage 2 is built and on the local preview** (`npm run build:preview`, served at http://127.0.0.1:4455/). Not deployed, no git. Rules: CONTRACTS 0.15 to 0.17; plan: PLAN-STAGE2.md; owner facts: DECISIONS D-8, D-9. Source before Stage 2 is in the session scratchpad only.

- Built: pink brand, hero cup, 3D boba section, 3D builder, bestseller and new strip, notes, store section with map, photos and contacts, stamp card, optional sign-in, invite link, order status with pickup estimate, `/counter`, reorder my usual.
- Checks: typecheck 0, lint 0, unit 3,023 in 3 time zones. Browser: full run 394 of 397; the 3 failures were timeouts from software 3D, fixed (no 3D without a graphics chip); then all 91 preview and payments tests passed. The full browser run was not repeated after that, nor after the brown-sugar streaks.
- On this device only until there is a server: sign-in, stamps, status, invite (hidden in `final`).
- Not checked: a real phone, Safari, a screen reader, contrast measured on screen.
- Open for the owner: confirm phone and hours (from the Google listing); is Choco Oat Milk 100 a separate drink; referral reward; approve Thai drafts; everything in "Waiting for the owner" below that is still empty. A server is needed for real stamps, LINE login and status.
- Fix round 2 (CONTRACTS 0.14) is still not done. Conditions before PromptPay: see below.

---
# Earlier state (Stage 1)

Updated 2026-11-30 about 22:30; the owner asked to finish up and stop. **Stage 1 is built. Both independent checkers have reported on the current code (fix round 1). Fix round 2 was not started: no test or code was written for it.** Nothing is deployed, there is no git repository, and nothing is running.

### Verdicts on the current code
- **Lead:** typecheck 0, lint 0, 3,018 unit tests green in each of 3 time zones, 399 browser tests green, both builds exit 0.
- **Payments checker: PASS.** 3 of 3 counted runs, 300 carts (seeds 353295120, 241589374, 430510281), second decoder 48 of 48, 137,232 tampered payloads, 0 accepted. It could not read CONTRACTS 1-181, so section 3 was QA's.
- **QA:** every machine-checkable Definition-of-done item met, 399 of 399 browser tests in a clean copy; round 1 fixes confirmed; no wrong price, total or QR found.

### Known problems, not fixed (rulings ready in CONTRACTS 0.14)
Before switching on **PromptPay**: (1) only `npm run build` blocks an unscanned ID; a plain `vite build` would show a payable QR, so Cloudflare's build command must be exactly `npm run build` until this is fixed. (2) The message shown when the QR picture cannot be saved gives advice that cannot work.
Before switching on **stamps**: (3) closing an order with full storage can lose stamps. (4) If recording a stamp fails after "I sent it", it cannot be retried. (5) After a failed redeem, "Please try again" places the order without the reward. (6) Closing after a failed save and a reload can refund stamps although LINE was opened.
Matter **now**: (7) with storage blocked, full, or used by a newer version, leaving or reloading the page loses the order, and the notice does not say so. (8) If the order saves but emptying the cart does not, a reload brings the cart back (duplicate risk). (9) Some advice cannot be followed: "wait for the reply in the chat" with no chat, "choose pickup" when it is off, usable choices on Lychee Tea, and others.
Tests: QA's mutations show 6 important gaps (P-29 wait-for-shop text, three in the stamp rollback, and others); see verification/round2.
Left for Stage 2: 0.14 (h), and QA's Thai wording list.

### To resume
Run fix round 2 in this order: tests for 0.14 (a) to (g), then code, then the same checks. Payments runs restart from zero after any code change.

## Where things stand
| Phase | State |
|---|---|
| 1 Research, 2 Plan, 3 Plan check (2 rounds), Gate | Done |
| 4 Tests first | Done. All failing before any code, re-run by the lead |
| 5 Build (core, A, B1, B2, C, D, E, F) | Done |
| 6 Verify | Fix round 1 done; QA and payments verdicts in. Fix round 2 not started (owner stopped) |
| 7 Persist | This file and DECISIONS.md |

## Phase 6 before fix round 1 (evidence in `verification/`; older than the current code)
**Payments checker, no verdict.** 3 consecutive counted runs passed, 100 carts each, seeds 748082906, 713482202, 284926054, none during sleep. Its scripts compare cart, order, QR and LINE text with its own Python oracle. Still open:
- The checker's `pp.py` was made stricter during run 2. It planned to re-check the saved data with the final version; that is not recorded as done. Runs 2 and 3 report 1 and 2 "errors", the same numbers as their overflow cases; not confirmed to be the same thing.
- An earlier, uncounted batch (seed 128123878) had 1 failure: case 27's clipboard text belonged to another case. A rerun with one browser per worker showed 0 mismatches in 39, which suggests a test-harness clipboard clash. Not proven.
- It could not read CONTRACTS lines 1–181 (permission denied, not worked around), so it did not check section 3 from the text.
- Attacks and final-build gate cases (`attack.mjs`, `fin.py`) have no recorded result. The second decoder (CoreImage) check is not summarised in its notes.

**QA, no verdict.** Recorded as passing: clean copy, unit in 2 or more time zones, 361 of 361 browser tests, every PLAN test ID present with 0 skipped, ownership clean, menu and pictures match by eye, N5 scroll checks, double taps, two tabs, 30 lines × 99, name injection. Suspected problems; the lead confirmed 1-5, 7, 8 and the real test gaps in 6, and **fix round 1 fixed them** (the list is kept for the record):
1. With 20 future-dated saved orders and a stamp reward: the stamps are spent, the cart is emptied and the order is not on the device. Without a reward it shows, then is lost on reload with no notice. (Stamps are off today.)
2. An order over 7 days old disappears on reload after "I sent it", with no notice.
3. With no LINE ID, the page still says the shop has not been told after the customer marked the order as sent.
4. A closed order shows copy instructions with no copy button.
5. If saving the QR picture fails, nothing happens on screen.
6. Mutations no unit test caught: order (deltas not above unit price; loyalty gate in capabilities), payments (mismatch amount, quiet zone 3, 02/0066 re-check, checkImage module comparison), loyalty (`at < expires` in replay). Browser tests may catch some; not finished.
7. `tests/unit/content/real.ts` counts ฿ as Thai (test weakness, test author's file).
8. `fromPrice` follows CONTRACTS 0.8(k) literally and can overstate the minimum on a menu unlike ours.

## To resume
1. `export PATH="$HOME/.local/node/bin:$PATH"` then `npm ci --ignore-scripts`.
2. Run typecheck, lint, `npm run test:unit`, `npm run test:e2e`; expect the totals above.
3. Restart Phase 6 with fresh verifiers (or resume the same ones if this session is still open). Give them `verification/` as leads, not as proof. Payments runs restart from zero after any change to src.
4. The lead confirms the two new candidates above first. One fix round is left. The same verifier re-checks.
5. Preview on Wi-Fi (owner allowed it, D-5): `npm run build:preview`, then `npx vite preview --mode preview --outDir dist-preview --host 0.0.0.0 --port 4455`. It is switched off now.

Never run agents while the Mac is asleep: failures during sleep mean nothing (`pmset -g log`).

## Definition of done
| Item | State |
|---|---|
| All tests green | Green on the lead's last run; independent confirmation incomplete |
| QR shows exact total in a banking app | **Human.** Needs the PromptPay ID; do not complete a payment |
| Order text arrives in LINE | **Human.** Needs the LINE Official Account ID |
| Map drags/zooms on phone | Green in Chromium emulation; **human** check on a real phone, with Safari |
| TH/EN complete | Every key in both languages; **human** check, all Thai is a draft |
| No invented content | Menu matches the pictures (two independent readings plus QA by eye); owner to confirm |

## Waiting for the owner
Nothing below is guessed; each stays off or says "coming soon".
- Menu: are prices current; which drinks take oat milk; do Classics include pearls; Lychee price and season; pages 1 and 8; what the asterisks mean; approve the Thai names (list in the chat and in `src/content/menu.json`).
- PromptPay ID and payee name. LINE Official Account ID.
- Address, map point, hours, phone (optional), pickup yes/no, privacy contact and approval of the privacy notice.
- Delivery fee, radius, minimum, cash on delivery. Stamp rule.
- Later, separately: git, GitHub and Cloudflare Pages. Not started; each needs a clear yes.

- 2026-12-05: D-13 built (PLAN-GRAB.md). Checkout is the order summary plus "Order now on Grab": the tap copies the list (no prices) and opens the Grab store in a new tab; nothing is sent or saved. Worker, remote, payments, order pages and LINE handoff deleted. Ordering no longer waits for address, pin or pickup facts (CONTRACTS 3.4).
