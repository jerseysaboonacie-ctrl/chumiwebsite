import type { Bilingual, EpochMs } from "./base.ts";

export type Weekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";
/** "HH:MM" 00:00..23:59; close may be "24:00" */
export interface Interval { readonly open: string; readonly close: string }
export interface SpecialDate { readonly date: string; readonly intervals: readonly Interval[]; readonly note: Bilingual | null }
export interface Hours {
  readonly timezone: "Asia/Bangkok"; readonly weekly: Readonly<Record<Weekday, readonly Interval[]>>; readonly special: readonly SpecialDate[];
}
export type OpenState = { readonly kind: "unknown" } | { readonly kind: "open" | "closed"; readonly changesAt: EpochMs | null };
