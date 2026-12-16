import type { EpochMs } from "../contracts/index.ts";

const BANGKOK_OFFSET_MS = 7 * 3_600_000; // all year
const pad = (n: number): string => String(n).padStart(2, "0");

/** YYYY-MM-DD in Bangkok, whatever the device's time zone. */
export function bangkokDate(t: EpochMs): string {
  const d = new Date(t + BANGKOK_OFFSET_MS);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** YYYY-MM-DD HH:MM in Bangkok. */
export function bangkokDateTime(t: EpochMs): string {
  const d = new Date(t + BANGKOK_OFFSET_MS);
  return `${bangkokDate(t)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}
