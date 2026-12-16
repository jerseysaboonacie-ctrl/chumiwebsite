import type { PromptPayError, PromptPayTarget, Result } from "../contracts/index.ts";

/** CONTRACTS 7.1. The order of the checks is part of the contract. */
export function normaliseTarget(input: string): Result<PromptPayTarget, PromptPayError> {
  if (!/^\+?[0-9](?:[ -]?[0-9])*$/.test(input)) return { ok: false, error: "bad_characters" };
  const d = input.replace(/[^0-9]/g, "");
  if (/^66[1-9][0-9]{8}$/.test(d)) return { ok: true, value: { tag: "01", value: `00${d}` } };
  if (input.startsWith("+")) return { ok: false, error: "bad_length" };
  if (/^0[0-9]{9}$/.test(d)) return { ok: true, value: { tag: "01", value: `0066${d.slice(1)}` } };
  if (d.length === 13) {
    return d.startsWith("0066") ? { ok: false, error: "ambiguous" } : { ok: true, value: { tag: "02", value: d } };
  }
  if (d.length === 15) return { ok: true, value: { tag: "03", value: d } };
  return { ok: false, error: "bad_length" };
}

/** CONTRACTS 8.3. The order of the steps is part of the contract. */
export function sanitiseText(s: string): string {
  return s
    .replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, " ")
    .replace(/[\p{Cf}\p{Co}\p{Cs}]/gu, "")
    .normalize("NFC")
    .replace(/\s+/gu, " ")
    .replace(/["\u201c\u201d\u201e\u201f\u00ab\u00bb\uff02\u2033]/gu, "'")
    .replace(/(\p{M}{4})\p{M}+/gu, "$1")
    .trim();
}
