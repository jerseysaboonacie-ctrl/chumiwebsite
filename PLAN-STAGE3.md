# PLAN — Stage 3 (2026-12-02): lychee picture, intro, strip cup, map

Rules: CONTRACTS 0.15–0.18. Coder (Sonnet) writes app code only; the checker writes the S3 tests. No new dependency, no new network host,
Thai + English for every new string (Thai is a draft), one h1, 44 px targets, keyboard reachable, reduced motion respected.
Frozen except where 0.18 opens a door: `src/core|order|payments|handoff|loyalty|contracts`, `menu.json`, `shop.json`, `content.ts`,
`device.ts place.ts orderEvents.ts location.ts format.ts boot.ts main.tsx`, `src/map/directions.ts`, `scripts/**`.
Build order: 3 (CSS only), 1, 4, 2. Run typecheck + lint + `npm run build:preview` after each item.

## 1. Lychee Tea gets its cup picture
Files: `public/img/lychee-tea.png` (new), `src/content/images.ts`, `src/app/sections/Menu.tsx` (check only).
- Copy `source/drinks/lychee-creamer.png` byte for byte to `public/img/lychee-tea.png` (name follows the id; keep the bytes, no re-encode).
- `images.ts`: add `"lychee-tea": "lychee-tea.png",`; change the doc comment to "Lychee Tea has the owner's picture (CONTRACTS 0.18 a)".
- Nothing else: price stays null, `recipeOf("lychee-tea")` stays null, "ask the shop" and the disabled add button stay.
  `StripCard` and `ItemCard` already use `images[id]`, so the strip shows the cup instead of the sparkle (`card-none`).
  The tap flight (`fx.toStage`) now also runs for Lychee; it only flies the 2D picture into the item layer, which already shows
  `images[item.id]` (ItemLayer 118). Check by eye that the Lychee item layer shows the cup and no price.
Tests (checker; these replace the two ban tests and the G-06 "no picture" line):
- **S3-1** `tests/unit/content/pictures.test.ts`: replace the `IM-02 no lychee picture` describe with "[S3-1] Lychee Tea maps to
  lychee-tea.png, a file byte-equal to source/drinks/lychee-creamer.png, and no other key maps to it". IM-01 keeps checking existence/opacity.
- **S3-2** `tests/e2e/final-build.spec.ts:99`: replace the per-kind `[IM-02]` test with "[S3-2] the lychee picture is in the {final, preview}
  output": exactly one `.png` byte-equal to the source, `appInside` kept, `.png` count > 5 kept.
- **S3-3** `tests/e2e/preview.spec.ts` G-06 Lychee test: the menu card now has exactly 1 `img`, still no "฿", still "ask the shop",
  add-to-cart still not usable; plus the strip card `a.strip-card[href$="/item/lychee-tea"] img` is visible and `.strip .card-none` count is 0.
Risk: none in logic. `tests/unit/app/recipes.test.ts:15` title says "no picture of its colour"; it means the 3D colour and stays true.

## 2. Intro on every full load of the main page
Files: `src/app/Intro.tsx` (new), `src/app/intro.ts` (new, tiny store), `src/app/Page.tsx` (mount), `src/app/sections/Hero.tsx`, `src/app/app.css`.
When it plays (decided once, in a `useState` initialiser, at the first render, so there is no flash):
`location.pathname === "/"` (route.page "menu", not `/find-us`, `/orders`, `/privacy`, a layer, `/counter`, not-found) AND not
`matchMedia("(prefers-reduced-motion: reduce)")` AND `document.visibilityState === "visible"` AND a module flag not yet set
(set it at once: only one intro per page load; going back to "/" inside the app never replays it).
`intro.ts`: `let playing = false; setIntro(b)`, `useIntroPlaying()` via `useSyncExternalStore`; `setIntro` also toggles `document.documentElement.dataset.intro`.
Markup (Page.tsx, after `<Flight />`, only when `view.kind === "section"`):
`<div className="intro" data-testid="intro" aria-hidden="true">` → `.intro-bloom` (full-screen layer in `var(--color-hero)`) and
`.intro-mark` (centred at 50% / 46%): an inline SVG cup 112×150 (140×188 at ≥1024): outline path `--color-pink` stroke 4, a `clipPath` of the
cup holding `.intro-fill` (rect, milk-tea gradient `#f6d2b8`→`#e9a77e`), 5 `.intro-pearl` circles r 7 `#3a1d16`, `.intro-straw` (rect, pink);
above it `<img src={logo-head.png} alt="" width=96 height=80>` (`.intro-head`); under it the wordmark `shopName` in `.intro-word`
(Fredoka 700, 44 px, `#d5106f`), one `<span>` per letter. No heading element, no new string (brand name only).
CSS: `.intro { position: fixed; inset: 0; z-index: 1000; pointer-events: none; background: var(--color-paper); contain: strict; }`
`.intro *` pointer-events none. Timeline (all keyframes, `animation-fill-mode: both`, transform/opacity/clip-path only), ms from mount:
| part | from → to | motion |
|---|---|---|
| `.intro-fill` | 80 → 680 | `scaleY(0)`→`scaleY(1)`, origin bottom, `--ease-out` |
| `.intro-pearl` n=0..4 | 200+60n, 320 ms each | `translateY(-150px)`→0, `--ease-pop` |
| `.intro-straw` | 420 → 760 | `translateY(-70px)`, opacity 0 → none, 1 |
| `.intro-head` | 560 → 900 | `scale(.5)` opacity 0 → 1, `--ease-pop` |
| `.intro-word > span` n | 680+40n, 320 ms | `translateY(60%)` opacity 0 → none, 1 |
| `.intro-mark` out | 1050 → 1300 | `scale(1)`→`scale(1.15)`, opacity → 0 |
| `.intro-bloom` | 1050 → 1550 | `clip-path: circle(0px at 50% 46%)` → `circle(150vmax at 50% 46%)`, `cubic-bezier(.65,0,.35,1)` |
| `.intro` | 1550 → 1730 | opacity 1 → 0 |
JS (Intro.tsx): on mount `setIntro(true)`; at 1450 ms `setIntro(false)` (hero starts under the bloom, same colour, so the hero "grows out of
the cup"); at 1750 ms unmount. Safety cap: unmount at 2200 ms whatever happens. Skip: `keydown`, `pointerdown`, `wheel`, `touchstart`
(window, capture, passive, never `preventDefault`) and `visibilitychange` → `setIntro(false)`, add `data-skip` (`.intro[data-skip]
{ animation: intro-out 150ms both }`, opacity only), unmount at 160 ms. The event goes on to its target: a tap during the intro works.
Hero (wait until released): CSS `:root[data-intro] :is(.hero-line > span, .hero-lead, .hero-cta) { animation-play-state: paused; }`
(they sit at their `from` frame, then play the existing 0/90/180/250 ms stagger). The two motion parts (`.hero-disc`, inner `.hero-cup`)
get `animate={playing ? undefined : {…same targets…}}` so their pop starts on release. Without the intro nothing changes.
Reduced motion: never mounted; add `.intro { display: none }` inside the existing reduced-motion block as a second guard.
No fonts awaited, no image awaited, nothing from the 3D chunk imported. `/counter` and deep links never mount it.
Tests (new file `tests/e2e/stage3.spec.ts`, preview build, en):
- **S3-4** fresh load of "/": `[data-testid=intro]` is attached at domcontentloaded with `aria-hidden="true"` and computed
  `pointer-events: none`; it is detached within 2300 ms; afterwards exactly one `h1` and it is visible.
- **S3-5** no `[data-testid=intro]` at domcontentloaded or at 300 ms on `/counter`, on `/item/assam-milk-tea`, and on "/" with
  `reducedMotion: "reduce"`.
- **S3-6** on "/", at 200 ms press `Tab` (or click the hero "Find us" link): the overlay is gone within 400 ms and the click reaches its
  target (URL becomes `/find-us`).
Risks: existing specs that read hero transforms in the first 2 s (`motion.spec.ts`) may need to wait for `[data-testid=intro]` to detach;
the checker adds that wait, not a skip. `clip-path` animation is composited in Chromium; in Safari it paints, which is fine for 500 ms on one
layer (no box-shadow tricks, no giant scaled layers). z-index 1000 must sit above header, banner, layers and toast (check `z-index` greps).

## 3. Strip cup below the tag
File: `src/app/app.css` lines 657–664 only (no media-query rule touches `.strip*`; the card is 168 px wide at every width, so one set of
values serves 320, 390 and 1280). Measured: tag bottom = 12 + 4 + 12×1.6 = 35.2 px; cup PNGs are ~6 % transparent at top and bottom
(Lychee 3 %); name block for Dutch Chocolate Milk (2 lines + price) = 14 + 40 + 24 = 78 px tall.
- `.strip` `padding: 36px var(--gutter) 8px` → `padding: 16px var(--gutter) 8px` (nothing pokes out above the card now; 16 px covers the 8 px hover lift).
- `.strip-card` `height: 236px` → `height: 248px`.
- `.strip-cup` `top: -28px; height: 150px` → `top: 36px; height: 136px`; `.strip-cup .card-cup` `height: 150px` → `height: 136px`.
Result: visible cup 44.8 → 163.8 px (≥ 9 px under the tag); Dutch name block starts at 170 px (≥ 6 px gap); Lychee and Pudding have one
line and no price (block starts at 214). The row gets 8 px shorter overall.
Test: **S3-7** (`stage3.spec.ts`) at 320, 390, 1280 wide, en and th: for every strip card, with the cup `img` box (top t, height h) and
the tag and name boxes: `t + 0.06h ≥ tag.bottom + 4`, `t + 0.94h ≤ name.top − 2`, `h ≥ 130`, cup box inside the card box.
Risk: a Thai name that wraps to 3 lines would touch the cup; S3-7 in th catches it (then the fix is `-webkit-line-clamp: 2` on `.strip-name`).

## 4. Map: never a dead end, themed, semi-interactive
Files: `src/map/leaflet.ts`, `src/map/MapFrame.tsx`, `src/map/ShopMap.tsx`, `src/map/map.css`, `src/app/sections/FindUs.tsx`, `src/app/app.css`
(one token), strings files, new `src/app/assets/map-still.jpg`, new dev script `tools/capture-map-still.mjs` (not under frozen `scripts/`).
(a) Reliability
- Still picture: `tools/capture-map-still.mjs` (run once by the coder, `node tools/capture-map-still.mjs`, uses the installed Playwright
  chromium): computes the z16 tile x/y and pixel offset of `shop.json` location (13.8877101, 100.52237), `page.setContent` with the 7×5 OSM
  tiles from the configured `urlTemplate` placed absolutely so the shop is at the exact centre of a 1600×1000 viewport, waits for every
  `img` to load, `screenshot({ type: "jpeg", quality: 76 })` → `src/app/assets/map-still.jpg` (target ≤ 350 KB). One-off ~35 tile requests
  to the existing host; no pin, no controls in the picture. Export `MAP_STILL = { zoom: 16, width: 1600, height: 1000 }` from FindUs.
- `ShopMapInput` gains `still?: { url: string; zoom: number; width: number; height: number }` (FindUs passes the imported asset URL;
  `src/map` imports no asset). `MapOptions` gains the same `still?`. In `createMap`: `map.createPane("chumiStill").style.zIndex = "150"`
  (under tilePane 200); bounds from `c = map.project(start, zoom)`: SW `unproject(c.add([-w/2, h/2]))`, NE `unproject(c.add([w/2, -h/2]))`;
  `L.imageOverlay(url, bounds, { pane: "chumiStill", interactive: false, alt: "" })`. Grey squares never show while tiles load.
- Timer (`leaflet.ts`): the 8 s timer counts only visible time. Start it on the first `tileloadstart` only if
  `document.visibilityState === "visible"`; on `visibilitychange` to hidden clear it; back to visible, if `!loaded && !over`, start a fresh
  8 s. `loaded` (any tile) still disables both failure paths. Remove the listener in `stop()`/`destroy`. M-05's timings stay valid.
- Failure view (ShopMap, `failed`): keep `data-testid={TEST_IDS.mapFallback}` and `role="alert"`, but render inside a `.chumi-map-area`
  of the same height: `<img className="chumi-map-still" src={still.url} alt="">` (`object-fit: cover; object-position: 50% 50%`), the same
  pin markup (React, centred, tip at 50%/50%), a bottom bar with `text.tilesFailed` and the retry button (`chumi-map-button`, 44 px), and
  the attribution line. Without `still` (harness) it looks as today. The info card with directions stays outside, as now (10.5).
- FindUs passes `tilesFailed: t("map.stillNote")`, `retry: t("map.retryLive")`.
(b) Theme
- `app.css :root`: `--chumi-map-tint: grayscale(.6) sepia(.3) hue-rotate(-20deg) saturate(1.5) brightness(1.04) contrast(.92);`
  `map.css`: `.chumi-map :is(.leaflet-tile-pane, .leaflet-chumiStill-pane), .chumi-map-still { filter: var(--chumi-map-tint, none); }`
  Shop map only (pin picker keeps true colours for accuracy). The marker pane is never filtered. Tune only this one value by eye.
- Pin (`shopMarker` gets `face?: string` (logo-head URL) and `chip?: string`): holder 56×70; `<button type="button" class="chumi-map-pin-btn"
  aria-label={shopLabel} aria-expanded>` wrapping the SVG (viewBox 0 0 40 50, `PIN_BODY` fill `var(--brand)`, stroke white 2.5, white circle
  cx 20 cy 19 r 13, `<image href={face} x=9 y=10.5 width=22 height=18.4>`; SVG `aria-hidden`). `.chumi-map-pulse` at the tip: 40 px circle,
  brand at .35, `scale(.4)→scale(2.4)`, opacity .45 → 0, 2.2 s `--ease-out` infinite; paused under `[data-loops="off"]`, none under reduced
  motion. `.chumi-map-chip` above the pin: white pill, 13 px Fredoka, dot + `t(\`hours.${kind}\`)` (only when open or closed is known).
  `L.DomEvent.disableClickPropagation(holder)`; `.chumi-map-pin-btn { pointer-events: auto; }`; marker stays `interactive: false`.
  The label effect in MapFrame now sets `aria-label` on the button. Drop and intro behaviour unchanged.
(c) Semi-interactive (gestures unchanged: two-finger, Ctrl/Cmd wheel, buttons, keyboard, 0.15 e)
- MapFrame gets `recentre?: string` → a third `.chumi-map-zoom` button (crosshair icon, 44×44) shown when `recentre` and `shop`:
  `flyTo(shop, zoom, { duration: .6 })`, or `setView(…, { animate: false })` under reduced motion.
- MapFrame gets `onPin?: () => void` (the pin button's click). ShopMap keeps `cardOpen` state and passes the card as MapFrame `children`:
  `.chumi-map-card` (absolute, left/right 12 px, bottom 56 px, max-width 320 px; at ≥1024 right 12 px only, so it never covers the
  top-left info card): `counter-640.jpg` 100 % × 120 px `object-fit: cover`, `alt=""`; the shop name; the `card` ReactNode from FindUs
  (`<OpenStateLine/>` + `<TodayLine/>`, no new facts); a directions link to `directionsUrl(location)` WITHOUT the test id; a close button
  44×44 `aria-label={t("map.cardClose")}`. Escape and close return focus to the pin button. Opens with opacity + `scale(.96)→1`, 180 ms,
  origin bottom; opacity only under reduced motion. Props added to `ShopMapInput`: `card?`, `photo?`, `face?`, `chip?`, `recentre?`, `pinOpen?`.
- New strings (en / th draft): `map.recentre` "Back to the shop" / "กลับไปที่ร้าน"; `map.pinOpen` "Show the shop's card" / "ดูข้อมูลร้าน";
  `map.cardClose` "Close the shop's card" / "ปิดข้อมูลร้าน"; `map.stillNote` "The live map is not available right now. This is a saved map of
  the area." / "แผนที่สดยังใช้ไม่ได้ในตอนนี้ นี่คือภาพแผนที่ที่บันทึกไว้"; `map.retryLive` "Load the live map" / "โหลดแผนที่สด".
  Keep `map.tilesFailed`/`map.retry` (PinPicker or an unused-key check may read them).
Tests (`stage3.spec.ts`, `/find-us`, `page.route("https://tile.openstreetmap.org/**", …)`):
- **S3-8** tiles aborted: `[data-testid=map-fallback]` shows an `img` with `naturalWidth > 0` (the still), a `.chumi-map-pin`, the OSM
  attribution link, the "Load the live map" button; `directions-link` visible outside it; retry with tiles served brings `img.leaflet-tile` back.
- **S3-9** tiles hang; before scrolling, stub `document.visibilityState` to "hidden" and fire `visibilitychange`; scroll to the map, wait 9 s:
  no fallback. Set "visible" + fire: fallback appears between 7 and 10 s later.
- **S3-10** tiles served (any small PNG): tile pane computed `filter` ≠ "none", marker pane `filter` = "none"; after `data-settled`, two
  ArrowRight presses on the canvas then the recentre button (44×44): pin centre within 6 px of the area centre; clicking the pin opens the
  card with an `img` and an `a[href^="https://www.google.com/maps/dir/"]`; Escape closes it and focus is on the pin button.
Risks: the filter on the tile pane costs GPU during zoom on low-end phones (one layer only; acceptable); the still picture is OSM data,
so the attribution must stay visible in both states; OSM may still throttle, which is now cosmetic. Existing M-04 finds the marker by
`.leaflet-marker-pane svg` and `[aria-label]` (both kept); M-05 harness has no `still` and keeps today's look.

## After the build (coder runs; checker reviews)
`npm run typecheck`, `npm run lint`, `npm run test:unit`, then `npx playwright test tests/e2e/stage3.spec.ts tests/e2e/map.spec.ts
tests/e2e/motion.spec.ts tests/e2e/preview.spec.ts tests/e2e/final-build.spec.ts tests/e2e/states.spec.ts tests/e2e/language.spec.ts
tests/e2e/journeys.spec.ts`, and screenshots at 390 and 1280 (th, en) of: the intro at ~700 ms and ~1300 ms, the strip, find-us live,
find-us failed, the open pin card. Update PROGRESS.md top section.
Test count: 10 (S3-1..S3-10): 3 changed, 7 new; within the owner's "3 per stage item".
