import type L from "leaflet";
import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from "react";
import type { JSX, KeyboardEvent } from "react";
import { TEST_IDS } from "../contracts/index.ts";
import type { LatLng, PinPickerProps } from "../contracts/index.ts";
import { PIN_BODY } from "./leaflet.ts";
import { MapFrame } from "./MapFrame.tsx";

const PIN_ZOOM = 16;
const GOOD_ACCURACY_METERS = 100;
const FOCUSABLE = "button:not(:disabled), a[href], [tabindex='0']";

const inRange = (p: LatLng): boolean => Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;
const rounded = (p: LatLng): LatLng => ({ lat: Math.round(p.lat * 1e5) / 1e5, lng: Math.round(p.lng * 1e5) / 1e5 });
/** A map dragged once around the world gives a longitude beyond 180. */
const wrapped = (p: LatLng): LatLng => (Math.abs(p.lng) <= 180 ? p : { lat: p.lat, lng: ((((p.lng + 180) % 360) + 360) % 360) - 180 });
/** For the message only, by the rule of CONTRACTS 5.2; what counts is the quote of the confirmed pin. */
function isOutside(shop: LatLng, pin: LatLng, radiusMeters: number): boolean {
  const rad = Math.PI / 180, b = rounded(wrapped(pin));
  const s = Math.sin(((b.lat - shop.lat) * rad) / 2), t = Math.sin(((b.lng - shop.lng) * rad) / 2);
  const h = s * s + Math.cos(shop.lat * rad) * Math.cos(b.lat * rad) * t * t;
  return Math.round(2 * 6371008.8 * Math.asin(Math.sqrt(Math.min(1, h)))) > radiusMeters;
}

type Notice = "none" | "accuracyWarning" | "denied" | "unavailable" | "timeout";

export function PinPicker(p: PinPickerProps): JSX.Element {
  const { shop, tiles, radiusMeters, text } = p;
  const dialog = useRef<HTMLDialogElement | null>(null), title = useRef<HTMLHeadingElement | null>(null), mapRef = useRef<L.Map | null>(null);
  const opener = useRef<HTMLElement | null>(null), over = useRef(false), busy = useRef(false), shown = useRef(false);
  const titleId = useId(), helpId = useId();
  const [start] = useState<LatLng>(p.value ?? shop);
  const [centre, setCentre] = useState<LatLng>(start);
  const [notice, setNotice] = useState<Notice>("none");
  const [locating, setLocating] = useState(false);
  const [failed, setFailed] = useState(false);
  const outside = isOutside(shop, centre, radiusMeters);

  // The top layer keeps the page behind it out of reach. Before the map's own effects: they need the size.
  useLayoutEffect(() => {
    const d = dialog.current;
    if (!d || d.open) return;
    if (document.activeElement instanceof HTMLElement) opener.current ??= document.activeElement;
    d.showModal();
    title.current?.focus();
  }, []);
  const cancel = (): void => { if (!over.current) { over.current = true; p.onCancel(); } };
  const closed = useEffectEvent((e: Event) => { if (e.target === dialog.current) { e.preventDefault(); cancel(); } });
  useEffect(() => {
    const d = dialog.current;
    shown.current = true;
    // The browser's own close requests, such as Android's back gesture.
    const close = (e: Event): void => closed(e);
    d?.addEventListener("cancel", close);
    d?.addEventListener("close", close);
    return () => {
      shown.current = false;
      d?.removeEventListener("cancel", close);
      d?.removeEventListener("close", close);
      // Here the dialog has left the page, so that the opener can take the focus.
      if (opener.current?.isConnected) opener.current.focus({ preventScroll: true });
    };
  }, []);

  const keys = (e: KeyboardEvent): void => {
    if (e.key === "Escape") { e.preventDefault(); cancel(); return; }
    if (e.key !== "Tab") return;
    const all = [...(dialog.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
    const at = all.findIndex((x) => x === document.activeElement), next = e.shiftKey ? (at <= 0 ? all.length - 1 : at - 1) : (at + 1) % all.length;
    e.preventDefault();
    all[next]?.focus();
  };
  const locate = async (): Promise<void> => {
    if (busy.current) return;
    busy.current = true;
    setLocating(true);
    setNotice("none");
    const r = await p.requestLocation().catch(() => ({ ok: false, error: "unavailable" }) as const);
    busy.current = false;
    const map = mapRef.current;
    if (!shown.current || !map) return;
    setLocating(false);
    if (!r.ok) return setNotice(r.error);
    const { point, accuracyMeters } = r.value;
    if (!inRange(point)) return setNotice("unavailable");
    map.setView([point.lat, point.lng], Math.max(map.getZoom(), Math.min(PIN_ZOOM, tiles.maxZoom)), { animate: false });
    if (!(accuracyMeters <= GOOD_ACCURACY_METERS)) setNotice("accuracyWarning");
  };
  const confirm = (): void => {
    const map = mapRef.current;
    if (!map || failed) return;
    map.stop(); // what the customer sees now, not where a glide would end
    const c = map.getCenter();
    p.onConfirm(wrapped({ lat: c.lat, lng: c.lng }));
  };
  return (
    <dialog ref={dialog} className="chumi-pin" data-testid={TEST_IDS.pinPicker} aria-modal="true" aria-labelledby={titleId} aria-describedby={helpId} onKeyDown={keys}>
      <div className="chumi-pin-head">
        <h2 ref={title} id={titleId} tabIndex={-1}>{text.title}</h2>
        <p id={helpId}>{text.help}</p>
      </div>
      <div className="chumi-pin-map">
        <MapFrame label={text.title} zoomIn={text.zoomIn} zoomOut={text.zoomOut} tiles={tiles} gesture="oneFinger" start={start} zoom={PIN_ZOOM} keepCentre
          shop={shop} shopLabel={null} radiusMeters={radiusMeters} mapRef={mapRef} onMoved={setCentre}
          onTilesFailed={() => { setFailed(true); p.onTilesFailed(); }}>
          {/* The centre is the answer: the pin lifts while the map moves and comes down on the point when it stops. */}
          <span className="chumi-pin-mark" aria-hidden="true">
            <i />
            <svg viewBox="0 0 40 52" width="40" height="52"><path d={PIN_BODY} /><circle cx="20" cy="19" r="6.5" /></svg>
          </span>
        </MapFrame>
      </div>
      <div className="chumi-pin-foot">
        <div role="status" className="chumi-pin-notes">
          {notice !== "none" && <p>{text[notice]}</p>}
          {outside && <p>{text.outsideRadius}</p>}
        </div>
        <div className="chumi-pin-actions">
          <button type="button" className="chumi-map-button" data-testid={TEST_IDS.useMyLocation} aria-disabled={locating} onClick={() => { void locate(); }}>{text.useMyLocation}</button>
          <button type="button" className="chumi-map-button" data-main="" data-testid={TEST_IDS.pinConfirm} disabled={failed} onClick={confirm}>{text.confirm}</button>
          <button type="button" className="chumi-map-button" data-quiet="" data-testid={TEST_IDS.pinCancel} onClick={cancel}>{text.cancel}</button>
        </div>
      </div>
    </dialog>
  );
}
