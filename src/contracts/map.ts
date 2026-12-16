import type { LatLng, Result } from "./base.ts";
import type { MapTileConfig } from "./shop.ts";

/** The owner chooses at the gate (CONTRACTS 10). */
export const MAP_GESTURE: "oneFinger" | "twoFinger" = "oneFinger";
export interface MapText {
  readonly label: string; readonly directions: string; readonly zoomIn: string; readonly zoomOut: string;
  readonly gestureHint: string; readonly tilesFailed: string; readonly retry: string; readonly shopMarker: string;
}
export interface ShopMapProps {
  readonly location: LatLng; readonly tiles: MapTileConfig; readonly gesture: "oneFinger" | "twoFinger";
  readonly address: string; readonly text: MapText;
}
export interface PinText {
  readonly title: string; readonly help: string; readonly confirm: string; readonly cancel: string; readonly useMyLocation: string;
  readonly denied: string; readonly unavailable: string; readonly timeout: string; readonly accuracyWarning: string;
  readonly outsideRadius: string; readonly zoomIn: string; readonly zoomOut: string;
}
export interface PinPickerProps {
  readonly shop: LatLng; readonly tiles: MapTileConfig; readonly radiusMeters: number; readonly value: LatLng | null; readonly text: PinText;
  readonly requestLocation: () => Promise<Result<{ readonly point: LatLng; readonly accuracyMeters: number }, "denied" | "unavailable" | "timeout">>;
  readonly onConfirm: (p: LatLng) => void; readonly onCancel: () => void; readonly onTilesFailed: () => void;
}
