import type { LedgerEntry, LoyaltyState, Result } from "../contracts/index.ts";
import { isCount } from "./config.ts";

// Reads stored data, which anyone with the device can edit. It copies what it accepts.
type Fields = Readonly<Record<string, unknown>>;

const MAX_TIME = 8_640_000_000_000_000; // the last instant a Date can hold
const CORRUPT = { ok: false, error: "corrupt" } as const;

/** An object with exactly these keys. */
function record(x: unknown, keys: readonly string[]): Fields | null {
  if (x === null || typeof x !== "object" || Array.isArray(x)) return null;
  const own = Object.keys(x);
  return own.length === keys.length && keys.every((k) => Object.hasOwn(x, k)) ? (x as Fields) : null;
}

function readEntry(x: unknown): LedgerEntry | null {
  const o = record(x, ["kind", "orderId", "stamps", "at"]);
  if (!o) return null;
  const { kind, orderId, stamps, at } = o;
  if (kind !== "earn" && kind !== "redeem" && kind !== "refund") return null;
  if (typeof orderId !== "string" || orderId === "" || !isCount(stamps)) return null;
  if (typeof at !== "number" || !Number.isInteger(at) || Math.abs(at) > MAX_TIME) return null;
  return { kind, orderId, stamps, at };
}

/** A repeated entry, or a refund that does not match a redemption, cannot come from this site: the whole ledger is refused. */
export function parseLoyalty(x: unknown): Result<LoyaltyState, "corrupt"> {
  const list = record(x, ["entries"])?.["entries"];
  if (!Array.isArray(list)) return CORRUPT;
  const entries: LedgerEntry[] = [];
  const seen = { earn: new Set<string>(), redeem: new Map<string, number>(), refund: new Set<string>() };
  for (const raw of list as unknown[]) {
    const e = readEntry(raw);
    if (!e || seen[e.kind].has(e.orderId)) return CORRUPT;
    if (e.kind === "redeem") seen.redeem.set(e.orderId, e.stamps);
    else seen[e.kind].add(e.orderId);
    entries.push(e);
  }
  if (entries.some((e) => e.kind === "refund" && seen.redeem.get(e.orderId) !== e.stamps)) return CORRUPT;
  return { ok: true, value: { entries } };
}
