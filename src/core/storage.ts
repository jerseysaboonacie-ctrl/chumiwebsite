import type { KeyValueStore, Result, StoreKey, StoreRead, StoreWriteError } from "../contracts/index.ts";

type Envelope = { readonly kind: "ok"; readonly data: unknown } | { readonly kind: "corrupt" } | { readonly kind: "newer" };

/** Reads `{"v": <int>, "data": ...}`. Nothing of a newer envelope but its version is looked at. */
function openEnvelope(raw: string, version: number): Envelope {
  let x: unknown;
  try { x = JSON.parse(raw); } catch { return { kind: "corrupt" }; }
  if (x === null || typeof x !== "object" || Array.isArray(x) || !("v" in x)) return { kind: "corrupt" };
  const v = x.v;
  if (typeof v !== "number" || !Number.isInteger(v)) return { kind: "corrupt" };
  if (v > version) return { kind: "newer" };
  if (v !== version || !("data" in x) || Object.keys(x).length !== 2) return { kind: "corrupt" };
  return { kind: "ok", data: x.data };
}

export function readVersioned<T>(s: KeyValueStore | null, key: StoreKey, version: number,
  parse: (x: unknown) => Result<{ value: T; dropped: number }, unknown>): StoreRead<T> {
  if (s === null) return { kind: "unavailable" };
  let raw: string | null;
  try { raw = s.get(key); } catch { return { kind: "unavailable" }; }
  if (raw === null) return { kind: "absent" };
  const env = openEnvelope(raw, version);
  if (env.kind !== "ok") return env;
  try {
    const r = parse(env.data);
    return r.ok ? { kind: "ok", value: r.value.value, dropped: r.value.dropped } : { kind: "corrupt" };
  } catch {
    return { kind: "corrupt" };
  }
}

/** Names used by browsers for a full store: the standard one, then Firefox's old one. */
function isQuota(e: unknown): boolean {
  if (e === null || typeof e !== "object" || !("name" in e)) return false;
  return e.name === "QuotaExceededError" || e.name === "NS_ERROR_DOM_QUOTA_REACHED";
}

export function writeVersioned(s: KeyValueStore | null, key: StoreKey, version: number, data: unknown): Result<void, StoreWriteError> {
  if (s === null) return { ok: false, error: "unavailable" };
  try {
    // Read first: a newer version must be found before it is overwritten.
    const old = s.get(key);
    if (old !== null && openEnvelope(old, version).kind === "newer") return { ok: false, error: "newer" };
    // Undefined when the data has no JSON form: writing it would leave an envelope that no read accepts.
    const json: string | undefined = JSON.stringify(data);
    if (json === undefined) return { ok: false, error: "unavailable" };
    s.set(key, `{"v":${version},"data":${json}}`);
    return { ok: true, value: undefined };
  } catch (e) {
    return { ok: false, error: isQuota(e) ? "quota" : "unavailable" };
  }
}
