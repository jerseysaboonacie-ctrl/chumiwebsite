import type { KeyValueStore, LoyaltyState, Result, StoreRead, StoreWriteError } from "../contracts/index.ts";
import { readVersioned, writeVersioned } from "../core/index.ts";
import { parseLoyalty } from "./parse.ts";

const VERSION = 1;

export function loadLoyalty(s: KeyValueStore | null): StoreRead<LoyaltyState> {
  return readVersioned(s, `chumi:loyalty:${__BUILD__}`, VERSION, (x) => {
    const r = parseLoyalty(x);
    return r.ok ? { ok: true, value: { value: r.value, dropped: 0 } } : r;
  });
}

export function saveLoyalty(s: KeyValueStore | null, l: LoyaltyState): Result<void, StoreWriteError> {
  return writeVersioned(s, `chumi:loyalty:${__BUILD__}`, VERSION, { entries: l.entries });
}
