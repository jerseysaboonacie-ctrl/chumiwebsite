# PLAN — Stage 5: a dramatic intro and Lusion-style scroll-ins (owner, 2026-12-02)

Rules: CONTRACTS 0.20 (overrules 0.18 b's 2.2 s). Keep the cup, disc, wave, pearls with squash, straw stab and wiggle, sparkles, logo-head, bloom and the clicks.
No new dependency, network host or text. Move only transform, opacity, clip-path and filter. Under reduced motion: no intro, reveals use opacity only.
Coder may change: `src/app/Intro.tsx`, `src/app/app.css`, `src/app/Reveal.tsx`, `src/app/motion.ts`, `src/app/Page.tsx`, `src/app/sections/{Hero,Menu,FindUs,Club,Orders,Privacy,Boba}.tsx` (Boba: the heading's children only), `src/app/Footer.tsx`. No other files, and no tests.

## 1. Intro: "lights up, the cup is built, then it flies at you" (about 3.3 s; hard cap 3.6 s)
New DOM in `Intro.tsx`, before `.intro-bloom`: `<i className="intro-light" />` and `<i className="intro-glow" />`.
- `.intro` background becomes `var(--color-ink)` (dark stage). `.intro-light` = `position:absolute; inset:0; background: var(--color-paper)`.
- `.intro-glow`: a 3×`--cup` square centred like `.intro-mark` (left 50%, top 46%). Its background is `radial-gradient(closest-side, color-mix(in srgb, var(--color-pink) 50%, transparent), transparent)`: a pink spotlight behind the cup. Animate only its opacity and scale.
- `.intro-stage` gets `transform-style: preserve-3d`. Its entry keyframe carries its own `perspective(900px)`.

Timeline (ms from mount; delay, then duration and easing):
| ms | part | keyframes |
|---|---|---|
| 0–1000 | `.intro-glow` `intro-glow` | 0% o0 scale(.4); 60% o1 scale(1.05); 100% o.85 scale(1). `--ease-out` |
| 450–1150 | `.intro-light` `intro-light` | o0 → o1, `--ease-in-out`: the stage lights up |
| 250–1050 | `.intro-stage` `intro-enter` | 0% `perspective(900px) translateY(140px) rotateX(28deg) rotate(-6deg) scale(.85)` o0; 70% `… translateY(-8px) rotateX(-4deg) rotate(1deg) scale(1)` o1; 100% none. `--ease-out` |
| 600–1020 | `.intro-disc` (existing pop) | delay 600 |
| 720–1320 | `.intro-ring` (existing ripple) | delay 720 |
| 900–1700 | `.intro-liquid` `intro-rise` | delay 900, 800 ms |
| 1050–1966 | `.intro-pearl` (existing squash) | fall 480 ms `ease-in`, delay `calc(1050ms + var(--n) * 80ms)`; lands at 70 % |
| 1900–2140 | `.intro-straw` | delay 1900. `.intro-drop` and `.intro-cup` wiggle at 2140 |
| 2000–2520 | `.intro-logo` `intro-logo` (writes in) | `clip-path: inset(0 100% 0 0)` translateY(12px) o0 → 30% o1 → `inset(0 0 0 0)` none. `--ease-out` |
| 2150 / 2260 / 2380 / 2480 | `.intro-spark` | new `d` values in SPARKS |
| 2520–2750 | held beat | nothing starts |
| 2750–3170 | `.intro-mark` `intro-zoom` (and `.intro-glow` `intro-out`) | 0% scale(1) o1 blur(0); 55% o1; 100% scale(2.4) o0 `filter: blur(6px)`. `cubic-bezier(.7,0,.84,0)` |
| 2780–3300 | `.intro-bloom` | existing circle 0 → 150vmax at 50% 46%, delay 2780, 520 ms |
| 3000 | `RELEASE_MS`: `setIntro(false)` | the hero un-pauses under the bloom |
| 3120–3300 | `.intro` `intro-fade` | delay 3120, 180 ms |

- Constants: `RELEASE_MS = 3000, END_MS = 3320, CAP_MS = 3600, SKIP_MS = 160`.
- Clicks: each pearl at `1386 + 80 * n` ms (1050 + 80n + 0.7 × 480); the straw at 2140. Update the comment.
- Skip is unchanged: the same events and the same 150 ms `intro-out`. `.intro[data-skip] *` also gets `animation-play-state: paused`, so nothing zooms during the fade.
- Hero settle: `@keyframes hero-settle { from { transform: scale(1.06) } to { transform: none } }`, on `.hero-place` for 800 ms with `--ease-out`.
  - Add `.hero-place` to the `:root[data-intro] … { animation-play-state: paused }` list.
  - It goes on `.hero-place`, never on the text, because the CTA must not move under a click (S3-6). `.hero` already has `overflow: clip`.
- `hero-line`: from `translateY(108%) rotate(3deg)`, with `transform-origin: 0 100%` on the span, for 640 ms.
- Kept: `aria-hidden`, pointer-events none, `claimIntro` gating (reduced motion, `/counter`, deep links, a hidden tab, once per load). Waits for no font, image or 3D chunk.
- Fallback if a phone stutters: drop the blur, not the zoom.

### Existing tests that wait for the intro (timing only; these do not count as S5 tests)
- `tests/e2e/stage3.spec.ts:21` (S3-4): `not.toBeAttached({ timeout: 2300 })` → `4200`.
- `tests/e2e/stage3.spec.ts:57` (S3-7): `3000` → `4500`.
- `tests/e2e/preview.spec.ts:121`: `3000` → `4500`.
- `tests/e2e/stage4.spec.ts:12` (`ready()`): `4000` → `5000`. Keep the `waitForTimeout(1200)`, which covers the 800 ms settle.
- `tests/e2e/stage3.spec.ts:40-48` (S3-6, skip at 200 ms): no change. Its 400 ms detach budget still fits the 160 ms skip.
- No helper in `tests/e2e/support/*` waits for the intro, and no other spec mentions it (grep `intro`, `2200`, `2300`, `2400`).

## 2. Scroll-ins, Lusion-style but playful: masked words, springy cups, flowing bands, photo wipes
Native scrolling stays (0.15 e): no smooth-scroll library, nothing pinned, no wheel or touch handler. The 3D section keeps its own sticky scroll.

**Mechanism:** extend `data-reveal`. Nothing is hidden unless `Reveal.tsx` has set `data-reveal-state="wait"`. Without JS or IntersectionObserver, everything is visible. Transitions exist only under `[data-reveal-state="in"]`, so motion.spec V-02's load-time check stays green.
- `Reveal.tsx`: the done timer goes from `delay + 700` to `delay + 1100`, because the longest group ends at about 1060 ms.
- `Page.tsx`: pass `useReveal` a ref on the app root `<div data-testid=appRoot>` instead of `main`, so the footer is covered too. The `again` key is unchanged.
- New `export function Words({ text }: { text: string })` in `Reveal.tsx`.
  - It splits on `/(\s+)/` and keeps the whitespace as plain text nodes, so the textContent and the accessible name are unchanged.
  - Each word renders as `<span class="rv-w"><span style="--i:k">word</span></span>`, with k capped at 8.
  - Thai without spaces stays one chunk.
- New token in `:root`: `--ease-spring: cubic-bezier(0.22, 1.25, 0.36, 1)`.

**CSS** (`@layer components`, beside Row 8). W = `[data-reveal-state="wait"]`, I = `[data-reveal-state="in"]`.
- `.rv-w { display:inline-block; overflow:clip; overflow-clip-margin:.2em; vertical-align:top }` (this matches `.hero-line`).
  - `W .rv-w>span { transform: translateY(110%) rotate(4deg) }`.
  - `I .rv-w>span { transition: transform 640ms var(--ease-out) calc(var(--i)*50ms) }`.
  - Span: `display:inline-block; transform-origin:0 100%`. Check that the Thai marks are not clipped. If they are, raise the clip margin to `.3em`.
- `data-reveal="head"`: the container itself does not move (`W[data-reveal="head"] { opacity:1; transform:none }`). Its words slide.
  - Its other direct children: `W > :not(:is(h2,h3,.rv-w))` start at opacity 0 and `translateY(16px)`.
  - In: 520 ms `--ease-out`, delay 200 ms.
- `data-reveal="pop"` (cards): `W` = opacity 0, `translateY(48px) scale(.94)`. `I` = transform 680 ms `var(--ease-spring)`, opacity 360 ms `--ease-out`.
  - Its cup, `W .card-cup-lift > *`: `translateY(28px) rotate(-5deg)` with origin 50% 100%, then 700 ms `--ease-spring` and an extra 80 ms delay. Never transform `.card-cup-lift` itself, because motion drives it on hover.
  - `W :is(.card-price,.strip-price)` opacity 0 → 300 ms with a 220 ms delay: prices come after names. None of these carries a contract amount testid. If one does, skip it.
- `data-reveal="group"`: the container stays put. `W > ul > li` and `W > li` get the pop start. Delay `nth-child(n)` = (n−1)×60 ms, capped at 6 children.
  - On `.club-card` it is 40 ms steps instead (9 stamps).
- `data-reveal="wipe"` (store photos): each img is wrapped in `<span class="rv-photo">`, which is `display:block; overflow:hidden; border-radius:var(--radius-xl)`. The img radius moves onto it. Tests that select `.store-photos img` still match.
  - `W .rv-photo { clip-path: inset(14% 10% 14% 10% round 32px) }` → `I`: `clip-path` 700 ms `--ease-out`. The second photo gets +90 ms.
  - `W .rv-photo img { transform: scale(1.12) }` → 700 ms `--ease-out`: a ken burns.
  - `W figcaption` opacity 0 → delay 240 ms.
- **Band flow** (no new observer; follows the band's own head):
  - Widen `.cat::before` to `inset: 0 calc(50% - 50vw - 160px)`. `[data-section=menu]` already has `overflow-x: clip`.
  - `.cat:has(> .cat-head[data-reveal-state="wait"])::before { opacity:0; transform: translate(-160px, 48px) }`.
  - `.cat:has(> .cat-head[data-reveal-state="in"])::before { transition: transform 700ms var(--ease-out), opacity 420ms var(--ease-out) }`.
  - The colour fades up while the wave rises and flows one period. Without `:has`, the band is simply shown.
- **Reduced motion block:** `W :is(.rv-w>span, .rv-photo, .rv-photo img, .card-cup-lift>*), .cat::before { transform:none !important; clip-path:none !important }`. The existing opacity-only `--t-tint` rule stays. Print: add `.rv-w>span, .rv-photo, .rv-photo img` to the print reset.

**Section by section** (the order on the page):
1. **Hero:** time-based, from §1. Parallax: `Hero.tsx` uses `useScroll({ target: box, offset: ["start start","end start"] })`.
   - `.hero-stage` (already an `m.div`) gets `y = useTransform(p, [0,1], [0, 110])` px. The cup sinks slower than the page.
   - When `still || paused || isLowData()`, use a constant `0`. Add `isLowData()` to `motion.ts` (`navigator.connection?.saveData === true`), and use the same check as `boba/load.ts`.
   - Transform only. motion listens passively.
2. **3D boba:** `<h2 className="boba-heading" data-reveal="head"><Words text={t("boba.heading")} /></h2>`. Leave its JS-set opacity, refs, sticky stage and labels alone.
3. **Bestseller strip** (in Menu): `.strip-wrap` `data-reveal="group"`. The h3 uses `<Words>`; the cards pop at 60 ms steps and prices follow.
4. **Builder:** no change. It is a layer with its own `[data-parts]` entrance.
5. **Menu:** the section head is `data-reveal="head"` with the h2 in `<Words>`, and the notes rise after it.
   - Each `.cat-head` is `"head"` with `.cat-title` in `<Words>`. It drives the band flow.
   - Each card `li` becomes `data-reveal="pop"`. The current arrival stagger, `DELAYS_MS`, already spaces them 50–260 ms apart.
6. **Find us:** the head is `"head"` and the photos are `"wipe"`. The facts keep the default rise, and the map keeps `"fade"` (never transform Leaflet).
7. **Club:** the heading `<div>` becomes `data-reveal="head"` with the h2 in `<Words>`. `ol.club-card` becomes `data-reveal="group"` (stamps at 40 ms).
8. **Orders and Privacy:** their section heads become `"head"` with `<Words>`.
9. **Footer:** both `.ftr-in` columns get `data-reveal=""` (the default rise). They stagger through `DELAYS_MS`.
- Data-saver and loops-off: reveals are one-shot and cheap, so they stay. The only continuous effect, the parallax, is off under both.

## Tests (the checker writes them; the coder edits no test). New file: `tests/e2e/stage5.spec.ts`.
- **S5-1** The intro is slower but capped. Fresh `/` at 1280×900: the intro is attached. After `waitForTimeout(2000)` it is still attached. It detaches with `t1 - t0` between 2800 and 3900 ms, measured with Date.now around goto and detach. Then exactly one `h1` is visible.
- **S5-2** Skip is instant. At about 1200 ms, `keyboard.press("Shift")`: the intro detaches within 400 ms, `:root` has no `data-intro`, and `.hero-place` reports `animationPlayState` `running`.
- **S5-3** The intro stays within the rules. During the intro, from `document.getAnimations()` on `.intro *`, every keyframe property is in {transform, opacity, clipPath, filter, offset, easing, composite, computedOffset}. Every finite animation's `getComputedTiming().endTime` is ≤ 3600.
- **S5-4** A scroll reveal plays and lands. After the intro, the first `.cat-cards > li` below the fold has `data-reveal-state="wait"` and opacity `0`. After `scrollIntoViewIfNeeded`:
  - within 1600 ms it is `"done"`, with opacity `1` and transform `none`;
  - the menu `h2` contains `.rv-w`, and `getByRole("heading",{level:2,name:<en "menu.heading" from src/content/strings.en.json>})` is visible;
  - the first `.rv-photo` ends with clip-path `none` or `inset(0px …)`, and its img has transform `none`.
- **S5-5** It is safe without the observer and with reduced motion.
  - With `addInitScript(() => { delete (window as any).IntersectionObserver })`, then scrolled to the bottom: 0 elements match `[data-reveal-state="wait"]`, and every `[data-reveal]` has computed opacity `1`.
  - Under `reducedMotion: "reduce"`: no intro. A card scrolled into view has transform `none` in 5 sampled frames, and `.rv-w>span` transform is `none`.
- **S5-6** There is no scroll-jacking, and the parallax respects the settings.
  - After the intro, `mouse.wheel(0, 600)` plus a 300 ms wait raises scrollY by at least 560.
  - At scrollY 400, `.hero-stage`'s computed transform has a translateY > 0.
  - The same check under `reducedMotion: "reduce"` gives a translateY of 0.
- **Coder runs:** `npm run typecheck`, `npm run lint`, `npm run build:e2e`, then `npx playwright test stage5 stage4 stage3 preview motion map journeys`. Then `npm run build:preview`, plus two screenshots: the intro at about 1.5 s and a band mid-reveal, in the scratchpad.
- **Checker:** one full `npm run test:e2e` at the end.
