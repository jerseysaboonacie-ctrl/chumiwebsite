import L from "leaflet";
import { useEffect, useEffectEvent, useRef } from "react";
import type { JSX, KeyboardEvent, ReactNode, RefObject } from "react";
import type { LatLng, MapTileConfig } from "../contracts/index.ts";
import { createMap, prefersReducedMotion, shopMarker } from "./leaflet.ts";
import type { StillPicture } from "./leaflet.ts";
import "./map.css";

const STEP_PX = 80;
const ARROWS: Readonly<Record<string, readonly [number, number]>> = { ArrowLeft: [-STEP_PX, 0], ArrowRight: [STEP_PX, 0], ArrowUp: [0, -STEP_PX], ArrowDown: [0, STEP_PX] };
const ZOOMS: Readonly<Record<string, number>> = { "+": 1, "=": 1, "-": -1, _: -1 };
/** How long the hint keeps saying why the map did not move. */
const NUDGE_MS = { touch: 500, wheel: 1600 } as const;

interface Props {
  readonly label: string; readonly zoomIn: string; readonly zoomOut: string;
  readonly tiles: MapTileConfig; readonly gesture: "oneFinger" | "twoFinger";
  /** Where the map opens; a later value opens it anew. */
  readonly start: LatLng; readonly zoom: number; readonly keepCentre?: boolean;
  readonly shop: LatLng | null; readonly shopLabel: string | null; readonly radiusMeters?: number;
  readonly focusOnStart?: boolean;
  /** Opens further out and flies in when it comes into view; the pin drops after it. Off unless asked for. */
  readonly intro?: boolean;
  readonly mapRef?: RefObject<L.Map | null>;
  /** The pin as a button: its label, what a press does, whether the card it opens is open, and where the button is kept (to return focus). */
  readonly pinTitle?: string; readonly onPin?: () => void; readonly pinOpen?: boolean; readonly pinRef?: RefObject<HTMLButtonElement | null>;
  readonly face?: string; readonly chip?: string;
  /** A third button that flies back to the shop. */
  readonly recentre?: string;
  readonly still?: StillPicture;
  readonly onMoved?: (centre: LatLng) => void;
  readonly onTilesFailed: () => void;
  /** Drawn over the map. */
  readonly children?: ReactNode;
  /** Drawn over the map's lower edge, beside the credits (the gesture hint). */
  readonly foot?: ReactNode;
}

/** The map, its zoom buttons and, always in sight, the attribution. Only the container belongs to Leaflet. */
export function MapFrame(p: Props): JSX.Element {
  const box = useRef<HTMLDivElement | null>(null), area = useRef<HTMLDivElement | null>(null), own = useRef<L.Map | null>(null);
  const button = useRef<HTMLButtonElement | null>(null), pin = useRef<HTMLElement | null>(null), settled = useRef(false);
  const { mapRef, pinRef, still, face, chip, gesture, zoom, keepCentre = false, focusOnStart = false, intro = false, radiusMeters, shopLabel } = p;
  const { urlTemplate, minZoom, maxZoom } = p.tiles;
  const startLat = p.start.lat, startLng = p.start.lng, shopLat = p.shop?.lat, shopLng = p.shop?.lng;
  const failed = useEffectEvent(p.onTilesFailed);
  const pressed = useEffectEvent(() => { p.onPin?.(); });
  const moved = useEffectEvent((m: L.Map) => { const c = m.getCenter(); p.onMoved?.({ lat: c.lat, lng: c.lng }); });

  useEffect(() => {
    const container = box.current, frame = area.current;
    if (!container || !frame) return;
    let nudge: number | undefined;
    settled.current = false;
    frame.removeAttribute("data-settled");
    const { map, destroy } = createMap(container, {
      tiles: { urlTemplate, minZoom, maxZoom }, gesture, start: { lat: startLat, lng: startLng }, zoom, keepCentre, intro, still,
      onTilesFailed: () => failed(),
      onSettled: () => {
        settled.current = true;
        frame.setAttribute("data-settled", "true");
        // With an intro the pin was waiting: now it drops (CSS; Leaflet owns the element around it).
        if (pin.current?.getAttribute("data-pin") === "wait") pin.current.setAttribute("data-pin", "drop");
      },
      onLeftToPage: (by) => {
        window.clearTimeout(nudge);
        frame.setAttribute("data-nudge", by);
        nudge = window.setTimeout(() => { frame.removeAttribute("data-nudge"); }, NUDGE_MS[by]);
      },
    });
    map.on("movestart", () => { frame.setAttribute("data-moving", ""); });
    map.on("moveend", () => { frame.removeAttribute("data-moving"); moved(map); });
    own.current = map;
    if (mapRef) mapRef.current = map;
    if (focusOnStart) container.focus({ preventScroll: true });
    return () => { window.clearTimeout(nudge); frame.removeAttribute("data-nudge"); frame.removeAttribute("data-moving"); own.current = null; if (mapRef) mapRef.current = null; destroy(); };
  }, [urlTemplate, minZoom, maxZoom, gesture, startLat, startLng, zoom, keepCentre, focusOnStart, intro, mapRef, still]);

  // Redrawn with the map: the same dependencies, and its own.
  useEffect(() => {
    const map = own.current;
    if (!map || shopLat === undefined || shopLng === undefined) return;
    const layers = L.layerGroup();
    if (radiusMeters !== undefined) layers.addLayer(L.circle([shopLat, shopLng], { radius: radiusMeters, interactive: false, className: "chumi-map-radius" }));
    const m = shopMarker({ lat: shopLat, lng: shopLng }, face, chip);
    button.current = m.button;
    if (pinRef) pinRef.current = m.button;
    m.button.addEventListener("click", pressed);
    pin.current = m.holder;
    if (intro) m.holder.setAttribute("data-pin", settled.current ? "drop" : "wait");
    layers.addLayer(m.marker).addTo(map);
    return () => { m.button.removeEventListener("click", pressed); button.current = null; if (pinRef) pinRef.current = null; pin.current = null; layers.remove(); };
  }, [urlTemplate, minZoom, maxZoom, gesture, startLat, startLng, zoom, keepCentre, focusOnStart, intro, mapRef, shopLat, shopLng, radiusMeters, face, chip, pinRef, still]);
  // Every render: cheap, and it follows both the language and a redrawn marker.
  useEffect(() => {
    const e = button.current;
    if (!e) return;
    if (shopLabel === null) e.setAttribute("aria-hidden", "true"); else e.setAttribute("aria-label", shopLabel);
    if (p.pinTitle) e.title = p.pinTitle;
    e.setAttribute("aria-expanded", p.pinOpen ? "true" : "false");
    e.tabIndex = p.onPin ? 0 : -1;
    if (p.onPin) e.removeAttribute("data-idle"); else e.setAttribute("data-idle", "");
  });

  const step = (by: number): void => { const m = own.current; if (m) m.setZoom(m.getZoom() + by); };
  const back = (): void => {
    const m = own.current;
    if (!m || shopLat === undefined || shopLng === undefined) return;
    if (prefersReducedMotion()) m.setView([shopLat, shopLng], zoom, { animate: false }); else m.flyTo([shopLat, shopLng], zoom, { duration: 0.6 });
  };
  const keys = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const pan = ARROWS[e.key], by = ZOOMS[e.key];
    if (pan) own.current?.panBy([pan[0], pan[1]], { animate: !prefersReducedMotion() });
    else if (by !== undefined) step(by);
    else return;
    e.preventDefault();
  };
  const credit = (
    <p className="chumi-map-credit">
      {p.tiles.attribution.map((a, i) => <a key={i} href={a.url}><span>{a.label}</span></a>)}
    </p>
  );
  const over = gesture === "twoFinger";
  return (
    <div className="chumi-map-frame">
      <div ref={area} className="chumi-map-area" data-gesture={gesture}>
        <div ref={box} className="chumi-map-canvas" role="region" aria-label={p.label} tabIndex={0} onKeyDown={keys} />
        {p.children}
        <div className="chumi-map-zoom">
          <button type="button" aria-label={p.zoomIn} onClick={() => step(1)}><svg aria-hidden="true" viewBox="0 0 20 20" width="20" height="20"><path d="M10 3v14M3 10h14" /></svg></button>
          <button type="button" aria-label={p.zoomOut} onClick={() => step(-1)}><svg aria-hidden="true" viewBox="0 0 20 20" width="20" height="20"><path d="M3 10h14" /></svg></button>
          {p.recentre && p.shop && (
            <button type="button" aria-label={p.recentre} title={p.recentre} onClick={back}><svg aria-hidden="true" viewBox="0 0 20 20" width="20" height="20"><circle cx="10" cy="10" r="4.5" /><path d="M10 1.5v3.5M10 15v3.5M1.5 10H5M15 10h3.5" /></svg></button>
          )}
        </div>
        {over && <div className="chumi-map-foot">{credit}{p.foot}</div>}
      </div>
      {!over && credit}
    </div>
  );
}
