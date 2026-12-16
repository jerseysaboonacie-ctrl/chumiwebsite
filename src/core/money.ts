import { MAX_QTY, MAX_SATANG } from "../contracts/index.ts";
import type { Lang, MoneyError, Result, Satang } from "../contracts/index.ts";

export function toSatang(n: unknown): Result<Satang, MoneyError> {
  if (typeof n !== "number" || !Number.isInteger(n)) return { ok: false, error: "not_integer" };
  if (n < 0) return { ok: false, error: "negative" };
  if (n > MAX_SATANG) return { ok: false, error: "overflow" };
  return { ok: true, value: (n === 0 ? 0 : n) as Satang }; // -0 becomes 0
}

/** The operands are checked as well, so that an unchecked fraction cannot turn into an integer result. */
function combine(a: Satang, b: Satang, op: (x: number, y: number) => number): Result<Satang, MoneyError> {
  const x = toSatang(a);
  if (!x.ok) return x;
  const y = toSatang(b);
  if (!y.ok) return y;
  return toSatang(op(x.value, y.value));
}

export function addSatang(a: Satang, b: Satang): Result<Satang, MoneyError> {
  return combine(a, b, (x, y) => x + y);
}

export function subSatang(a: Satang, b: Satang): Result<Satang, MoneyError> {
  return combine(a, b, (x, y) => x - y);
}

export function mulSatang(a: Satang, qty: number): Result<Satang, MoneyError> {
  if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) return { ok: false, error: "bad_qty" };
  const x = toSatang(a);
  return x.ok ? toSatang(x.value * qty) : x;
}

function split(s: Satang): { baht: string; satang: string } {
  const rest = s % 100;
  return { baht: String((s - rest) / 100), satang: String(rest).padStart(2, "0") };
}

export function formatPlain(s: Satang): string {
  const { baht, satang } = split(s);
  return `${baht}.${satang}`;
}

export function formatBaht(s: Satang, lang: Lang): string {
  const { baht, satang } = split(s);
  const grouped = baht.replace(/\B(?=(?:[0-9]{3})+$)/g, ",");
  const amount = satang === "00" ? grouped : `${grouped}.${satang}`;
  return lang === "th" ? `${amount} บาท` : `฿${amount}`;
}

export function meetsMinimum(subtotal: Satang, minimum: Satang): boolean {
  return subtotal >= minimum;
}
