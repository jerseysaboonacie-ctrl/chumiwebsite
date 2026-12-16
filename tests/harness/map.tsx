// Shows the real src/map components with props from window.__props, set by the test before the page loads.
import L from "leaflet";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import type { LatLng, MapText, MapTileConfig, PinText, Result } from "../../src/contracts/index.ts";
import { directionsUrl, PinPicker, ShopMap } from "../../src/map/index.ts";
import "./map.css";

export interface Call { name: string; value?: unknown }
export interface HarnessProps {
  show: "shop" | "pin"; gesture: "oneFinger" | "twoFinger"; location: LatLng; tiles: MapTileConfig; address: string; mapText: MapText;
  radiusMeters: number; value: LatLng | null; pinText: PinText;
  geo: Result<{ point: LatLng; accuracyMeters: number }, "denied" | "unavailable" | "timeout">;
  /** Mounted by the "mount" button instead of at once. */
  lazy: boolean;
}
interface MapView { lat: number; lng: number; zoom: number; options: { inertia: boolean; zoomAnimation: boolean; fadeAnimation: boolean; scrollWheelZoom: unknown } }
declare global { interface Window { __props: HarnessProps; __calls: Call[]; __maps: () => MapView[]; __directions: string } }

const p = window.__props;
const maps: L.Map[] = [];
L.Map.addInitHook(function (this: L.Map) { maps.push(this); });
window.__calls = [];
window.__maps = () => maps.map((m) => ({ lat: m.getCenter().lat, lng: m.getCenter().lng, zoom: m.getZoom(), options: m.options as MapView["options"] }));
const note = (name: string, value?: unknown) => { window.__calls.push({ name, value }); };

function Harness() {
  const [on, setOn] = useState(!p.lazy);
  return (
    <div data-testid="app-root">
      <p style={{ height: 700, margin: 0 }} data-testid="above"><button data-testid="mount" onClick={() => setOn(true)}>+</button><button data-testid="unmount" onClick={() => setOn(false)}>-</button></p>
      {on && p.show === "shop" && <ShopMap location={p.location} tiles={p.tiles} gesture={p.gesture} address={p.address} text={p.mapText} />}
      {on && p.show === "pin" && <PinPicker shop={p.location} tiles={p.tiles} radiusMeters={p.radiusMeters} value={p.value} text={p.pinText}
        requestLocation={() => { note("requestLocation"); return Promise.resolve(p.geo); }}
        onConfirm={(v) => { note("confirm", v); setOn(false); }} onCancel={() => { note("cancel"); setOn(false); }} onTilesFailed={() => note("tilesFailed")} />}
      <p style={{ height: 1500, margin: 0 }}><button data-testid="after">.</button></p>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<Harness />);
// Last and guarded: the function is a stub until E is built, and the page must show up all the same.
try { window.__directions = directionsUrl(p.location); } catch (e) { window.__directions = String(e); }
