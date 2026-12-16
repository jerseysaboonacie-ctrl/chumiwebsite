import { AnimatePresence, m, useIsPresent, useSpring } from "motion/react";
import type { HTMLMotionProps } from "motion/react";
import { createContext, use, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { JSX, PointerEvent as ReactPointerEvent, ReactNode } from "react";
import { AppContext, useApp } from "./context.ts";
import type { AppState } from "./context.ts";
import { CloseIcon } from "./icons.tsx";
import { byKeyboard, EASE_DRAWER, EASE_OUT, isStill, OWN_CLOCK, S, SPRING } from "./motion.ts";

/** How a sheet that was dragged a little comes back when it is let go. */
const BACK = { stiffness: 420, damping: 38 } as const;
import type { LayerKind } from "./route.ts";

interface Grip { readonly onPointerDown: (e: ReactPointerEvent<HTMLElement>) => void; readonly onPointerMove: (e: ReactPointerEvent<HTMLElement>) => void;
  readonly onPointerUp: (e: ReactPointerEvent<HTMLElement>) => void; readonly onPointerCancel: (e: ReactPointerEvent<HTMLElement>) => void }
interface LayerParts { readonly titleId: string; readonly close: () => void; readonly grip: Grip | null }
const LayerContext = createContext<LayerParts | null>(null);

/** The order of the flow: going on comes in from the right, going back from the left (PLAN-UI 4 row 13). */
const ORDER: Readonly<Record<LayerKind, number>> = { item: 0, cart: 1, checkout: 2 };
const PAN_PX = 24;
// Drag to dismiss (row 12): a flick down, or more than 40 % of the way.
const FLICK_PX_PER_MS = 0.11, FLICK_AFTER_PX = 24, FAR = 0.4, DRAG_STARTS_PX = 6;
type Shape = "sheet" | "drawer" | "dialog";

const out = { duration: S.layerOut, ease: EASE_OUT } as const;
type Moves = Pick<HTMLMotionProps<"div">, "initial" | "animate" | "exit">;
const fade: Moves = { initial: { opacity: 0 }, animate: { opacity: 1, transition: { duration: S.tint } }, exit: { opacity: 0, transition: { duration: S.tint } } };
/** Where each shape comes from and goes to. Pixels, not per cent: a dragged sheet leaves from where the finger let it go. */
const moves = (shape: Shape): Moves => {
  const far = shape === "sheet" ? window.innerHeight : 560;
  if (shape === "sheet") return { initial: { y: far }, animate: { y: 0, transition: SPRING.sheet }, exit: { y: far, transition: out } };
  if (shape === "drawer") return { initial: { x: far }, animate: { x: 0, transition: { duration: S.layerIn, ease: EASE_DRAWER } }, exit: { x: far, transition: out } };
  return { initial: { opacity: 0, scale: 0.96 }, animate: { opacity: 1, scale: 1, transition: SPRING.sheet }, exit: { opacity: 0, scale: 0.96, transition: out } };
};
const pan = {
  enter: (dir: number) => ({ opacity: 0, x: dir * PAN_PX }),
  centre: { opacity: 1, x: 0, transition: { duration: S.base, ease: EASE_OUT } },
  exit: (dir: number) => ({ opacity: 0, x: -dir * PAN_PX, transition: { duration: 0.16, ease: EASE_OUT } }),
};

/** A content that is leaving keeps what it last showed: the cart is already empty while the spent checkout fades. */
function Kept({ children }: { readonly children: ReactNode }): JSX.Element {
  const live = useApp(), present = useIsPresent();
  const [kept, setKept] = useState<AppState>(live);
  if (present && kept !== live) setKept(live);
  return <AppContext value={present ? live : kept}>{children}</AppContext>;
}

/**
 * The container of the builder, the cart, the checkout and an order, over the page (CONTRACTS 0.15 a).
 * Its top edge is the header's bottom edge, so the header with the language switch and the cart stays in reach.
 */
export function LayerHost({ kind, shape, pane, children }: { readonly kind: LayerKind; readonly shape: Shape; /** Changes when another content takes the layer. */ readonly pane: string; readonly children: ReactNode }): JSX.Element {
  const { closeLayer } = useApp();
  const present = useIsPresent();
  const host = useRef<HTMLDivElement | null>(null), panel = useRef<HTMLDivElement | null>(null);
  const titleId = useId();
  const [how] = useState(() => (byKeyboard() ? fade : moves(shape)));
  const [seen, setSeen] = useState({ kind, dir: 1 });
  if (seen.kind !== kind) setSeen({ kind, dir: ORDER[kind] >= ORDER[seen.kind] ? 1 : -1 });
  // The sheet under the finger. Its coming and going is the wrapper's, so that the two never fight over one value.
  const y = useSpring(0, BACK);
  const drag = useRef<{ id: number; from: number; last: number; at: number; speed: number; on: boolean } | null>(null);

  useLayoutEffect(() => {
    const e = host.current, header = document.querySelector<HTMLElement>("[data-header]");
    if (!e || !header) return;
    const place = (): void => { e.style.setProperty("--layer-top", `${Math.max(0, Math.round(header.getBoundingClientRect().bottom))}px`); };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(header);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, { passive: true });
    return () => { watch.disconnect(); window.removeEventListener("resize", place); window.removeEventListener("scroll", place); };
  }, []);
  useEffect(() => {
    if (!present) return; // already leaving: a second Escape must not go back once more
    // After the header's popover and the pin picker, which take the key first (PLAN-UI 3).
    const key = (e: KeyboardEvent): void => {
      if (e.key !== "Escape" || e.defaultPrevented || document.querySelector("dialog[open]")) return;
      e.preventDefault();
      closeLayer();
    };
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("keydown", key); };
  });

  const close = (): void => { if (present) closeLayer(); };
  const release = (e: ReactPointerEvent<HTMLElement>, dismiss: boolean): void => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    drag.current = null;
    if (!d.on) return;
    const by = e.clientY - d.from, height = panel.current?.offsetHeight ?? window.innerHeight;
    if (dismiss && ((by > FLICK_AFTER_PX && d.speed > FLICK_PX_PER_MS) || by > height * FAR)) close();
    else if (isStill()) y.jump(0);
    else y.set(0);
  };
  const grip: Grip | null = shape !== "sheet" ? null : {
    onPointerDown: (e) => {
      // One finger only; a press on the close button is a press on the close button.
      if (drag.current || !e.isPrimary || (e.target instanceof Element && e.target.closest("button, a, input"))) return;
      drag.current = { id: e.pointerId, from: e.clientY, last: e.clientY, at: e.timeStamp, speed: 0, on: false };
    },
    onPointerMove: (e) => {
      const d = drag.current;
      if (!d || e.pointerId !== d.id) return;
      const by = e.clientY - d.from;
      if (!d.on) {
        if (Math.abs(by) < DRAG_STARTS_PX) return;
        d.on = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      const dt = e.timeStamp - d.at;
      if (dt > 0) d.speed = (e.clientY - d.last) / dt;
      d.last = e.clientY;
      d.at = e.timeStamp;
      // Down follows the finger; up resists.
      y.jump(by >= 0 ? by : -Math.sqrt(-by) * 2);
    },
    onPointerUp: (e) => { release(e, true); },
    onPointerCancel: (e) => { release(e, false); },
  };

  return (
    <div ref={host} className="layer-host" data-layer-host="" data-leaving={present ? undefined : ""}>
      <m.div className="layer-scrim" aria-hidden="true" onClick={close} initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: S.base } }} exit={{ opacity: 0, transition: out }} {...OWN_CLOCK} />
      <m.div className="layer-slide" {...how} {...OWN_CLOCK}>
        <m.div ref={panel} className="layer" role="dialog" aria-labelledby={titleId} data-layer={kind} data-shape={shape} style={shape === "sheet" ? { y } : undefined}>
          <LayerContext value={{ titleId, close, grip }}>
            <AnimatePresence mode="wait" initial={false} custom={seen.dir}>
              <m.div key={pane} className="layer-pan" custom={seen.dir} variants={pan} initial="enter" animate="centre" exit="exit" {...OWN_CLOCK}>
                <Kept>{children}</Kept>
              </m.div>
            </AnimatePresence>
          </LayerContext>
        </m.div>
      </m.div>
    </div>
  );
}

/** What every layer is made of: its title with the close button, the part that scrolls, and a bar that stays at the bottom. */
export function LayerFrame({ title, bar, children }: { readonly title: string; readonly bar?: ReactNode; readonly children: ReactNode }): JSX.Element {
  const { t } = useApp();
  const parts = use(LayerContext);
  if (!parts) throw new Error("app: a layer frame outside a layer");
  const present = useIsPresent();
  const heading = useRef<HTMLHeadingElement | null>(null);
  // The title takes the focus when the layer, or another content of it, opens.
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);
  return (
    <div className="layer-pane" inert={!present}>
      <div className="layer-head" {...parts.grip}>
        <span className="layer-handle" aria-hidden="true" />
        <h2 ref={heading} id={present ? parts.titleId : undefined} tabIndex={-1} className="layer-title">{title}</h2>
        <button type="button" className="btn-icon" aria-label={t("layer.close")} onClick={parts.close}><CloseIcon /></button>
      </div>
      <div className="layer-body">{children}</div>
      {bar !== undefined && bar !== null && bar !== false && <div className="layer-bar">{bar}</div>}
    </div>
  );
}
