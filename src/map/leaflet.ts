import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { LatLng, MapTileConfig } from "../contracts/index.ts";

const FAIL_AFTER_MS = 8000;
const FAIL_AFTER_ERRORS = 4;
/** The intro opens two levels out and flies in (PLAN-UI 5). */
const INTRO_OUT = 2;
const INTRO_SECONDS = 0.9;
/** Wheel distance for one zoom level, and the least time between two levels: a trackpad pinch sends many small steps. */
const WHEEL_PER_LEVEL = 60;
const WHEEL_GAP_MS = 160;
const NUDGE_GAP_MS = 2000;

export const prefersReducedMotion = (): boolean => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export interface StillPicture { readonly url: string; readonly zoom: number; readonly width: number; readonly height: number }
export interface MapOptions {
  readonly tiles: Pick<MapTileConfig, "urlTemplate" | "minZoom" | "maxZoom">;
  readonly gesture: "oneFinger" | "twoFinger";
  readonly start: LatLng;
  readonly zoom: number;
  /** The centre is the answer (PinPicker), so a double tap keeps it. */
  readonly keepCentre: boolean;
  /** Opens further out and flies to `zoom` when half of the map is in view. Never with reduced motion. */
  readonly intro: boolean;
  /** A saved picture of the area under the live tiles, centred on `start` (CONTRACTS 0.18 c). */
  readonly still?: StillPicture;
  readonly onTilesFailed: () => void;
  /** The map is where it will stay: at once, or after the intro. */
  readonly onSettled: () => void;
  /** A gesture that this map leaves to the page: one finger, or a wheel without Ctrl or Cmd. At most once in two seconds. */
  readonly onLeftToPage: (by: "touch" | "wheel") => void;
}
export interface LiveMap { readonly map: L.Map; readonly destroy: () => void }

interface TouchZoomParts { _animRequest?: number; _zooming?: boolean; _onTouchMove: L.DomEvent.EventHandlerFn; _onTouchEnd: L.DomEvent.EventHandlerFn }
/** Leaflet's remove() does not end a zoom in progress, which would then run on a removed map. */
function endZoom(map: L.Map): void {
  (map as unknown as { _animatingZoom: boolean })._animatingZoom = false;
  const z = map.touchZoom as unknown as TouchZoomParts | undefined;
  if (!z) return;
  L.DomEvent.off(document as unknown as HTMLElement, "touchmove", z._onTouchMove, z);
  L.DomEvent.off(document as unknown as HTMLElement, "touchend touchcancel", z._onTouchEnd, z);
  if (z._animRequest !== undefined) L.Util.cancelAnimFrame(z._animRequest);
  z._zooming = false;
}

export function createMap(container: HTMLElement, o: MapOptions): LiveMap {
  const still = prefersReducedMotion();
  const { urlTemplate, minZoom, maxZoom } = o.tiles;
  const two = o.gesture === "twoFinger";
  const map = L.map(container, {
    minZoom, maxZoom, attributionControl: false, zoomControl: false, keyboard: false, boxZoom: false, trackResize: false,
    scrollWheelZoom: false, dragging: !two, touchZoom: true, tapHold: false, bounceAtZoomLimits: false,
    doubleClickZoom: o.keepCentre ? "center" : true, inertia: !still, zoomAnimation: !still, fadeAnimation: !still, markerZoomAnimation: !still,
  });
  const fit = (z: number): number => Math.min(Math.max(z, minZoom), maxZoom);
  const zoom = fit(o.zoom), from = fit(o.zoom - INTRO_OUT), intro = o.intro && !still && from < zoom;
  map.setView([o.start.lat, o.start.lng], intro ? from : zoom, { animate: false });

  // Two fingers: only a mouse drags. Runs before Leaflet sees the press.
  const press = (e: PointerEvent): void => { if (e.pointerType === "mouse") map.dragging.enable(); else map.dragging.disable(); };
  if (two) container.addEventListener("pointerdown", press, true);

  // What the map leaves to the page is said to the frame, which shows why the map did not move.
  let told = -NUDGE_GAP_MS;
  const leave = (by: "touch" | "wheel", at: number): void => { if (at - told >= NUDGE_GAP_MS) { told = at; o.onLeftToPage(by); } };
  const finger = (e: TouchEvent): void => { if (e.touches.length === 1) leave("touch", e.timeStamp); };
  if (two) container.addEventListener("touchmove", finger, { passive: true });
  // Leaflet's own wheel zoom stays off, so that a plain wheel scrolls the page. With Ctrl or Cmd, and for a trackpad pinch
  // (which arrives as a wheel with Ctrl), the map zooms about the pointer instead of the browser zooming the whole page.
  let turned = 0, stepped = 0;
  const wheel = (e: WheelEvent): void => {
    if (!e.ctrlKey && !e.metaKey) { leave("wheel", e.timeStamp); return; }
    e.preventDefault();
    turned += e.deltaMode === 1 ? e.deltaY * 20 : e.deltaY;
    if (Math.abs(turned) < WHEEL_PER_LEVEL || e.timeStamp - stepped < WHEEL_GAP_MS) return;
    const to = fit(map.getZoom() + (turned < 0 ? 1 : -1));
    turned = 0;
    stepped = e.timeStamp;
    if (to !== map.getZoom()) map.setZoomAround(map.mouseEventToContainerPoint(e), to, { animate: !still });
  };
  container.addEventListener("wheel", wheel, { passive: false });

  if (o.still) {
    const { url, zoom: sz, width, height } = o.still;
    map.createPane("chumiStill").style.zIndex = "150";
    const c = map.project([o.start.lat, o.start.lng], sz);
    const bounds = L.latLngBounds(map.unproject(c.add([-width / 2, height / 2]), sz), map.unproject(c.add([width / 2, -height / 2]), sz));
    L.imageOverlay(url, bounds, { pane: "chumiStill", interactive: false, alt: "" }).addTo(map);
  }

  let loaded = false, errors = 0, over = false, started = false, timer: number | undefined;
  const layer = L.tileLayer(urlTemplate, { minZoom, maxZoom, referrerPolicy: "strict-origin-when-cross-origin" });
  const visible = (): boolean => document.visibilityState === "visible";
  const stop = (): void => { over = true; window.clearTimeout(timer); document.removeEventListener("visibilitychange", seen); };
  const fail = (): void => { if (loaded || over) return; stop(); layer.remove(); o.onTilesFailed(); };
  // The 8 s are visible time: a hidden tab stops the clock and a fresh 8 s starts when it is back.
  function seen(): void {
    window.clearTimeout(timer);
    timer = undefined;
    if (visible() && started && !loaded && !over) timer = window.setTimeout(fail, FAIL_AFTER_MS);
  }
  document.addEventListener("visibilitychange", seen);
  layer.on("tileloadstart", () => { started = true; if (timer === undefined && !over && !loaded && visible()) timer = window.setTimeout(fail, FAIL_AFTER_MS); });
  layer.on("tileload", () => { loaded = true; window.clearTimeout(timer); });
  // Not in the event itself: Leaflet is still working on the tile.
  layer.on("tileerror", () => { if (++errors >= FAIL_AFTER_ERRORS) window.setTimeout(fail, 0); });
  layer.addTo(map);

  const observer = new ResizeObserver(() => { map.invalidateSize({ animate: false }); });
  observer.observe(container);

  // The intro: the area first, then the street. A touch of the customer's own ends it where it is.
  let settled = false, inView: IntersectionObserver | null = null;
  const settle = (): void => { if (settled) return; settled = true; inView?.disconnect(); o.onSettled(); };
  if (!intro) settle();
  else {
    let flying = false;
    // The customer's own move before the flight: the map stays theirs.
    map.once("zoomstart dragstart", () => { if (!flying) settle(); });
    inView = new IntersectionObserver((seen) => {
      if (flying || settled || !seen.some((s) => s.isIntersecting)) return;
      flying = true;
      inView?.disconnect();
      map.once("moveend", settle);
      map.flyTo([o.start.lat, o.start.lng], zoom, { duration: INTRO_SECONDS });
    }, { threshold: 0.5 });
    inView.observe(container);
  }
  return {
    map,
    destroy: () => {
      stop();
      settled = true;
      inView?.disconnect();
      observer.disconnect();
      container.removeEventListener("pointerdown", press, true);
      container.removeEventListener("touchmove", finger);
      container.removeEventListener("wheel", wheel);
      endZoom(map);
      map.remove();
    },
  };
}

const SVG = "http://www.w3.org/2000/svg";
export const PIN_BODY = "M20 2C10.6 2 3 9.5 3 18.8 3 31.4 20 50 20 50s17-18.6 17-31.2C37 9.5 29.4 2 20 2z";
const WIDTH = 56, HEIGHT = 70, TIP_Y = 64;
const el = (tag: string, attrs: Record<string, string>): SVGElement => {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
};
/**
 * The shop's pin: a button around an inline SVG, its tip on the point, over a pulse and a soft shadow on the ground, with a chip above.
 * `holder` is what may be animated: Leaflet moves the element around it.
 */
export function shopMarker(p: LatLng, face?: string, chip?: string): { marker: L.Marker; picture: SVGSVGElement; holder: HTMLElement; button: HTMLButtonElement } {
  const picture = el("svg", { viewBox: "0 0 40 50", width: "40", height: "50", "aria-hidden": "true", focusable: "false" }) as SVGSVGElement;
  picture.append(el("path", { d: PIN_BODY, class: "chumi-map-pin-body" }), el("circle", { cx: "20", cy: "19", r: "13", class: "chumi-map-pin-hole" }));
  if (face) picture.append(el("image", { href: face, x: "9", y: "10.5", width: "22", height: "18.4" }));
  const button = document.createElement("button");
  button.type = "button";
  button.className = "chumi-map-pin-btn";
  button.setAttribute("aria-expanded", "false");
  button.append(picture);
  const shadow = document.createElement("span");
  shadow.className = "chumi-map-pin-shadow";
  const pulse = document.createElement("span");
  pulse.className = "chumi-map-pulse";
  const holder = document.createElement("div");
  holder.className = "chumi-map-pin";
  holder.append(pulse, shadow, button);
  if (chip) {
    const c = document.createElement("span");
    c.className = "chumi-map-chip";
    c.append(document.createElement("i"), chip);
    holder.append(c);
  }
  L.DomEvent.disableClickPropagation(holder);
  const icon = L.divIcon({ className: "chumi-map-marker", html: holder, iconSize: [WIDTH, HEIGHT], iconAnchor: [WIDTH / 2, TIP_Y] });
  return { marker: L.marker([p.lat, p.lng], { icon, interactive: false, keyboard: false }), picture, holder, button };
}
