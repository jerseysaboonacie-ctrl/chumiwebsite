# PLAN-UI — Chumi one-page redesign (D-7)

Planner's file for the coder and the checker. No code here. Rulings 1-10 of the lead's brief are binding; the owner has since confirmed Chumi's own menu palette (no red-and-white variant) and will send the shop's location later.

## 0. What was looked at, and what follows from it
- **Project:** PROGRESS.md, DECISIONS.md, CONTRACTS 0, 2, 3, 10-13, menu-parsed.md, all of `src/app`, `src/map`, `src/contracts/testIds.ts` and `map.ts`, both strings files, every e2e spec and its support files, the architecture/literal/strings/pictures unit tests, the three menu pages, the 12 cutouts, the current screenshots.
- **Gong Cha (structure only):** gong-cha.com home, /uk, /tea (markup level; /products 404, the store finder is rendered by script and gave no detail). Taken: a slim header with few links, a hero built on one drink photograph with one button, products as tall cups on a plain shape with name beneath, generous spacing, a quiet footer. Not taken: any name, text, picture, news carousel or franchise content.
- **Canva:** canva.com/help/animate-designs answered 403, so the style names come from the lead's list and third-party tutorials (Rise, Pan, Fade, Pop, Wipe, Breathe, Drift, Tumble, Baseline, Stomp). Everything in section 4 is written from scratch.
- **Facts that shape the plan:**
  1. The cutouts are only about 200 x 330 px. A cup wider than about 170 CSS px looks soft on a phone screen. The hero is therefore a cluster of small cups, not one giant cup (question Q2).
  2. `tests/unit/architecture/imports.test.ts` lets `src/app` import only React. Importing `motion` turns AR-01 red until the checker adds it. `src/map` must stay on Leaflet and React, so map motion is CSS only.
  3. `tests/unit/content/literals.test.ts` forbids literal letters in JSX text and in `aria-label`, `title`, `alt`, `placeholder`. Every visible or spoken word comes from the strings files, the menu or `shop.json`. The one exception is the printed slogan (question Q1): a Thai strings value must contain Thai script, and no Thai slogan exists, so it is a constant in `src/app/brand.ts`.
  4. Browser tests scan the whole page text on every route. Never write these words anywhere on the page: star(s), popular, favourite, review, rating, award, best seller, benefit, health, energy, stress, digest, "open now", "closed now", oat milk, and their Thai equivalents (รีวิว คะแนน ขายดี ยอดนิยม แนะนำ ประโยชน์ สุขภาพ). No digits that look like a phone number or opening hours unless they come from `shop.json`.
  5. The tests click `lang-switch` and `cart-link` on every route, also on `/item`, `/cart`, `/checkout`, `/order`. So the header stays visible and usable above every layer (section 2). This also gives the "cup flies to the cart" a visible target.
  6. With no location the tests require no Leaflet and no tile request. The "coming soon" state therefore draws no map at all.

## 1. Design tokens (all in `@theme` in `src/app/app.css`; components use role names only)
**Raw palette (sampled from `source/menu`, darkened where AA needed it)**

| Token | Hex | Token | Hex |
|---|---|---|---|
| `--color-sky` | #A8D4D8 (menu background) | `--color-cobalt` | #3A4FA6 (menu headings) |
| `--color-sky-soft` | #D9EDEF | `--color-cobalt-deep` | #27367A |
| `--color-sky-wash` | #EFF8F9 | `--color-ink` | #1B2545 |
| `--color-sand` | #E3C694 (menu blob) | `--color-ink-soft` | #465273 |
| `--color-sand-soft` | #F5EAD3 | `--color-pink` | #D6336C (cup logo pink) |
| `--color-paper` | #FBF6EA | `--color-pink-deep` | #B0245A |
| `--color-white` | #FFFFFF | `--color-pink-soft` | #E8A8C0 (menu starburst) |
| `--color-taupe` | #6F604C | `--color-pink-wash` | #FBE9F0 |
| `--color-field` | #6E7A99 (input borders) | `--color-error` / `--color-ok` | #B3261E / #1F7A4D |

**Role tokens** (each points at one raw token; a palette change edits only the table above): `bg` paper, `surface` white, `text` ink, `text-muted` ink-soft, `brand` cobalt, `brand-strong` cobalt-deep, `on-brand` white, `accent` pink, `on-accent` white, `hero` sky, `plinth-a/b/c` sand-soft / sky-soft / pink-wash, `notice` sand-soft, `focus` cobalt-deep, `scrim` ink at 45 %. `src/map/map.css` reads `--chumi-map-ink/paper/accent/on-accent`; `app.css` sets them from the role tokens on `:root`.

**Contrast, computed (AA needs 4.5 for text, 3 for large text and control outlines)**

| Pair | Ratio | Pair | Ratio |
|---|---|---|---|
| ink on paper / white / sky / sand | 13.9 / 15.0 / 9.4 / 9.1 | white on cobalt / cobalt-deep | 7.4 / 11.1 |
| ink-soft on paper / white / sky-soft / sky | 7.2 / 7.7 / 6.4 / 4.8 | white on pink / pink-deep | 4.6 / 6.5 |
| cobalt on paper / white / sky-soft / sky | 6.8 / 7.4 / 6.1 / 4.6 | pink-deep on paper / pink-wash | 6.0 / 5.6 |
| cobalt-deep on sky / sand / pink-soft | 6.9 / 6.7 / 5.7 | taupe on paper / sand-soft | 5.6 / 5.1 |
| error on white / paper | 6.5 / 6.1 | ok on white / paper | 5.3 / 4.9 |
| field border on white | 4.3 | **white on sky** | **1.6: forbidden** |

Rules from the table: no white lettering on sky or sand (the printed menu does it; a screen cannot). Headings on sky are cobalt-deep. Cobalt on sand (4.48) and pink on paper (4.28) only for text of 24 px or more; otherwise cobalt-deep and pink-deep. Muted text is ink-soft, never grey, and never on pink or sand.

**Type.** Packages, exact, self-hosted through CSS `@import` in `app.css` (CSS imports are not scanned by AR-01):
- `@fontsource-variable/fredoka@5.3.0` (weight axis; used at 600 and 700): display Latin, the rounded heavy lettering of the printed menu.
- `@fontsource/mitr@5.3.0`, files `thai-500.css` and `thai-600.css`: display Thai, rounded terminals, sits well beside Fredoka. It also supplies ฿.
- `@fontsource-variable/noto-sans-thai-looped@5.3.0` (weight axis; 400, 600, 700): body in both scripts; looped Thai is the readable form at small sizes.
- `--font-display: "Fredoka Variable", "Mitr", system-ui, sans-serif`; `--font-body: "Noto Sans Thai Looped Variable", system-ui, "Thonburi", "Leelawadee UI", sans-serif`. The coder confirms the family names and file names inside the installed packages.
- Scale (px / line-height): caption 12/1.5, small 14/1.55, body 16/1.6 (`:lang(th)` 1.75), h3 20/1.3, h2 `clamp(26px, 4.5vw, 40px)`/1.15, h1 `clamp(38px, 9.5vw, 68px)`/1.02, price 20 display 600. Thai headings get line-height 1.35. Sentence case. No monospace (the order number uses display type with `tabular-nums`).

**Shape and depth.** Radii: `sm` 8, `md` 14 (buttons, inputs), `lg` 20 (info card, rows), `xl` 28 (plinths, sheet top corners), `pill` 999. Nested shapes: inner radius = outer minus padding. Shadows exist for real layers only: `--shadow-layer` (sheet, drawer, dialog) `0 -8px 40px rgb(27 37 69 / .18)`, `--shadow-float` (info card over the map, toast, popover, sticky bars) `0 8px 24px rgb(27 37 69 / .14)`. Menu cards have no border and no shadow; the cup's contact shadow is a blurred ellipse element. Borders mark state only (selected, invalid, focus).
**Spacing.** 4 px base: 4, 8, 12, 16, 24, 32, 48, 72, 112. Container 1200 px; gutters 16 (under 640), 24 (640-1023), 40 (1024 and up). Section padding 72 phone, 112 desktop. Breakpoints: 640 and 1024.
**Easing.** `--ease-out: cubic-bezier(0.23,1,0.32,1)` (enter, exit), `--ease-in-out: cubic-bezier(0.77,0,0.175,1)` (moving on screen), `--ease-drawer: cubic-bezier(0.32,0.72,0,1)`, `--ease-pop: cubic-bezier(0.34,1.45,0.64,1)` (CSS-only overshoot, used in `map.css`). Never ease-in, never `transition: all`, never `scale(0)`.
**Durations.** `press` 140, `fast` 180, `base` 240, `layer-in` 420, `layer-out` 240, `reveal` 520, `flight` 480 ms.
**Springs** (in `src/app/motion.ts`, the one JS home of motion values; it repeats the four curves as arrays with a comment pointing at `app.css`): `snappy` {duration 0.35, bounce 0.15}, `pop` {0.4, 0.3}, `sheet` {0.5, 0.12}, `follow` {0.6, 0}.

## 2. Page map
DOM order: `app-root` > skip link > preview banner > header > `<main id="main">` holding the page wrapper (all sections) and the layer host > footer. While a layer is open the page wrapper and the footer are `inert` and `<html>` does not scroll (`overflow: hidden`, not `clip`, with `scrollbar-gutter: stable`); the banner and the header stay live. A layer's top edge is the header's bottom edge, measured when it opens and on resize, so the header is never covered. The layer host is inside `<main>` on purpose: several tests look inside `main`.

| # | Part | Phone 390 | Desktop 1280 | Reuses | Test ids |
|---|---|---|---|---|---|
| 0 | **Preview banner** (preview build only) | Slim sand strip at the very top, not sticky, 12 px ink text, Thai line and English line, no control | Same, one line each, centred | `PreviewBanner` in Layout.tsx | `preview-banner` |
| 1 | **Header**, sticky | 56 px: "Chumi" wordmark in display type (links to `/`), language pill, cart button with count badge, "more" button opening a small popover with Menu, Find us, Orders, Privacy | 72 px: wordmark, inline links (Menu, Find us, Orders), language pill, cart button. A hairline fades in after 8 px of scroll | Layout.tsx, `Go`, `StorageNotice` | `lang-switch`, `cart-link` (an `<a href="/cart">` named by `nav.cart`), `storage-notice` (a bar under the header row, inside the sticky block, so it shows above layers) |
| 2 | **Hero**, sky background | The only `h1`: the printed slogan in cobalt-deep, two lines. One sentence (`hero.lead`). Buttons: "See the menu" (scrolls) and "Find us". Below: sand ellipse with 3 cups (pearl lava milk 132 px wide in front, pink milk and matcha latte 104 px, turned -8 and +7 degrees), 5 small white stars (inline SVG, `aria-hidden`), a pause/play button for the loops | Two columns: text left, 5 cups on the sand ellipse right (adds assam milk tea and fruit tea), cups at most 170 px wide; height `min(640px, 80svh)` | `Picture` (so a failed image disappears), `images` | none (hero cups carry no test id and have `alt=""`) |
| 3 | **Menu** `data-section="menu"` | `h2` Menu, the two small notes, `OrderingOffNotice`. Category bar sticky under the header: scrollable row of 5 names, a cobalt pill marks the one in view. Per category: `h3` in display cobalt, then a 2-column grid (also at 320 px). Card = one link: a tinted rounded plinth (tint by category) with the cup standing on it and rising above its top edge, a contact shadow, then name, description, price in display cobalt ("From ฿70" for Craft Tea). No picture (Lychee Tea): the plinth holds one drawn sparkle, no `img`. Unorderable: a small text line. When the menu is not shown (final build with a draft menu): only the coming-soon notice, no category bar, no cards | Each category is a row: heading in a 3/12 left column, cards in a 3-column grid on the right, so a category with one drink looks deliberate. An item with several variants that each have a picture (Craft Tea) is one wide card showing its three cups with their labels and prices | MenuPage.tsx (`fromPrice`, `isOrderable`), `MenuComingSoon` | `menu-item-{id}`, `item-picture`, `item-unavailable`, `menu-coming-soon`, `ordering-off` |
| 4 | **Find us** `data-section="find-us"` | `h2`. With a location: the map edge to edge, height `min(56svh, 420px)`, then the info card pulled 24 px up over its lower edge. Without: the "coming soon" panel (section 5). Then weekly hours, phone, LINE. Unknown facts are rows with a sand "Coming soon" chip, not loose sentences | Map across the container, radius `xl`, height `min(60svh, 520px)`; the info card (360 px, `--shadow-float`) lies over the map's left side but is outside the map element in the DOM | FindUsPage.tsx (`OpenStateLine`, `HoursList`), `ShopMap` | `shop-map`, `gesture-hint`, `map-fallback`, `directions-link`, `open-state` |
| 5 | **Orders on this device** `data-section="orders"` | `h2`, rows (not boxes): order number as a link, time and total, state. Empty text, "kept" note | Same, two columns of rows | OrdersPage.tsx | none |
| 6 | **Privacy** `data-section="privacy"` | `h2`, all parts open (no accordion: tests need the text and the button visible), then the clear-data block | Headings in a left column, text right, measure at most 68 characters | PrivacyPage.tsx | `clear-data`, `clear-confirm` |
| 7 | **Footer**, cobalt-deep, white text | Wordmark, slogan, the four section links | Same in one row | new | none |
| L1 | **Drink builder** `data-layer="item"` | Sheet from the bottom edge up to the header. Stage (sky-soft, sand ellipse, the cup at 180 px high, swapped by the chosen style), `h2` name, description. Required groups are numbered like the printed menu (cobalt disc, white numeral). Variants: three picture cards. Single-choice groups: chips (sweetness in one row of five; tea and fruit 2 x 2 with the taste line). Toppings: rows with the extra price at the right. Every chip is a `<label>` around a real, visually hidden radio or checkbox. Sticky bar: quantity, price, Add | Centred dialog 960 px wide: stage left, choices right (scrolls), bar under the choices | ItemPage.tsx `Builder`, `Group`, `QtyInput` unchanged in logic | `item-picture`, `variant-{id}`, `option-{g}-{o}`, `qty`, `item-price`, `add-to-cart`, `item-unavailable`, `ordering-off` |
| L2 | **Cart** `data-layer="cart"` | Sheet. Rows: thumbnail, name (`h3`), choices, unit price, stepper, line total, remove. Sticky bar: subtotal and "Go to checkout" | Right drawer 440 px, under the header | CartPage.tsx | `cart-line-{n}`, `price-changed`, `accept-prices`, `cart-subtotal`, `qty` |
| L3 | **Checkout** `data-layer="checkout"` | Same container; content slides in from the right. One scrolling form in three numbered parts (how to get it, your details, payment) plus summary and stamps; sticky bar: total and the place button. Not a wizard: every field stays on screen | Same drawer, 480 px | CheckoutPage.tsx, `Field`, `DeliveryPoint`, `Stamps`, `place.ts` | `fulfilment-*`, `pay-*`, `field-*`, `error-*`, `privacy-link`, `open-pin-picker`, `location-only`, `use-my-location`, `check-point-link`, `pin-confirm`, `quote`, `total`, `place-order`, `stamps`, `use-reward`, `ordering-off` |
| L4 | **Order** `data-layer="order"` | Same container. Number, time, state, then a three-step line of the customer's own steps (saved here, text handed to LINE or copied, marked as sent by you); it never shows a step the shop would have to confirm. Then next step, payment, items, order text, close | Same drawer, 480 px | OrderPage.tsx, `PromptPayQr` (untouched) | `order-id`, `order-time`, `order-state`, `line-link`, `copy-text`, `copy-fallback`, `says-sent`, `close-order`, `qr`, `qr-save`, `qr-save-failed`, `qr-amount`, `qr-unavailable`, `order-text`, `order-text-translated` |
| L5 | **Pin picker** | Native `<dialog>`, full screen under 1024 px | Centred, `min(960px, 92vw)` x 86svh | `PinPicker`, restyled | `pin-picker`, `pin-confirm`, `pin-cancel`, `use-my-location` |
| - | **Not found** (unknown path) | Header, one `h1` (`notFound.heading`), a line, a link to the menu. No hero, no menu (a test requires that) | Same | NotFoundPage.tsx | none |
| - | **Boot failure** | Unchanged, in `index.html` | Same | - | `boot-failure` |

Also: `stamp-retry` belongs to the unbuilt fix round 2 and stays absent. Headings inside layers start at `h2` (the layer title) and go down from there. `findUs.beforeMap` and `map.overviewLabel` are no longer shown (the keys stay in the files). Extra hooks for the checker, outside TEST_IDS: `data-section`, `data-layer`, `data-state="location-soon"`, `data-settled` on the map area, `data-reveal`.

## 3. URL and state map
| Path | Opens | Title key |
|---|---|---|
| `/` | page top | `title.menu` |
| `/find-us`, `/orders`, `/privacy` | the page, scrolled to that section | `title.findUs`, `title.orders`, `title.privacy` |
| `/item/:id` | page + builder (unknown id: the layer says `item.notFound`) | `title.item` or `title.notFound` |
| `/cart`, `/checkout` | page + that layer | `title.cart`, `title.checkout` |
| `/order/:id` | page + order layer (unknown id: "not on this device") | `title.order` |
| anything else | the not-found view, address unchanged | `title.notFound` |

- **Router.** Still no router library and still nothing in `history.state`. `routeOf` returns the same route kinds; a new pure helper maps a route to `{ section }` or `{ layer }`. The app keeps, in memory only, the list of paths it pushed in this visit and the last non-layer path (the "base", `/` on a direct load of a layer).
- **Opening.** A link to a layer pushes its path. Cart to checkout pushes. Placing an order replaces `/checkout` with `/order/:id`, so Back never lands on a spent checkout. A section link pushes its path and scrolls there smoothly (instantly under reduced motion); a section link tapped while a layer is open closes the layer first.
- **Closing** (close button, scrim, Escape, drag down, successful add to cart): if this visit pushed the layer, go back in history as many steps as there are layer entries above the base (one `history.go(-n)`); on a direct load, `replaceState` to the base. The layer leaves at once; the later `popstate` is a no-op.
- **Back and forward.** One step each, as the browser does it: checkout back to cart, cart back to the page. The page under a layer never scrolls, so its position is kept. Scroll restoration stays `auto`; the app scrolls only on a push.
- **Direct load and reload.** A layer path renders the page at the top with the layer already open and not animated. A section path jumps to the section after the first layout (`scroll-margin-top` = header height; images carry width and height so nothing shifts). Reload gives the same layer or section; the checkout form lives in memory as today and survives closing and reopening the layer, not a reload.
- **Escape.** Closes the topmost thing only: popover, then pin picker (its own handler), then the layer.
- **Focus.** Open: focus moves to the layer title (`tabIndex=-1`, no ring). Tab moves through header and layer and wraps between them; everything else is inert. Close: focus returns to the element that opened it, or to the cart button if that element is gone, or to the `h1` on a direct load. A section link focuses that section's `h2` without a second scroll. An invalid checkout submit focuses the first invalid field inside the layer.
- **Title and h1.** `document.title` follows the table and the language. There is always exactly one `h1`: the hero slogan, or the not-found heading.
- **Language switch.** Changes text in place; keeps path, open layer, form, cart and scroll.
- **Scrolling by hand never changes the address.** The category bar is view state only and its buttons do not touch history.

## 4. Motion spec
Library: **`motion@14.14.0`** (motion.dev; `motion/react`, loaded through `LazyMotion` with the `m` components). One line why: it gives interruptible springs, exit animations, a shared-layout pill and drag with release velocity, each of which is easy to get subtly wrong by hand; the cost is roughly 30 to 45 kB gzipped, to be measured in stage 7. The coder checks the exported names in `node_modules/motion/dist/react.d.ts` before use. CSS transitions do press, hover and colour; CSS keyframes do the idle loops and everything in `src/map`. One `MotionConfig` reads `prefers-reduced-motion`; `app.css` has one reduced-motion block that removes transforms and loops and keeps opacity and colour at 150 ms or less.
Rules for all rows: movement uses transform and opacity only; colour may change for state; no layout property is animated; hover effects sit inside `@media (hover: hover) and (pointer: fine)`; nothing sets `pointer-events: none` on a control while it animates; an animation opened by keyboard uses the fade version; elements already on screen at load do not animate, the hero excepted (the owner asked for it).

| # | Animation | Trigger | Properties | Timing | Reduced motion | Why it exists |
|---|---|---|---|---|---|---|
| 1 | Press | pointer down on any button, chip, card | scale 0.97 | 140 ms ease-out, CSS | colour change only | feedback |
| 2 | Hero slogan, Baseline | first paint | each line rises from below a clipping edge, opacity | 520 ms ease-out, lines 0 and 90 ms apart | shown at once | first-visit moment; seen once |
| 3 | Hero cups, Rise and Pop | first paint | translateY 40 to 0, scale 0.94 to 1, opacity | spring `pop`, delays 0, 70, 120, 190, 240 ms | shown at once | same |
| 4 | Hero cups, Breathe and Drift | idle, while the hero is in view and the tab is visible | translateY up to 6 px, rotate up to 1.5 degrees | 5 to 7 s each, different per cup, ease-in-out, alternate | still | makes the photographs feel alive; pausable with the hero's button |
| 5 | Hero cups, pointer follow | pointer move over the hero, fine pointers only | translate up to 12 px, by depth | spring `follow` | none | decorative tracking. No device tilt: iOS would ask for a permission |
| 6 | Sparkles twinkle | idle, same conditions as 4 | opacity 0.5 to 1, scale 0.9 to 1.1 | 2.4 to 4 s, staggered | still | the printed menu's sparkles |
| 7 | Category pill | scroll into another category, or tap | one pill moves to the active name (shared layout) | spring `snappy` | jumps | shows where one is in the menu |
| 8 | Section reveal, Rise | a section or card row first crosses 15 % of the viewport, once | translateY 24 to 0, opacity | 520 ms ease-out; delays 0, 50, 90, 150, 190, 260 ms | opacity only, 150 ms | rhythm on a long page. The hidden start state is set by script after mount, so no script means no hidden content |
| 9 | Card hover | hover, fine pointers only | the cup lifts 8 px and tilts up to 6 degrees toward the pointer; contact shadow narrows and fades | spring `follow`; leaves in 180 ms | plinth tint only | invites the tap |
| 10 | Cup grows into the builder | tap or click on a card (not keyboard, not a direct load) | a fixed copy of the cup moves and scales from the card to the stage; the two real images are hidden meanwhile | 420 ms `--ease-in-out`; cancelled if the layer closes | none | shows that the sheet is that drink |
| 11 | Layer in and out | open and close | phone: sheet translateY 100 % to 0; desktop drawer translateX 100 % to 0; desktop builder scale 0.96 to 1 with opacity, centred; scrim opacity | in: spring `sheet` or 420 ms `--ease-drawer`; out 240 ms ease-out | opacity 150 ms | where the layer comes from and goes to |
| 12 | Drag to dismiss | drag on the sheet's handle or title bar, phones | follows the finger down; resists upward | closes at 0.11 px/ms downward after 24 px, or past 40 % of its height; otherwise springs back; pointer capture; extra fingers ignored | drag works, release fades | the direct way to close |
| 13 | Layer content, Pan | cart to checkout to order, and back | outgoing shifts 24 px and fades; incoming enters from the other side | out 160 ms, in 240 ms ease-out | crossfade | one flow in one container, with direction |
| 14 | Cup swap | variant change in the builder | old cup fades, new one pops from scale 0.94 | 160 ms fade, spring `pop` | instant swap | the drink being made is the picture shown |
| 15 | Chip chosen | select an option or variant | tint changes; the tick fades in from scale 0.8 | 160 ms ease, spring `snappy` | colour only | state |
| 16 | Price pop | `item-price`, `cart-subtotal`, `total` change | scale 1 to 1.12 to 1 on a wrapper around the output | spring `pop` | none | draws the eye to the new amount. The text is the exact final value at once; never a count-up; the output itself has no transition |
| 17 | Cup to cart | add to cart succeeded | a copy of the stage cup flies to the cart button on a shallow arc, scale 1 to 0.25; the sheet closes | 480 ms `--ease-in-out` | none | shows where the drink went |
| 18 | Badge bounce | cart count changes | scale 1 to 1.3 to 1 | spring `pop` | none | confirms the count |
| 19 | Added toast | after 17 | rises 16 px, opacity; `role="status"`; text and "Go to the cart" link; leaves after 4 s, stays while hovered or focused | 240 ms in, 160 ms out | fade | confirmation with a next step |
| 20 | Cart row removed | remove, or quantity 0 | row fades; rows below slide up | 160 ms; spring `snappy` | instant | no jump |
| 21 | Checkout parts | checkout first shown in this visit | Rise 12 px, opacity | 240 ms; delays 0, 40, 90, 130 ms | none | reads as three steps |
| 22 | Order step line | state advances | bar scaleX from the left; the reached dot pops | 480 ms `--ease-in-out`; spring `pop` | instant, colour only | state. No celebration: nothing has reached the shop yet |
| 23 | Map intro | map first 50 % in view | fly from zoom 14 to 16 on the shop, then the pin drops 40 px with a small overshoot and its shadow grows | 0.9 s Leaflet fly; 420 ms `--ease-pop`, CSS | opens at 16 with the pin; Leaflet's own animations stay off as today | orientation: the area, then the street |
| 24 | Gesture hint nudge | one-finger drag or plain wheel on the map | the chip scales to 1.06 and back and takes the accent tint; with a wheel it shows the Ctrl text for 1.6 s | 400 ms, at most once per 2 s | tint only | says why the map did not move |
| 25 | Picker pin | map moving and settled | the centre pin lifts 10 px while the map moves and drops when it stops | 140 ms up, 260 ms `--ease-pop` down | none | the centre is the answer |
| 26 | Popover | "more" button on phones | scale 0.95 to 1 and opacity, origin at the button | 160 ms in, 120 ms out | opacity | grows from its trigger |
| 27 | Location-soon pin | idle, in view | outline pin floats 6 px over its shadow | 4 s, alternate | still | makes the waiting state look meant |

Considered and left out, with the reason: a slogan marquee (repeats the `h1`, one more loop to pause); counting-up prices (ruling 5); confetti after placing an order (it would look like the shop has the order); any animation or cover on the QR (it must be scannable the moment it shows, and a test decodes it from the screen); a step-by-step checkout wizard (hides the total, adds taps); field shake on errors (the text and the border say it); animation on the quantity steppers and the language switch (used many times in a row); wipes with `clip-path` (not transform or opacity).

## 5. Map
**Real defects and gaps found**

| Where | What is wrong | Fix |
|---|---|---|
| `src/app/screens/FindUsPage.tsx:56,69-70`, `src/map/leaflet.ts:5-7,47`, `src/map/ShopMap.tsx:35-38` | With no location the preview draws all of Thailand with no pin. It reads as a bug and asks OpenStreetMap for tiles that show nothing | Remove the overview. No location means no Leaflet in any build; show the panel below |
| `src/contracts/map.ts:5`, `FindUsPage.tsx:70` | The gesture in use is `oneFinger`: a finger that lands on the map pans the map. This only works because the map is small and has gutters; a full-width map would trap the scroll. The two-finger mode exists (`leaflet.ts:40,43,50-51`, `map.css:8`) but is not used | The find-us section passes the literal `"twoFinger"` (the contracts file is frozen; see section 9 note A) |
| `src/map/leaflet.ts:43` | `scrollWheelZoom: false` and no wheel listener: Ctrl or Cmd + wheel, and a trackpad pinch, zoom the whole browser page instead of the map | Own wheel listener on the map area: with Ctrl or Cmd held, `preventDefault` and zoom about the pointer; a plain wheel scrolls the page and triggers motion row 24. Leaflet's option stays `false` (a test reads it). Remove the listener in `destroy` |
| `src/map/map.css:11-12` | 32 px side gutters and a 420 px cap make a small boxed map | Keep both for `oneFinger` (tests M-01, M-02). For `twoFinger`: no gutters; height from the page (`svh` units only, at most 60svh) |
| `src/map/ShopMap.tsx:17-22,37,41`, `FindUsPage.tsx:82-84` | Address, directions, hint and open state are loose text lines scattered above and below the map | One info card: address, open state (`open-state`), today's hours, the directions button (`directions-link`). `ShopMap` gets an optional `aside` slot rendered inside its info block, which stays outside the map element (CONTRACTS 10.5). The hint becomes a chip over the map's lower left corner, always visible in two-finger mode, keeping `gesture-hint`; an optional `wheelHint` text is added |
| `src/map/leaflet.ts:79-92`, `map.css:2,32-33` | A generic near-black teardrop that simply appears | Chumi pin: pink body, white ring, soft ground shadow, still inline SVG with the label. Drop animation as CSS on the inner element (Leaflet owns the outer transform) |
| `src/map/MapFrame.tsx:84-86`, `map.css:27-28` | Credits are a loose 44 px high underlined row | A small paper pill under the map's lower right corner, 12 px ink-soft text, still real links, 44 px hit area by padding |
| `src/map/MapFrame.tsx:35-45` | The map is built on mount. On one page that means tile requests on every route | The find-us section mounts `ShopMap` only when it comes within 600 px of the viewport (observer in `src/app`, so the test harness is untouched) |
| `src/map/ShopMap.tsx:8`, `leaflet.ts:46` | Opens at zoom 16 with no sense of the surroundings | Optional `intro` prop, off by default (the harness never sets it): start at 14, fly to 16 at 50 % visibility, drop the pin, then set `data-settled="true"` on the map area. Under reduced motion: open at 16 and settle at once |
| `src/map/PinPicker.tsx:97-118`, `map.css:36-49` | Plain white full screen, default buttons, a cross-hair | Tokens, display-type title, the Chumi pin as the centre mark (motion row 25), radius circle in cobalt, primary button in cobalt. Full screen under 1024 px (test M-06); centred dialog above |
| `src/map/leaflet.ts:54` | No high-density tiles: the map is soft on phone screens | Not fixed. `detectRetina` quadruples tile requests, shrinks labels and breaks the tile-count test. Recorded only |

Checked and found sound: tile failure and retry (`leaflet.ts:53-61`, `ShopMap.tsx:26-31`); resize after the section appears (`leaflet.ts:42,63-64` observe the container); stacking (`map.css:5` isolates Leaflet's z-indexes under the sticky header); keyboard (`MapFrame.tsx:66-73`). One rule keeps them sound: never put a scale transform on an ancestor of the map. The map area is revealed with opacity only.

**(a) With a location (the main design; arrives when the owner sends coordinates and address).** As in section 2 row 4 and motion row 23. Zoom buttons stay top right at 44 px. The directions button is the primary button of the card. If tiles fail: the existing fallback, restyled as a notice with the retry button; address and directions remain.
**(b) Without a location (temporary).** A sky-soft panel with the sand ellipse, an outlined Chumi pin floating over its shadow, the text `findUs.locationSoon` as a heading-sized line and `findUs.locationSoonDetail` under it. No map picture, no fake streets, no tiles, no `shop-map` id; marked `data-state="location-soon"`. Same in preview, test and final. **CONTRACTS 3.3 today says the preview shows a Thailand overview; the lead should replace that sentence (and 0.8 j, 0.11 a) with "no map without a location in any build".** The preview still takes pickup orders with the placeholder address, unchanged.
**(c) Scroll is never trapped.** Two-finger mode on the page map: one finger and the plain wheel always scroll the page; two fingers, pinch, mouse drag, the buttons, the keyboard and Ctrl or Cmd + wheel move the map.
**(d) Pin picker.** Same pin, same tokens, same credits pill; gestures stay one-finger there (nothing to scroll).

## 6. Dependencies, files, build order
**Add** (exact versions, `npm install --save-exact --ignore-scripts`): `motion@14.14.0`, `@fontsource-variable/fredoka@5.3.0`, `@fontsource/mitr@5.3.0`, `@fontsource-variable/noto-sans-thai-looped@5.3.0`. No other package, no icon library: the dozen icons are inline SVG from one hand-drawn set (1.75 px stroke, round caps) in `src/app/icons.tsx`.
**Create in `src/app`:** `motion.ts` (springs, curves, reduced-motion and pause state), `route.ts` (route to section or layer, base path, close logic), `Page.tsx`, `Header.tsx`, `Footer.tsx`, `Layer.tsx` (container, scrim, focus, Escape, inert, scroll lock, drag), `Toast.tsx`, `Flight.tsx` (the two cup flights), `Reveal.tsx`, `icons.tsx`, `brand.ts` (the printed slogan as a constant, rendered with `lang="en"`), `sections/Hero.tsx`, `sections/Menu.tsx`, `sections/CategoryBar.tsx`, `sections/FindUs.tsx`, `sections/LocationSoon.tsx`, `sections/Orders.tsx`, `sections/Privacy.tsx`, `layers/ItemLayer.tsx`, `layers/CartLayer.tsx`, `layers/CheckoutLayer.tsx`, `layers/OrderLayer.tsx`, `layers/OrderSteps.tsx`.
**Rewrite:** `src/app/app.css`, `App.tsx`, `router.ts`, `Layout.tsx` (or fold into Page and Header), `ui.tsx`, `Field.tsx`, `Lines.tsx`, `Picture.tsx` (width, height, lazy loading), `Stamps.tsx`, `DeliveryPoint.tsx`, `context.ts` (adds `closeLayer`), every file in `src/app/screens/` (moved into sections and layers, then the folder is deleted), `src/map/map.css`, `ShopMap.tsx`, `MapFrame.tsx`, `leaflet.ts`, `PinPicker.tsx` (markup and classes only), `index.html` (`theme-color`, nothing else), both strings files (new keys only).
**New string keys** (Thai drafted by the coder; drafts are flagged as before, by listing them for the lead's note in DECISIONS.md, since the files hold no draft marker): `hero.lead`, `hero.cta`, `nav.more`, `layer.close`, `menu.categories`, `findUs.locationSoonDetail`, `findUs.today`, `map.wheelHint`, `order.step.saved`, `order.step.handoff`, `order.step.sent`, `motion.pause`, `motion.play`. Nothing may be added under `status.state.`, `checkout.error.`, `checkout.off.` or `item.error.`. `hero.lead` is one plain descriptive sentence (kinds of tea, sweetness and toppings to choose). It must not contain the name of any menu item ("Craft Tea" is one; a test forbids item names while the menu is a draft), a price, or a call to order, because it is also shown while ordering is off.
**Must not change:** `src/core`, `src/order`, `src/payments`, `src/handoff`, `src/loyalty`, `src/contracts`, `src/content/menu.json`, `shop.json`, `images.ts`, `content.ts`; in `src/app`: `device.ts`, `place.ts`, `orderEvents.ts`, `location.ts`, `format.ts`, `boot.ts`, `main.tsx` (unit and build tests import or patch them); `src/map/directions.ts`; `tests/**`, `scripts/**`, `public/img/**`, the boot-failure block of `index.html`. The pricing, cart, order, QR and LINE calls inside the moved screens are carried over line for line.
**Build order (the app works after every stage; run typecheck, lint and `npm run build:preview` at each):**
1. Packages, fonts, tokens, base styles, the class constants in `ui.tsx`. The old eight pages now wear the new skin.
2. One page: `route.ts`, `Page.tsx`, header, the four sections made from the old screens, a plain `Layer` (no motion) around the old item, cart, checkout and order content; history, focus, title, inert, scroll lock, not-found view. Walk all ten test routes by hand in both languages.
3. Section design: header and popover, hero, category bar, menu cards, orders, privacy, footer.
4. Layer design: builder, cart, checkout, order with its step line, toast.
5. Map: `ShopMap` slots and two-finger look, wheel listener, lazy mount, intro, pin, location-soon panel, pin picker. Run `tests/e2e/map.spec.ts` unedited; it is expected to stay green.
6. Motion: presets, press and hover, reveals, hero, layer springs and drag, the two flights, pops, pause button; then the reduced-motion pass.
7. Craft pass with both skills: 320 px, 200 % zoom, keyboard only, VoiceOver once through an order, contrast, screenshots at 390 and 1280 in both languages, slow-motion review of each animation. Report bundle size before and after.

## 7. Tests expected to break (for the checker)
| File | What breaks | Why |
|---|---|---|
| `tests/unit/architecture/imports.test.ts` | AR-01 for `app` | `motion/react` is not in the app's allowed packages. Fonts are imported from CSS and are not seen |
| `tests/e2e/motion.spec.ts` | all of V-01 and V-02 | They encode CONTRACTS 11.6: no keyframes, 250 ms, no transition at all under reduced motion. Keep the idea of the price test: the `item-price` element has no transition and holds the final text within 250 ms |
| `tests/e2e/states.spec.ts` E-06 | "one-finger drag moves the map", the four "page scrolls from beside the map" cases | Two-finger mode and no gutters. All E-06 cases should also wait for `data-settled="true"` before reading the view |
| `tests/e2e/preview.spec.ts` E-10 | "preview: an overview of Thailand" | The overview is removed; assert the location-soon panel, no Leaflet, no tiles |
| `tests/e2e/preview.spec.ts` G-06 | Lychee Tea: `absent("item-picture")` on its item route | The menu cards behind the layer have that id; scope to `[data-layer="item"]` |
| any spec using `absent()` or `toHaveCount` for an id that now also exists on the page behind a layer (`item-unavailable`, `ordering-off`, `menu-coming-soon`) | possible | Scope to `[data-layer]` or `[data-section]`. `see()` takes the first match, which is the page copy: fine for reading, wrong for clicking |
| `tests/e2e/journeys.spec.ts`, `live-price.spec.ts` | probably none | After a successful add the builder closes and the address returns to the base; the specs then tap `cart-link` or load a new address, which still works |
| `tests/e2e/map.spec.ts` | none expected | One-finger look, hint id, sizes, attribution and unmount behaviour are kept; the intro is opt-in. A break here is a coder fault |
| `tests/e2e/language.spec.ts`, `final-build.spec.ts`, E-15, B-09, B-10, IM-03, E-16, E-20 | none expected | One `h1`, banner on every route, no price or drink name in a final build with a draft menu, every `img` with `alt=""`, unknown path without the menu: all kept by design. They are the first to run after stage 2 |
Unit tests other than AR-01 must stay at 3,018 green; a failure there means logic was touched.

## 8. Acceptance checklist
- [ ] Every path of section 3 loads directly with status 200, shows `lang-switch` and `cart-link`, and has exactly one `h1`.
- [ ] At 390 x 844 the banner, header, slogan, both hero buttons and the tops of the cups are visible without scrolling; `document.documentElement.scrollWidth` is at most the viewport width at 320, 390, 768 and 1280, on every path, with and without a layer, in both languages, and at 200 % zoom on 1280.
- [ ] At 320 px the menu shows two cards per row and no text is cut off.
- [ ] Tapping a drink opens the builder over the page; the address is `/item/:id`; the page behind has not scrolled; Back closes it and focus is on that card again.
- [ ] Escape, the scrim, the close button and a downward flick on the handle each close a layer; closing a directly loaded layer leaves the address at `/` and Back leaves the site.
- [ ] With a layer open, Tab reaches only the header and the layer; `lang-switch` and `cart-link` respond to a real click.
- [ ] `item-price`, `cart-subtotal` and `total` show the exact final text within 250 ms of a change and never an intermediate number; their own elements have no transition or animation.
- [ ] After "Add to cart": the builder closes, the badge shows the new count, a status message appears, and `cart-link` opens the cart with that line. A failed add leaves the builder open with the error.
- [ ] Checkout shows all its fields on one screen and places an order with pickup and cash in the preview build; the address becomes `/order/CM-...`; Back from there does not show a checkout form holding the old cart.
- [ ] The order layer shows only the customer's own steps; no text or picture says the shop received, accepted or made the order.
- [ ] The QR, when shown, is fully drawn in its first frame and decodes from a screenshot taken at once.
- [ ] With `prefers-reduced-motion: reduce`: no element changes position, scale or rotation on any path or during a full order; no loop runs; Leaflet inertia, zoom and fade are off; every feature still works.
- [ ] Without reduced motion: no `transition-property: all`; no animated width, height, top, left or margin; hover lift and tilt are absent in a touch context; the pause button stops the hero and location-soon loops.
- [ ] Find us without a location (today's data): the location-soon panel, zero elements matching `.leaflet-container`, zero tile requests, no directions link, in the preview and the final build.
- [ ] Find us with a location (fixture): map edge to edge on a phone, pin visible, info card with address, open state, hours and a directions link to the right Google Maps address; a one-finger drag and a plain wheel on the map scroll the page; two fingers, pinch and Ctrl + wheel move the map; the hint chip is visible.
- [ ] On a route other than `/find-us`, no tile is requested until the find-us section is near the viewport.
- [ ] The pin picker is full screen at 390 px, traps focus, closes on Escape and returns the map centre, as before.
- [ ] No request leaves for a font host: all fonts come from the site's own `/assets`; the only third-party requests are map tiles and links the customer taps.
- [ ] No visible or spoken text is missing from either strings file; English mode shows no Thai outside the marked exceptions; none of the words listed in section 0 item 4 appear.
- [ ] Final build with the draft menu: "menu coming soon", no price, no drink name, no `preview-banner` bytes in `dist/`. Preview build: the banner on every path, also with a layer open.
- [ ] Every control is at least 44 x 44 px on touch; every colour pair in use is in the contrast table; focus is always visible; no emoji used as an icon; no shadow on anything that is not a layer.
- [ ] By file comparison with the state before the work, no file under "must not change" differs; unit tests are 3,018 green apart from AR-01 `app`.
- [ ] Screenshots at 390 and 1280, Thai and English, of: top of page, menu, builder, cart, checkout, order, find-us in both states, pin picker.

## 9. Open questions for the owner (the default is what gets built)
- **Q1 Slogan in Thai.** The menu prints "Bubble Up Your Happiness" in English only. Default: shown as printed, in both languages, as brand lettering; no Thai slogan is invented, which is why it sits in `src/app/brand.ts` and not in the strings files (the checker should know this is deliberate). The sentence under it exists in both languages.
- **Q2 Bigger drink photos.** The cutouts are about 200 x 330 px. Default: a cluster of small cups in the hero. With the original photo files the hero can carry one large drink, as the reference site does.
- **Q3 The dachshund logo.** Default: a "Chumi" wordmark in type. If the owner sends the logo file it replaces the wordmark in the header and footer and can go on the map pin.
- **Q4 Shop location.** Promised by the owner. When it arrives the lead records it in DECISIONS.md (CONTRACTS 0.9 b) and puts `location` and `address` into `shop.json`; state (a) then appears with no code change.
- **Q5 Footer.** Default: no social links, phone, LINE or copyright line until the owner supplies them.

**Notes for the lead (contract text that this plan overtakes):** (A) CONTRACTS 10.2 and D-6 make one finger the default map gesture, and ruling 8c speaks of an "existing" two-finger and Ctrl-wheel gesture: the two-finger mode exists but is switched off, and Ctrl-wheel does not exist. The plan switches the page map to two fingers and adds Ctrl-wheel; `MAP_GESTURE` in the frozen contracts file is left as it is and simply no longer used by the app. (B) To edit: 3.3 with 0.8 j and 0.11 a (overview removed), 10.2 (gutters only in one-finger mode), 10.3 (picker centred on desktop), 11.6 (replaced), 12.2 (app may import `motion`), 12.3 (paths open layers and sections). (C) Fix round 2 (CONTRACTS 0.14) is untouched by this plan; texts it would change keep today's wording.
