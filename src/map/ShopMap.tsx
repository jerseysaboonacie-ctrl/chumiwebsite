import { useEffect, useRef, useState } from "react";
import type { JSX, ReactNode } from "react";
import { TEST_IDS } from "../contracts/index.ts";
import type { MapTileConfig, ShopMapProps } from "../contracts/index.ts";
import { directionsUrl } from "./directions.ts";
import { MapFrame } from "./MapFrame.tsx";
import { PIN_BODY } from "./leaflet.ts";
import type { StillPicture } from "./leaflet.ts";

const SHOP_ZOOM = 16;

/** ShopMapProps, and also: no tiles (address and link only), something of the page's own for the info card, the intro, and the wheel's hint. */
export type ShopMapInput = Omit<ShopMapProps, "tiles"> & {
  readonly tiles: MapTileConfig | null;
  /** Shown in the info card, between the address and the directions link (the open state, today's hours). */
  readonly aside?: ReactNode;
  /** The area first, then the street, and the pin drops (PLAN-UI 5). Off unless asked for. */
  readonly intro?: boolean;
  /** What to say when a wheel without Ctrl or Cmd has scrolled the page instead of the map. */
  readonly wheelHint?: string;
  /** A saved picture of the area: under the live tiles, and the whole map when they fail (CONTRACTS 0.18 c). */
  readonly still?: StillPicture;
  /** The shop's small card, opened by the pin: its content (the open state, today's hours), its photo, the shop's name. */
  readonly card?: ReactNode; readonly photo?: string; readonly title?: string;
  /** The face on the pin, and the chip over it. */
  readonly face?: string; readonly chip?: string;
  /** Labels: the recentre button, the pin's hint, the card's close button. */
  readonly recentre?: string; readonly pinOpen?: string; readonly cardClose?: string;
};

/** The same pin as on the live map, for the saved picture: its tip is at the centre of the area. */
function StillPin({ face }: { readonly face?: string }): JSX.Element {
  return (
    <div className="chumi-map-still-pin" aria-hidden="true">
      <svg viewBox="0 0 40 50" width="40" height="50" focusable="false">
        <path d={PIN_BODY} className="chumi-map-pin-body" /><circle cx="20" cy="19" r="13" className="chumi-map-pin-hole" />
        {face && <image href={face} x="9" y="10.5" width="22" height="18.4" />}
      </svg>
    </div>
  );
}

/** The shop on a map, with an info card that is outside the map element (CONTRACTS 10.5). Never mounted without a location (0.15 d). */
export function ShopMap({ location, tiles, gesture, address, text, aside, intro = false, wheelHint, still, card, photo, title, face, chip, recentre, pinOpen, cardClose }: ShopMapInput): JSX.Element {
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState(false);
  const pinRef = useRef<HTMLButtonElement | null>(null);
  const retry = (): void => { setAttempt(attempt + 1); setFailed(false); };
  const close = (): void => { setOpen(false); pinRef.current?.focus({ preventScroll: true }); };
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent): void => { if (e.key === "Escape") { setOpen(false); pinRef.current?.focus({ preventScroll: true }); } };
    window.addEventListener("keydown", esc);
    return () => { window.removeEventListener("keydown", esc); };
  }, [open]);
  const link = directionsUrl(location);
  const info = (
    <div className="chumi-map-info">
      {address !== "" && <p className="chumi-map-address">{address}</p>}
      {aside}
      <a className="chumi-map-link" data-testid={TEST_IDS.directionsLink} href={link}>
        <svg aria-hidden="true" viewBox="0 0 20 20" width="20" height="20"><path d="M10 17.5s5.5-5.2 5.5-9.3a5.5 5.5 0 0 0-11 0c0 4.1 5.5 9.3 5.5 9.3z" /><circle cx="10" cy="8.2" r="2" /></svg>
        <span>{text.directions}</span>
      </a>
    </div>
  );
  if (!tiles) return <section className="chumi-map" data-gesture={gesture} data-bare="">{info}</section>;
  const hint = gesture === "twoFinger" && (
    <p className="chumi-map-hint" data-testid={TEST_IDS.gestureHint}>
      <span data-by="touch">{text.gestureHint}</span>
      {wheelHint !== undefined && <span data-by="wheel">{wheelHint}</span>}
    </p>
  );
  const hasCard = card !== undefined && cardClose !== undefined;
  const shopCard = hasCard && open && (
    <div className="chumi-map-card" role="group" aria-label={title ?? text.shopMarker}>
      {photo && <img src={photo} alt="" width={640} height={120} />}
      <div className="chumi-map-card-body">
        {title && <p className="chumi-map-card-title">{title}</p>}
        {card}
        <a className="chumi-map-link" href={link}>
          <svg aria-hidden="true" viewBox="0 0 20 20" width="20" height="20"><path d="M10 17.5s5.5-5.2 5.5-9.3a5.5 5.5 0 0 0-11 0c0 4.1 5.5 9.3 5.5 9.3z" /><circle cx="10" cy="8.2" r="2" /></svg>
          <span>{text.directions}</span>
        </a>
      </div>
      <button type="button" className="chumi-map-card-close" aria-label={cardClose} onClick={close}>
        <svg aria-hidden="true" viewBox="0 0 20 20" width="20" height="20"><path d="M5 5l10 10M15 5L5 15" /></svg>
      </button>
    </div>
  );
  return (
    <section className="chumi-map" data-testid={TEST_IDS.shopMap} data-gesture={gesture} data-failed={failed ? "" : undefined}>
      {failed ? (
        <div className="chumi-map-fallback" role="alert" data-testid={TEST_IDS.mapFallback} data-still={still ? "" : undefined}>
          {still ? (
            <div className="chumi-map-frame">
              <div className="chumi-map-area" data-gesture={gesture}>
                <img className="chumi-map-still" src={still.url} alt="" />
                <StillPin face={face} />
                <div className="chumi-map-bar">
                  <p>{text.tilesFailed}</p>
                  <button type="button" className="chumi-map-button" data-main="" onClick={retry}>{text.retry}</button>
                </div>
              </div>
              <p className="chumi-map-credit">{tiles.attribution.map((a, i) => <a key={i} href={a.url}><span>{a.label}</span></a>)}</p>
            </div>
          ) : (
            <>
              <p>{text.tilesFailed}</p>
              <button type="button" className="chumi-map-button" onClick={retry}>{text.retry}</button>
            </>
          )}
        </div>
      ) : (
        <MapFrame key={attempt} label={text.label} zoomIn={text.zoomIn} zoomOut={text.zoomOut} tiles={tiles} gesture={gesture} intro={intro}
          start={location} zoom={SHOP_ZOOM} shop={location} shopLabel={text.shopMarker} focusOnStart={attempt > 0} onTilesFailed={() => setFailed(true)} foot={hint}
          still={still} face={face} chip={chip} recentre={recentre} pinTitle={hasCard ? pinOpen : undefined} pinRef={pinRef} pinOpen={open}
          onPin={hasCard ? () => { setOpen((o) => !o); } : undefined}>
          {shopCard}
        </MapFrame>
      )}
      {info}
    </section>
  );
}
