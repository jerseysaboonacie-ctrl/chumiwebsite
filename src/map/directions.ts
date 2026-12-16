import type { LatLng } from "../contracts/index.ts";

// "+ 0" turns a minus zero into zero.
const five = (n: number): string => (Math.round(n * 1e5) / 1e5 + 0).toFixed(5);

/** CONTRACTS 10: an ordinary Google Maps link to a point. */
export function directionsUrl(p: LatLng): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${five(p.lat)}%2C${five(p.lng)}`;
}
