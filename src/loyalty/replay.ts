import type { EpochMs, LedgerEntry, LoyaltyState } from "../contracts/index.ts";
import type { ActiveConfig } from "./config.ts";

const DAY_MS = 86_400_000;

type Placed = LedgerEntry & { readonly index: number };
interface Lot { readonly at: EpochMs; readonly index: number; readonly expiresAt: number; left: number }
interface Take { readonly lot: Lot; readonly stamps: number }

/** The sort is stable, so entries of the same instant stay in their order. */
const oldestFirst = (entries: readonly Placed[]): Placed[] => [...entries].sort((a, b) => a.at - b.at);

/**
 * The stamps left at `now` (9.4). Entries are replayed by date. The list is append-only, so its order is used where the
 * device's clock was set back: a redemption may use an earn that is listed before it but dated after it, and a refund
 * dated before its redemption still cancels it.
 */
export function stampsLeft(s: LoyaltyState, c: ActiveConfig, now: EpochMs): number {
  const entries = s.entries.map((e, index): Placed => ({ ...e, index }));
  const lots = oldestFirst(entries.filter((e) => e.kind === "earn")).map((e): Lot => ({
    at: e.at, index: e.index, left: e.stamps, expiresAt: c.expiry.kind === "never" ? Infinity : e.at + c.expiry.days * DAY_MS }));
  const taken = new Map<string, readonly Take[]>();
  const refunded = new Set<string>();
  for (const e of oldestFirst(entries.filter((x) => x.kind !== "earn"))) {
    if (e.kind === "refund") {
      if (refunded.has(e.orderId)) continue;
      refunded.add(e.orderId);
      for (const t of taken.get(e.orderId) ?? []) t.lot.left += t.stamps;
    } else if (!refunded.has(e.orderId)) {
      const usable = lots.filter((l) => (l.at <= e.at || l.index < e.index) && e.at < l.expiresAt);
      taken.set(e.orderId, take(usable, e.stamps));
    }
  }
  return lots.reduce((sum, l) => (now < l.expiresAt ? sum + l.left : sum), 0);
}

/** Uses up the lots in order, and never more than they hold. */
function take(lots: readonly Lot[], stamps: number): Take[] {
  const takes: Take[] = [];
  let need = stamps;
  for (const lot of lots) {
    const n = Math.min(need, lot.left);
    if (n <= 0) continue;
    lot.left -= n;
    need -= n;
    takes.push({ lot, stamps: n });
  }
  return takes;
}
