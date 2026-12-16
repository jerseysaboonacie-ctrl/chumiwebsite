import type { BuildKind } from "./base.ts";

export interface KeyValueStore {
  get(k: string): string | null; set(k: string, v: string): void; remove(k: string): void; keys(): string[];
}
export type StoreKey = `chumi:${"cart" | "orders" | "loyalty" | "lang" | "remote"}:${BuildKind}`;
export type StoreRead<T> =
  | { readonly kind: "ok"; readonly value: T; readonly dropped: number }
  | { readonly kind: "absent" } | { readonly kind: "corrupt" } | { readonly kind: "newer" } | { readonly kind: "unavailable" };
export type StoreWriteError = "unavailable" | "quota" | "newer";
