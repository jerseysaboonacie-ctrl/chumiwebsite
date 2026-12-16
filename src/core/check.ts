import type { Bilingual, Satang, ValidationIssue } from "../contracts/index.ts";
import { toSatang } from "./money.ts";

/** What a reader returns for a value it has reported. The validators discard the whole result once there is an issue. */
export type Read<T> = T | undefined;
export type Reader<T> = (x: unknown, path: string) => Read<T>;
export type Fields = Readonly<Record<string, unknown>>;

export const CAP_NAME = 80;
export const CAP_DESCRIPTION = 300;

export const isRecord = (x: unknown): x is Fields => x !== null && typeof x === "object" && !Array.isArray(x);
export const join = (path: string, key: string | number): string => (path === "" ? String(key) : `${path}.${key}`);
export const isPositiveInteger = (x: unknown): x is number => Number.isSafeInteger(x) && (x as number) > 0;

/** YYYY-MM-DD and a day that exists. */
export function isRealDate(s: string): boolean {
  const m = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(s);
  if (!m) return false;
  const year = Number(m[1]), month = Number(m[2]), day = Number(m[3]);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return year > 0 && days !== undefined && day >= 1 && day <= days;
}

/** CONTRACTS 2.1 `bad_text`. The cap counts code points. */
function isCleanText(s: string, cap: number): boolean {
  return s === s.trim() && s === s.normalize("NFC") && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(s) && Array.from(s).length <= cap;
}

/** Collects every issue of one file. */
export class Checker {
  readonly issues: ValidationIssue[] = [];
  readonly file: ValidationIssue["file"];
  constructor(file: ValidationIssue["file"]) { this.file = file; }

  add(path: string, code: string): undefined {
    this.issues.push({ file: this.file, path, code });
    return undefined;
  }

  /** An object with exactly these keys. A wrong key is reported, and the remaining fields are still checked. */
  record(x: unknown, path: string, keys: readonly string[]): Read<Fields> {
    if (!isRecord(x)) return this.add(path, "shape");
    for (const k of keys) if (!Object.hasOwn(x, k)) this.add(join(path, k), "shape");
    for (const k of Object.keys(x)) if (!keys.includes(k)) this.add(join(path, k), "shape");
    return x;
  }

  /** A missing field was already reported by `record`. */
  field<T>(o: Fields, path: string, key: string, read: Reader<T>): Read<T> {
    return Object.hasOwn(o, key) ? read(o[key], join(path, key)) : undefined;
  }

  list<T>(x: unknown, path: string, read: Reader<T>): Read<Read<T>[]> {
    if (!Array.isArray(x)) return this.add(path, "shape");
    return Array.from(x, (v: unknown, i) => read(v, join(path, i)));
  }

  orNull<T>(read: Reader<T>): Reader<T | null> {
    return (x, path) => (x === null ? null : read(x, path));
  }

  /** A string matching `test`. Another type is `shape`. */
  string(code: string, test: (s: string) => boolean): Reader<string> {
    return (x, path) => {
      if (typeof x !== "string") return this.add(path, "shape");
      return test(x) ? x : this.add(path, code);
    };
  }

  readonly boolean: Reader<boolean> = (x, path) => (typeof x === "boolean" ? x : this.add(path, "shape"));
  readonly money: Reader<Satang> = (x, path) => {
    const r = toSatang(x);
    return r.ok ? r.value : this.add(path, "bad_money");
  };
  readonly date: Reader<string> = this.string("bad_date", isRealDate);
  readonly positiveInteger: Reader<number> = (x, path) => (isPositiveInteger(x) ? x : this.add(path, "bad_number"));
  readonly schemaVersion: Reader<1> = (x, path) => (x === 1 ? 1 : this.add(path, "shape"));

  oneOf<T extends string>(...allowed: readonly T[]): Reader<T> {
    return (x, path) => allowed.find((a) => a === x) ?? this.add(path, "shape");
  }

  /** Text in one language only. */
  text(cap: number): Reader<string> {
    return this.string("bad_text", (s) => s !== "" && isCleanText(s, cap));
  }

  bilingual(cap: number): Reader<Bilingual> {
    const one: Reader<string> = (x, path) => {
      if (typeof x === "string" && x.trim() === "") return this.add(path, "missing_language");
      return this.text(cap)(x, path);
    };
    return (x, path) => {
      const o = this.record(x, path, ["th", "en"]);
      if (!o) return undefined;
      const th = this.field(o, path, "th", one), en = this.field(o, path, "en", one);
      return th === undefined || en === undefined ? undefined : { th, en };
    };
  }

  /** Reports each value that repeats an earlier one. */
  unique(values: readonly Read<string>[], pathOf: (i: number) => string, code: string): void {
    const seen = new Set<string>();
    values.forEach((v, i) => {
      if (v === undefined) return;
      if (seen.has(v)) this.add(pathOf(i), code);
      seen.add(v);
    });
  }
}
