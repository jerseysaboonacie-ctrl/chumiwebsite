import type en from "./strings.en.json";

/** Derived from the strings file, never frozen (CONTRACTS 11.1). */
export type StringKey = Extract<keyof typeof en, string>;
