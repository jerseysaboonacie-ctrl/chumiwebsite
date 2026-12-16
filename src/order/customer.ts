import { sanitiseText } from "../core/index.ts";
import type { Result } from "../contracts/index.ts";

export const CAP_CUSTOMER_NAME = 40;
export const CAP_ADDRESS = 200;
export const CAP_NOTE = 200;

/** Sanitised text of 1..cap code points, or null. Nothing is ever cut off. */
export function customerText(s: string, cap: number): string | null {
  const clean = sanitiseText(s);
  const length = Array.from(clean).length;
  return length >= 1 && length <= cap ? clean : null;
}

const THAI_ZERO = 0x0e50;

/** CONTRACTS 4.5. */
export function normalisePhone(s: string): Result<string, "bad_phone"> {
  const bad = { ok: false, error: "bad_phone" } as const;
  const ascii = s.replace(/[๐-๙]/g, (c) => String(c.charCodeAt(0) - THAI_ZERO));
  if (!/^ *\+?[0-9 ()-]*$/.test(ascii)) return bad;
  const bare = ascii.replace(/[ ()-]/g, "");
  const phone = bare.startsWith("+66") ? `0${bare.slice(3)}` : bare;
  return /^(?:0[0-9]{8,9}|\+[0-9]{8,15})$/.test(phone) ? { ok: true, value: phone } : bad;
}
