import type { Lang, Result, Strings, ValidationIssue } from "../contracts/index.ts";
import { Checker, isRecord, join } from "./check.ts";

/** The set of `{name}` placeholders, as one comparable text. */
const placeholders = (s: string): string => JSON.stringify([...new Set(s.match(/\{[^{}]*\}/g))].sort());

/** CONTRACTS 11.1. An issue's path is the language, then the key (which may contain dots). */
export function validateStrings(th: unknown, en: unknown): Result<Record<Lang, Strings>, ValidationIssue[]> {
  const c = new Checker("strings");
  const read = (lang: Lang, x: unknown): Map<string, string> | undefined => {
    if (!isRecord(x)) return c.add(lang, "shape");
    const out = new Map<string, string>();
    for (const key of Object.keys(x)) {
      const path = join(lang, key), s = x[key];
      out.set(key, typeof s === "string" ? s : "");
      if (typeof s !== "string") c.add(path, "shape");
      else if (s.trim() === "") c.add(path, "missing_language");
      else if (s !== s.trim() || s !== s.normalize("NFC") || /[\n\v\f\r\u0085\u2028\u2029]/.test(s)) c.add(path, "bad_text");
    }
    return out;
  };
  const a = read("th", th), b = read("en", en);
  if (!a || !b) return { ok: false, error: c.issues };
  for (const key of b.keys()) if (!a.has(key)) c.add(join("th", key), "missing_key");
  for (const [key, s] of a) {
    const other = b.get(key);
    if (other === undefined) c.add(join("en", key), "missing_key");
    else if (placeholders(s) !== placeholders(other)) c.add(join("en", key), "bad_placeholders");
  }
  return c.issues.length > 0 ? { ok: false, error: c.issues } : { ok: true, value: { th: Object.fromEntries(a), en: Object.fromEntries(b) } };
}
