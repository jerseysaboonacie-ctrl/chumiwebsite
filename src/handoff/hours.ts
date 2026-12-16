import type { EpochMs, Hours, Interval, OpenState, Weekday } from "../contracts/index.ts";
import { bangkokDay, DAY_MS, dayOfDate, isInstant, MINUTE_MS, startOfDay } from "./bangkok.ts";

interface Span { readonly start: EpochMs; readonly end: EpochMs }

const DAYS_AHEAD = 60;
/** In the order of the day numbers: day 0 was a Thursday. */
const WEEKDAYS: readonly Weekday[] = ["thu", "fri", "sat", "sun", "mon", "tue", "wed"];
const weekdayOf = (day: number): Weekday => WEEKDAYS[((day % 7) + 7) % 7]!;

function minuteOfDay(time: string): number {
  const [hour = NaN, minute = NaN] = time.split(":").map(Number);
  return hour * 60 + minute;
}

function spanOn(day: number, i: Interval): Span {
  const midnight = startOfDay(day), open = minuteOfDay(i.open), close = minuteOfDay(i.close);
  return { start: midnight + open * MINUTE_MS, end: midnight + close * MINUTE_MS + (close < open ? DAY_MS : 0) };
}

/** Sorted, with overlapping and touching spans joined. */
function merge(spans: readonly Span[]): Span[] {
  const out: Span[] = [];
  for (const s of [...spans].sort((a, b) => a.start - b.start)) {
    const last = out[out.length - 1];
    if (last && s.start <= last.end) out[out.length - 1] = { start: last.start, end: Math.max(last.end, s.end) };
    else out.push(s);
  }
  return out;
}

/** CONTRACTS 6.3 and 6.4. */
export function getOpenState(hours: Hours | null, now: EpochMs): OpenState {
  if (hours === null || !isInstant(now)) return { kind: "unknown" };
  const today = bangkokDay(now);
  const special = new Map(hours.special.map((s) => [dayOfDate(s.date), s.intervals]));
  const spans: Span[] = [];
  for (let day = today - 1; day <= today + DAYS_AHEAD; day++) {
    const intervals = special.get(day) ?? hours.weekly[weekdayOf(day)];
    for (const i of intervals) spans.push(spanOn(day, i));
  }
  const merged = merge(spans);
  const rangeEnd = startOfDay(today + DAYS_AHEAD + 1);
  const current = merged.find((s) => s.start <= now && now < s.end);
  if (current) return { kind: "open", changesAt: current.end < rangeEnd ? current.end : null };
  return { kind: "closed", changesAt: merged.find((s) => s.start > now)?.start ?? null };
}
