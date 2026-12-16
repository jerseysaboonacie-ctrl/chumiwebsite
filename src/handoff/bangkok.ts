import type { EpochMs } from "../contracts/index.ts";

export const MINUTE_MS = 60_000;
export const DAY_MS = 86_400_000;
/** Bangkok is UTC+7 all year. */
const OFFSET_MS = 7 * 60 * MINUTE_MS;
/** The largest instant a Date can hold. */
const MAX_EPOCH_MS = 8_640_000_000_000_000;

/** A finite instant that calendar arithmetic can handle. */
export const isInstant = (t: EpochMs): boolean => Number.isFinite(t) && Math.abs(t) <= MAX_EPOCH_MS;

/** Bangkok dates are counted in days since 1970-01-01, which was a Thursday. */
export const bangkokDay = (t: EpochMs): number => Math.floor((t + OFFSET_MS) / DAY_MS);
export const startOfDay = (day: number): EpochMs => day * DAY_MS - OFFSET_MS;

/** The day number of YYYY-MM-DD. */
export function dayOfDate(date: string): number {
  const [year = NaN, month = NaN, day = NaN] = date.split("-").map(Number);
  return Date.UTC(year, month - 1, day) / DAY_MS;
}

/** YYYY-MM-DD HH:MM in Bangkok. Only UTC getters, so the device time zone has no part in it. */
export function bangkokDateTime(t: EpochMs): string {
  const d = new Date(t + OFFSET_MS);
  const pad = (n: number, width = 2): string => String(n).padStart(width, "0");
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}
