# PLAN — Stage 4 (2026-12-02): hero cup, intro polish + click sound, menu bands, clean-up

Rules: CONTRACTS 0.15–0.19. Coder (Sonnet) writes app code and `tools/`; the checker writes the S4 tests. No new dependency, no new
network host, no new customer text (this plan needs none; if one appears, Thai + English), one pink family (#d5106f), Fredoka display,
one h1, 44 px targets, keyboard reachable, reduced motion respected. Real menu only: names, prices, descriptions, option names from
menu.json. Frozen: `src/core|order|payments|handoff|loyalty|contracts`, `menu.json`, `shop.json`, `content.ts`, `images.ts`, `src/map/**`.
Build order: 4 (CSS), 3, 1, 2. After each item: `npm run typecheck`, `npm run lint`, `npm run build:preview`.
Evidence (lead's screenshots): `/private/tmp/claude-504/-Users-a20714-Desktop-Chumi/a4719ed8-c3d9-4325-934c-c8266b2484b6/scratchpad/stage4/`.

## 1. Hero: a whole boba cup, nothing cut off
Today: `hero-assam.png` (655×880) clips the right rim tip at x≈630, and `.hero-place` (height up to 820 px, `translate: -50% 8%`) pushes
the cup's lower half out of the hero, so only the pearl dome and a milky blob are seen.
**1a. New cut-out** `tools/cut-hero-cup.mjs` (Node + the installed Playwright Chromium, like `capture-map-still.mjs`; poster loaded as a
data URL, no network). All coordinates are poster px of `source/store/classics-poster.png` (1414×2000), estimated ±10 px:
- Output canvas = poster crop x 640–1350, y 730–1630 → **710×900**, no scaling.
- Mask A, cup: rim ellipse centre (990, 890), rx 320, ry 62, rotated +11° (tips ≈ (680, 830) and (1300, 950)), union body polygon
  (686,900) (1296,958) (1200,1180) (1110,1400) (1060,1630) (688,1630) (678,1440) (690,1240) (712,960). Inset 3 px from the visible edge
  (the poster has a pale halo and the Pink Milk cup touches the left side below y 1240). Draw with `ctx.filter = "blur(1.5px)"`.
- Mask B, pearl dome above the rim ("skyline"): in x 690–1295, y 740–905, per column take the first y where ≥ 4 consecutive px have
  luma (0.299R+0.587G+0.114B) < 110; median-smooth that y over 7 columns; mask everything from it down to the rim. This keeps glossy
  highlights and the milk between pearls, and drops the white splash behind (it is bright, above the pearls).
- Base fade (the "60฿" badge hides the base from y≈1625 at the centre): alpha × smoothstep over y 1515 → 1620 (≈12 % of the height),
  0 below 1620. No badge pixel may remain.
- Writes `src/app/assets/hero-cup.webp` (`toBlob("image/webp", 0.9)`, target ≤ 200 kB) and, with `--debug`, two review files in the
  scratchpad: the poster with both masks outlined red, and the cut on #d5106f at 50 %. The coder checks the debug picture and adjusts
  the points before handing over. **Keep `hero-assam.png`** until the lead approves the new cut; then delete it in a follow-up.
**1b. Layout** (`Hero.tsx`, `app.css` lines ~277–297). Import `hero-cup.webp` for the `<img>` and the `.hero-glass` mask;
`width={710} height={900}`; `.hero-place { aspect-ratio: 710 / 900 }`. The whole cup, rim to faded base, sits inside `.hero`:
- < 1024 px: `.hero-stage { min-height: 340px }`; `.hero-place { left: 50%; bottom: 16px;
  height: min(clamp(300px, 86%, 420px), calc((100vw - 64px) * 900 / 710)); translate: -50% 0 }`.
  Gives ≈ 324×256 at 320, 413×326 at 390, ≈ 404×319 at 768.
- ≥ 1024 px: `.hero-place { left: 73%; top: 50%; bottom: auto; height: min(82%, 640px); translate: -50% -48% }` → ≈ 597×471 at
  1280 (right edge ≈ 1170), 640×505 at 1440, 531×419 at 1024 (left edge ≈ 538, clear of the 46 % text column).
- `.hero-disc`: `width: 118%; margin: -59% 0 0 -59%; top: 54%` (≥ 1024: `width: 112%; margin: -56% 0 0 -56%`).
- **Boba cues (decor only):** 6 `<i className="hero-pearl">` inside `.hero-place` (the stage is already aria-hidden). Position
  (left %, top %, size px): (−14, 18, 26) (102, 30, 20) (−8, 62, 16) (100, 70, 24) (88, −4, 14) (6, −6, 18).
  Look: `border-radius: 50%; background: radial-gradient(circle at 34% 30%, rgb(255 255 255 / .85) 0 9%, transparent 11%),
  radial-gradient(circle at 45% 40%, #5a2d1f, #24100a 72%); box-shadow: 0 6px 12px rgb(46 16 25 / .25)`.
  Motion: `hero-bob` translateY −6 px ↔ 6 px, 3.2 s + 0.3 s × n, ease-in-out, infinite alternate, negative delays; entrance opacity
  0 → 1, 300 ms, 400 ms delay, added to the `:root[data-intro]` paused list. Reduced-motion block: `.hero-pearl { animation: none }`.
  Condensation (`DROPS`) stays; no straw, splash, or new picture is added.
Tests: **S4-1** (`tests/e2e/stage4.spec.ts`, en) at 320, 390, 768, 1280, 1440 wide, after the intro has gone: the `.hero-place img`
box lies inside the `.hero` box and inside the viewport width, and `naturalWidth ≥ 700`. **S4-2** 4–8 `.hero-pearl` inside `.hero`;
with `reducedMotion: "reduce"` each has computed `animation-name: none`. **S4-3** at 390 and 1280: `elementFromPoint` at the centre
of both hero buttons returns that button (the cup covers no control); exactly one `h1`.
Risk: `motion.spec.ts` reads hero transforms; the new `top/translate` on desktop changes boxes, not the motion values.

## 2. Intro: glossier, plus a soft click sound
Files: `src/app/Intro.tsx`, intro block in `app.css` (~559–594), new `src/app/sound.ts`, `src/app/layers/ItemLayer.tsx` (one call).
**Visual upgrades** (timeline unchanged, ≤ 2 s; animate only transform, opacity, clip-path):
- SVG `viewBox="0 0 112 154"`, `.intro-cup { aspect-ratio: 112 / 154 }`; soft shadow `<ellipse cx=56 cy=149 rx=34 ry=4 fill=#2e1019
  opacity=.15>` under the cup (static).
- Glass highlight inside the clip, above the liquid: `<path d="M25 40L31 134">` stroke #fff, width 6, opacity .5, round cap; a second at
  `M86 42L83 128`, width 3, opacity .35.
- Liquid gradient `#f6d2b8 → #e9a77e → #d98f62` (stops 0, .6, 1); second wave `.intro-wave2` (fill #eebf9e, opacity .8, 2 px lower)
  running 950 ms in reverse for depth.
- Pearls become `<g className="intro-pearl">` with a radialGradient fill (`#6b3a2a` at 35 %/30 % → `#2a120c`) and a specular dot
  `<circle r=2 fill=#fff opacity=.75>` at (cx−2.5, cy−2.5), so the dot falls with the pearl.
- Straw gets a 2 px white highlight line, opacity .45. At 860 ms (straw lands) three milk droplets (r 2.5, #f6d2b8) pop from the rim:
  translateY 0 → −18 px and opacity 1 → 0 over 260 ms. No lid: the real Chumi cup is open with pearls on top.
**Sound** — `src/app/sound.ts`, Web Audio only, no file: `export function click(kind: "pearl" | "straw" | "add", n = 0): boolean`
(returns true only if a sound was started). Wrapped in try/catch; never throws, never logs. It returns false at once when:
no `window`/`AudioContext`; `document.visibilityState !== "visible"`; reduced motion (`isStill()`); or
`navigator.userActivation?.hasBeenActive !== true` (this guard means no AudioContext is ever created before the visitor has interacted,
so Chrome prints no autoplay warning; console errors fail E-17). One lazy shared context. If `state !== "running"`: call `resume()`
(catch), and play only if it resolves "running" within 100 ms of the call; otherwise drop it. Nothing is queued for later.
Voices (one OscillatorNode + GainNode, master gain .6, each ≤ 60 ms, peak gain ≤ 0.07, attack 3 ms, exponential decay to 0.0001):
pearl = sine 900 + 40n Hz → 300 Hz in 45 ms, peak .05; straw = triangle 420 → 160 Hz in 60 ms, peak .07; add = sine 700 → 1200 Hz
in 50 ms, peak .05. Intro: timers (in the existing `timers` array, so skip clears them) at 594 + 60n ms for n = 0..6 (pearl landing,
70 % of each 420 ms fall) and 860 ms (straw). Add to cart: `click("add")` in `ItemLayer` `add()` after `changeCart` succeeds.
**Honest limitation for the owner:** browsers (Chrome, Safari, Firefox, phones) do not allow a page to make sound until the visitor has
clicked, tapped or typed on it, and the intro is skipped by exactly those inputs. So on a normal visit or refresh **the intro will be
silent**; the click will be heard on add to cart and in the rare case a browser already allows sound for the site. This cannot be worked
around without a "tap to start" screen, which we do not recommend (it blocks the page).
Tests (`tests/unit/app/sound.test.ts`, node, stub `globalThis.window/document/navigator`): **S4-4** no `window`, no `AudioContext`, or
a constructor that throws → `click()` returns false and does not throw. **S4-5** `hasBeenActive` false, tab hidden, or reduced motion →
the AudioContext constructor is never called; context `"suspended"` and `resume()` rejecting or staying suspended → false, no
oscillator created. **S4-6** context `"running"` → true, one oscillator, `stop` time − start ≤ 0.06 s, every gain value ≤ 0.08.
Existing intro behaviour stays covered by S3-4..S3-6.

## 3. Menu: bold colour bands, title above, no empty space
Files: `src/app/sections/Menu.tsx` (add `data-cat={c.id}` to each `.cat` section; drop `data-tint` from `ItemCard`, strip keeps it),
`app.css` (replace `.cat`/`.cat-*` lines ~314–320, 368–381 and restyle `.card*` ~322–388). CategoryBar, ids `category-*`,
`menu-item-*` test ids, links, `fx.toStage` flight, hover lift and `data-odd` logic stay.
**Bands**, one per category, full-bleed: `[data-section="menu"] { overflow-x: clip; padding-bottom: 0 }` (clip keeps the sticky bar
working). `.cat { position: relative; isolation: isolate; padding: 64px 0 56px; margin-top: 24px }`, `.cat + .cat { margin-top: -8px }`,
last `.cat { padding-bottom: 96px }`. `.cat::before { content: ""; position: absolute; inset: 0 calc(50% - 50vw); z-index: -1;
background: var(--band); mask: var(--wave) top left / 160px 28px repeat-x, linear-gradient(#000 0 0) 0 27px / 100% calc(100% - 27px)
no-repeat }` (+ `-webkit-mask`), `--wave: url("data:image/svg+xml,…<path d='M0 14Q40 0 80 14T160 14V28H0Z'/>…")` (inline, no host).
| `data-cat` | `--band` | title `--on-band` (ratio) | price `--accent` on card #fff8f3 (ratio) | `--tint` (plinth, chips) | `--ring` |
|---|---|---|---|---|---|
| chumi-classics (default) | #a30b55 | #ffffff (7.7) | #a30b55 (7.3) | #fbd3e2 | #fff |
| craft-tea | #8a4a12 deep tea | #ffffff (6.8) | #8a4a12 (6.5) | #f3d6b5 | #fff |
| fruit-tea | #ffb547 mango | #2e1019 (9.9) | #9a4a00 (5.9) | #ffe1a8 | #2e1019 |
| japanese-tea | #4f6b2a matcha | #ffffff (6.1) | #4f6b2a (5.7) | #dfe8c4 | #fff |
| seasonal | #f4b6cb pink-mid (lychee) | #2e1019 (10.3) | #a30b55 (7.3) | #fde0e7 | #2e1019 |
Card text: name and chip text #2e1019, description #6b4652 (7.6 on #fff8f3). `.cat :focus-visible { outline-color: var(--ring) }`
(ink on the dark bands would be < 3:1).
**Title above the cards:** `.cat-head { margin-bottom: 8px }`, `.cat-title { font-weight: 700; font-size: 32px; color: var(--on-band) }`
(≥ 1024: 48 px). The 3-column side title is removed.
**Grid:** `.cat-cards { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 56px 12px; padding-top: 40px }`;
≥ 640: `[data-n="4"]` 4 columns, `[data-n="3"]` 3 columns, gap 56px 16px; ≥ 1024 gap 64px 24px; `li[data-wide] { grid-column: 1/-1 }`.
**Tall card:** `background: var(--color-paper); border-radius: var(--radius-xl); padding: 0 14px 16px; box-shadow: 0 10px 24px -12px
rgb(46 16 25 / .35)`; `.card-stage { margin-top: -40px }` so the cup rises over the card top; `.card-stage::before { inset: auto 10% 4px;
height: 44%; border-radius: 50%; background: var(--tint) }`; cup height 168 / 184 (≥ 640) / 208 (≥ 1024); name 18/20 px Fredoka 600;
price 20/22 px Fredoka 700 `var(--accent)`; chips `background: var(--tint)`. Hover (fine pointer): shadow `0 18px 32px -14px
rgb(46 16 25 / .45)`, transition 150 ms; the cup lift stays; remove the old filter hover.
**Single item = feature card** (`data-kind="band"`: Fruit Tea, Seasonal): full band width, paper, row: stage 132 px wide, cup 200 px,
`margin-top: -56px`; body name 24 px, price 24 px. ≥ 1024: stage 42 %, cup 300 px, `margin-top: -72px`, plinth a 260 px `--tint`
circle; body `padding: 32px 40px; max-width: 34em`, name 32 px, description 16 px, chips 15 px, price 28 px.
**Craft Tea** (`data-kind="trio"`): mobile stacked, trio cups 150 px rising −40 px over the card top, variant name 14 px, variant
price 17 px accent; ≥ 1024 row: trio 58 % (cups 220 px), body right with name 32 px, chips, "from" price 28 px.
Japanese at < 640: the third card keeps the `data-odd` wide row, restyled as the feature card at mobile size.
Tests: **S4-7** at 1280: 5 `.cat[data-cat]`, five distinct `::before` background colours, and each title's colour against its band
≥ 4.5:1 (luminance computed in the page). **S4-8** at 390 and 1280: each category's first card starts within 40 px of its title's left
edge; single-item cards are ≥ 90 % of the `.cat` width; `scrollWidth ≤ innerWidth`. **S4-9** every `.card-price` ≥ 4.5:1 on its card
background, and a click on `menu-item-craft-tea` still opens `/item/craft-tea`.
Risk: tall Thai names in 2 columns at 320 px: allow wrap, no fixed card heights.

## 4. Clean up the rest (lead's screenshots at 390 and 1280)
- **C1 Strip fills its row** (1280: six cards stop at ≈ 820 of 1120 px): ≥ 1024 `.strip { display: grid; grid-template-columns:
  repeat(6, minmax(0,1fr)); overflow: visible; margin-inline: 0; padding-inline: 0 }`, `.strip-card { width: auto }`. Below 1024 unchanged.
- **C2 Club form matches the stamp card** (inputs 340 px under a 527 px card): ≥ 1024 `.club-form .field, .club-form .input
  { max-width: none }`.
- **C3 Empty "orders on this device" band** is 418 px tall for one line: `.section[data-section="orders"] { padding-block: 56px }`
  (≥ 1024: 72px).
- **C4 Muddy sand notices** (privacy "contact soon" chip, notices on pink bands): `--color-notice: var(--color-pink-soft)`,
  `--color-on-notice: var(--color-pink-night)` (7.9:1); `.strip-card[data-tint="c"] { background: var(--color-pink-mid) }`.
  Disabled buttons use these tokens too: check they still read as disabled (no fill pink).
- **C5 Store photos side by side on phones** (two stacked full-width photos ≈ 600 px): `.store-photos { grid-template-columns: 1fr 1fr;
  gap: 8px }` at all widths, figcaption `grid-column: 1 / -1`, 12 px gap from 640 px up.
Tests: **S4-10** at 1280 the 6 strip cards span ≥ 95 % of `.strip`'s width. **S4-11** at 390 the two `.store-photos img` share one
top (±2 px) and each is ≥ 150 px wide. **S4-12** at 1280 a `.club-form .input` is as wide as `.club-card` (±2 px), and the empty orders
section is ≤ 320 px tall.

## After the build (coder runs; checker writes S4 tests and reviews)
`npm run typecheck`, `npm run lint`, `npm run test:unit`, then `npx playwright test tests/e2e/stage4.spec.ts tests/e2e/stage3.spec.ts
tests/e2e/motion.spec.ts tests/e2e/preview.spec.ts tests/e2e/final-build.spec.ts tests/e2e/states.spec.ts tests/e2e/language.spec.ts
tests/e2e/journeys.spec.ts tests/e2e/live-price.spec.ts tests/e2e/loyalty.spec.ts tests/e2e/map.spec.ts`; one full browser run at the
end. Screenshots (th, en) at 320, 390, 768, 1280, 1440 of the hero; 390 and 1280 of each menu band, the intro at ~600 ms and ~900 ms,
strip, club, find-us. Update PROGRESS.md top section. Test count: 12 (S4-1..S4-12), all new: 3 per item.
