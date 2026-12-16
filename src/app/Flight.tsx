import { useLayoutEffect, useRef, useSyncExternalStore } from "react";
import type { JSX } from "react";
import { TEST_IDS } from "../contracts/index.ts";
import { useApp } from "./context.ts";
import { boxOf } from "./fx.ts";
import type { Box } from "./fx.ts";
import { CSS_EASE, S } from "./motion.ts";
import { pictureUrl } from "./Picture.tsx";

const TRIES = 12;
const CART_SCALE = 0.25;

/** Where an element will rest, whatever transform its layer is under at this moment: the sheet is still sliding in when the cup sets out. */
function restBox(e: HTMLElement): Box | null {
  const host = e.closest<HTMLElement>("[data-layer-host]");
  if (!host) return null;
  let x = 0, y = 0;
  for (let at: HTMLElement | null = e; at && at !== host; at = at.offsetParent instanceof HTMLElement ? at.offsetParent : null) { x += at.offsetLeft; y += at.offsetTop; }
  const r = host.getBoundingClientRect();
  return { x: r.x + x, y: r.y + y, width: e.offsetWidth, height: e.offsetHeight };
}

/**
 * The two cup flights (PLAN-UI 4, rows 10 and 17): a copy of the picture goes from the card to the builder's stage, or from the stage to the cart button.
 * A decoration only: the real pictures are where they belong before and after, and nothing waits for the flight.
 * The browser's own animations, on transforms and opacity: across the screen on one element and up or down on the one inside it, so that
 * two different curves bend the path a little, like a throw.
 */
export function Flight(): JSX.Element | null {
  const { fx } = useApp();
  const { flight } = useSyncExternalStore(fx.subscribe, fx.state);
  const across = useRef<HTMLDivElement | null>(null), up = useRef<HTMLImageElement | null>(null);

  useLayoutEffect(() => {
    const outer = across.current, inner = up.current;
    if (!flight || !outer || !inner) return;
    let frame = 0, timer = 0, hidden: HTMLElement | null = null, over = false;
    const playing: Animation[] = [];
    const end = (): void => { if (over) return; over = true; window.clearTimeout(timer); if (hidden) hidden.style.visibility = ""; fx.landed(flight.id); };
    const { from } = flight;
    const fly = (to: Box, scale: number, seconds: number, toCart: boolean): void => {
      const dx = to.x + to.width / 2 - (from.x + from.width / 2), dy = to.y + to.height / 2 - (from.y + from.height / 2), duration = seconds * 1000;
      outer.style.visibility = "visible";
      playing.push(outer.animate([{ transform: "translateX(0)" }, { transform: `translateX(${dx}px)` }], { duration, easing: CSS_EASE.inOut, fill: "forwards" }));
      playing.push(inner.animate(
        [{ transform: "translateY(0) scale(1)", opacity: 1 }, { opacity: 1, offset: 0.7 }, { transform: `translateY(${dy}px) scale(${scale})`, opacity: toCart ? 0.4 : 1 }],
        { duration, easing: toCart ? CSS_EASE.out : CSS_EASE.inOut, fill: "forwards" },
      ));
      // By the clock as well: the landing never hangs on an animation that the browser dropped.
      timer = window.setTimeout(end, duration + 60);
      void playing[0]?.finished.then(end, () => undefined);
    };
    if (flight.to === "cart") {
      const cart = document.querySelector(`[data-testid="${TEST_IDS.cartLink}"]`);
      if (cart) fly(boxOf(cart), CART_SCALE, S.flight, true); else end();
    } else {
      // The stage is in the layer, which React is putting on the page at this very moment.
      const seek = (left: number): void => {
        const target = document.querySelector<HTMLElement>("[data-layer] [data-flight-stage]"), to = target ? restBox(target) : null;
        if (target && to && to.width > 0) {
          hidden = target;
          target.style.visibility = "hidden";
          fly(to, to.height / from.height, S.layerIn, false);
        } else if (left > 0) frame = window.requestAnimationFrame(() => { seek(left - 1); });
        else end();
      };
      seek(TRIES);
    }
    return () => { over = true; window.cancelAnimationFrame(frame); window.clearTimeout(timer); for (const a of playing) a.cancel(); if (hidden) hidden.style.visibility = ""; };
  }, [flight, fx]);

  if (!flight) return null;
  const { from } = flight;
  return (
    <div ref={across} key={flight.id} className="flight" style={{ left: from.x, top: from.y, width: from.width, height: from.height, visibility: "hidden" }}>
      <img ref={up} src={pictureUrl(flight.file)} alt="" width={from.width} height={from.height} />
    </div>
  );
}
