import type { LatLng, Result } from "../contracts/index.ts";

export interface Fix { readonly point: LatLng; readonly accuracyMeters: number }
export type LocationError = "denied" | "unavailable" | "timeout";
const TIMEOUT_MS = 15_000;

/** Called on a tap only (CONTRACTS 5.1). */
export function requestLocation(): Promise<Result<Fix, LocationError>> {
  return new Promise((resolve) => {
    // Missing in some browsers, whatever the types say.
    const geo = navigator.geolocation as Geolocation | undefined;
    if (!geo) { resolve({ ok: false, error: "unavailable" }); return; }
    geo.getCurrentPosition(
      ({ coords }) => { resolve({ ok: true, value: { point: { lat: coords.latitude, lng: coords.longitude }, accuracyMeters: coords.accuracy } }); },
      (e) => { resolve({ ok: false, error: e.code === e.PERMISSION_DENIED ? "denied" : e.code === e.TIMEOUT ? "timeout" : "unavailable" }); },
      { enableHighAccuracy: true, timeout: TIMEOUT_MS, maximumAge: 0 },
    );
  });
}
