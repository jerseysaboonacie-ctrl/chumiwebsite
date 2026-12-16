import type { LatLng } from "./base.ts";
import type { Satang } from "./money.ts";

export type Quote =
  | { readonly kind: "ok"; readonly pin: LatLng; readonly distanceMeters: number; readonly feeSatang: Satang }
  | { readonly kind: "not_offered" } | { readonly kind: "pin_required" } | { readonly kind: "bad_pin" }
  | { readonly kind: "outside_radius"; readonly distanceMeters: number };
