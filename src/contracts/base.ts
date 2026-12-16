export type Result<T, E> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E };
export type Lang = "th" | "en";
export interface Bilingual { readonly th: string; readonly en: string }
export type EpochMs = number;
export interface LatLng { readonly lat: number; readonly lng: number }
export type Profile = "production" | "test";
export type BuildKind = "final" | "preview" | "test";
export interface ValidationIssue { readonly file: "menu" | "shop" | "strings"; readonly path: string; readonly code: string }
