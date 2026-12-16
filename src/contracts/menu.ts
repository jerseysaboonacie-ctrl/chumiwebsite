import type { Bilingual } from "./base.ts";
import type { Satang } from "./money.ts";

/** ^[a-z0-9]+(-[a-z0-9]+)*$, 1..48 chars; never reused for another thing */
export type Id = string;
export interface Variant {
  readonly id: Id; readonly label: Bilingual | null; readonly priceSatang: Satang | null; readonly available: boolean;
}
export interface Option {
  readonly id: Id; readonly label: Bilingual; readonly description: Bilingual | null;
  readonly deltaSatang: Satang | null; readonly available: boolean;
}
export interface OptionGroup {
  readonly id: Id; readonly label: Bilingual; readonly selection: "single" | "multi";
  readonly min: number; readonly max: number; readonly options: readonly Option[];
}
export interface MenuItem {
  readonly id: Id; readonly categoryId: Id; readonly name: Bilingual; readonly description: Bilingual | null;
  readonly available: boolean; readonly variants: readonly Variant[];
  readonly optionGroups: readonly { readonly groupId: Id; readonly variantIds: readonly Id[] | null }[];
}
export interface Category { readonly id: Id; readonly name: Bilingual }
export interface Menu {
  readonly schemaVersion: 1; readonly ownerApprovedOn: string | null;
  readonly categories: readonly Category[]; readonly optionGroups: readonly OptionGroup[]; readonly items: readonly MenuItem[];
}
/** The codes of CONTRACTS 2.1. ValidationIssue.code is a plain string because shop and strings have no table. */
export type MenuIssueCode =
  | "shape" | "missing_language" | "bad_text" | "bad_id" | "duplicate_id" | "bad_money" | "unknown_ref" | "duplicate_ref"
  | "bad_min_max" | "empty" | "label_required" | "bad_date" | "test_data";
