/** 100 satang = 1 baht */
export type Satang = number & { readonly __brand: "Satang" };
export const MAX_SATANG = 999_999_999_999;
export const MAX_QTY = 99;
export type MoneyError = "not_integer" | "negative" | "overflow" | "bad_qty";
