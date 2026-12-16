import type { Interval, LatLng, Profile, Result, Shop, ValidationIssue, Weekday } from "../contracts/index.ts";
import { CAP_DESCRIPTION, CAP_NAME, Checker, isRecord, join } from "./check.ts";
import type { Read, Reader } from "./check.ts";
import { normaliseTarget } from "./text.ts";

const WEEKDAYS: readonly Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const MAX_ZOOM = 22;
const CAP_CONTACT = 120;

/** https, a host without user name or password, then printable ASCII that no browser rewrites. `{` and `}` are for tile templates. */
const HTTPS_URL = /^https:\/\/[A-Za-z0-9{][A-Za-z0-9{}.-]*(?::[0-9]{1,5})?(?:[/?#][^\s\\"<>`\u0000-\u001f\u007f-\uffff]*)?$/;
const isHttpsUrl = (s: string): boolean => HTTPS_URL.test(s);
const isTileUrl = (s: string): boolean => isHttpsUrl(s) && ["{z}", "{x}", "{y}"].every((part) => s.includes(part));

const CLOCK = /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;
const crosses = (i: Interval): boolean => i.close < i.open; // both are zero-padded, so text order is time order

/** CONTRACTS 6.2 within one day: sorted, non-overlapping, and only the last interval may cross midnight. */
function dayHolds(day: readonly Interval[]): boolean {
  return day.every((x, i) => {
    const next = day[i + 1];
    return next === undefined || (!crosses(x) && x.close <= next.open);
  });
}

/**
 * CONTRACTS 3.1. The profile changes nothing here: IDs are checked by scripts/check-dist.mjs (3.2).
 * 2.1 has no codes for these rules, so phone, coordinates and the like have codes of their own.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- the profile is part of the signature
export function validateShop(raw: unknown, p: Profile): Result<Shop, ValidationIssue[]> {
  const c = new Checker("shop");
  const name = c.bilingual(CAP_NAME);
  const target = c.string("bad_target", (s) => normaliseTarget(s).ok);
  const accountName = c.text(CAP_NAME);

  const location: Reader<LatLng> = (x, path) => {
    const o = c.record(x, path, ["lat", "lng"]);
    if (!o) return undefined;
    const within = (limit: number): Reader<number> => (v, at) => {
      if (typeof v !== "number") return c.add(at, "shape");
      return Math.abs(v) <= limit ? v : c.add(at, "bad_location"); // NaN fails too
    };
    const lat = c.field(o, path, "lat", within(90)), lng = c.field(o, path, "lng", within(180));
    if (lat === undefined || lng === undefined) return undefined;
    return lat === 0 && lng === 0 ? c.add(path, "bad_location") : { lat, lng };
  };

  const interval: Reader<Interval> = (x, path) => {
    const o = c.record(x, path, ["open", "close"]);
    if (!o) return undefined;
    const open = c.field(o, path, "open", c.string("bad_time", (s) => CLOCK.test(s)));
    const close = c.field(o, path, "close", c.string("bad_time", (s) => s === "24:00" || CLOCK.test(s)));
    if (open === undefined || close === undefined) return undefined;
    return open === close ? c.add(path, "bad_interval") : { open, close };
  };
  /** Undefined when an interval could not be read. */
  const day: Reader<readonly Interval[]> = (x, path) => {
    const list = c.list(x, path, interval);
    const good = list?.filter((i) => i !== undefined);
    if (good === undefined || good.length !== list?.length) return undefined;
    if (!dayHolds(good)) c.add(path, "bad_intervals");
    return good;
  };
  const weekly = (x: unknown, path: string) => {
    const o = c.record(x, path, WEEKDAYS);
    if (!o) return undefined;
    const days = WEEKDAYS.map((d) => c.field(o, path, d, day));
    WEEKDAYS.forEach((_d, i) => {
      const spill = days[i]?.find(crosses);
      const next = (i + 1) % WEEKDAYS.length;
      if (spill && days[next]?.some((n) => n.open < spill.close)) c.add(join(path, WEEKDAYS[next]!), "bad_intervals");
    });
    return Object.fromEntries(WEEKDAYS.map((d, i) => [d, days[i]]));
  };
  const special = (x: unknown, path: string) => {
    const o = c.record(x, path, ["date", "intervals", "note"]);
    return o && {
      date: c.field(o, path, "date", c.date), intervals: c.field(o, path, "intervals", day),
      note: c.field(o, path, "note", c.orNull(c.bilingual(CAP_DESCRIPTION))),
    };
  };
  const hours = (x: unknown, path: string) => {
    const o = c.record(x, path, ["timezone", "weekly", "special"]);
    if (!o) return undefined;
    const h = {
      timezone: c.field(o, path, "timezone", c.oneOf("Asia/Bangkok")), weekly: c.field(o, path, "weekly", weekly),
      special: c.field(o, path, "special", (xs, at) => c.list(xs, at, special)),
    };
    c.unique((h.special ?? []).map((s) => s?.date), (i) => `${path}.special.${i}.date`, "duplicate_date");
    return h;
  };

  const verified = (x: unknown, path: string) => {
    const o = c.record(x, path, ["on", "target", "accountName"]);
    return o && { on: c.field(o, path, "on", c.date), target: c.field(o, path, "target", target), accountName: c.field(o, path, "accountName", accountName) };
  };
  const promptPay = (x: unknown, path: string) => {
    const o = c.record(x, path, ["target", "accountName", "verified"]);
    return o && {
      target: c.field(o, path, "target", target), accountName: c.field(o, path, "accountName", c.orNull(accountName)),
      verified: c.field(o, path, "verified", c.orNull(verified)),
    };
  };

  const tier = (x: unknown, path: string) => {
    const o = c.record(x, path, ["upToMeters", "feeSatang"]);
    return o && { upToMeters: c.field(o, path, "upToMeters", c.positiveInteger), feeSatang: c.field(o, path, "feeSatang", c.money) };
  };
  const fee = (x: unknown, path: string) => {
    if (!isRecord(x)) return c.add(path, "shape");
    if (x.kind === "flat") {
      c.record(x, path, ["kind", "feeSatang"]);
      return { kind: "flat", feeSatang: c.field(x, path, "feeSatang", c.money) };
    }
    if (x.kind === "tiered") {
      c.record(x, path, ["kind", "tiers"]);
      const tiers = c.field(x, path, "tiers", (xs, at) => c.list(xs, at, tier));
      if (tiers?.some((t, i) => badStep(tiers[i - 1]?.upToMeters, t?.upToMeters)) || tiers?.length === 0) c.add(join(path, "tiers"), "bad_tiers");
      return { kind: "tiered", tiers };
    }
    return c.add(join(path, "kind"), "shape");
  };
  const delivery = (x: unknown, path: string) => {
    const o = c.record(x, path, ["radiusMeters", "minimumSatang", "fee", "cashOnDelivery"]);
    if (!o) return undefined;
    const d = {
      radiusMeters: c.field(o, path, "radiusMeters", c.orNull(c.positiveInteger)),
      minimumSatang: c.field(o, path, "minimumSatang", c.orNull(c.money)),
      fee: c.field(o, path, "fee", c.orNull(fee)), cashOnDelivery: c.field(o, path, "cashOnDelivery", c.orNull(c.boolean)),
    };
    const last = d.fee?.tiers?.at(-1)?.upToMeters;
    if (last !== undefined && d.radiusMeters !== undefined && last !== d.radiusMeters) c.add(`${path}.fee.tiers`, "bad_tiers");
    return d;
  };

  const expiry = (x: unknown, path: string) => {
    if (!isRecord(x)) return c.add(path, "shape");
    if (x.kind === "never") {
      c.record(x, path, ["kind"]);
      return { kind: "never" };
    }
    if (x.kind === "days") {
      c.record(x, path, ["kind", "days"]);
      return { kind: "days", days: c.field(x, path, "days", c.positiveInteger) };
    }
    return c.add(join(path, "kind"), "shape");
  };
  const reward: Reader<number> = (x, path) => {
    const v = c.money(x, path);
    return v === 0 ? c.add(path, "bad_money") : v;
  };
  const loyalty = (x: unknown, path: string) => {
    const o = c.record(x, path, ["earnBasis", "stampsPerUnit", "minSubtotalSatang", "stampsForReward", "rewardSatang", "expiry"]);
    return o && {
      earnBasis: c.field(o, path, "earnBasis", c.orNull(c.oneOf("order", "piece"))),
      stampsPerUnit: c.field(o, path, "stampsPerUnit", c.orNull(c.positiveInteger)),
      minSubtotalSatang: c.field(o, path, "minSubtotalSatang", c.orNull(c.money)),
      stampsForReward: c.field(o, path, "stampsForReward", c.orNull(c.positiveInteger)),
      rewardSatang: c.field(o, path, "rewardSatang", c.orNull(reward)),
      expiry: c.field(o, path, "expiry", c.orNull(expiry)),
    };
  };

  const attribution = (x: unknown, path: string) => {
    const o = c.record(x, path, ["label", "url"]);
    return o && { label: c.field(o, path, "label", c.text(CAP_NAME)), url: c.field(o, path, "url", c.string("bad_url", isHttpsUrl)) };
  };
  const zoom: Reader<number> = (x, path) =>
    (typeof x === "number" && Number.isInteger(x) && x >= 0 && x <= MAX_ZOOM ? x : c.add(path, "bad_zoom"));
  const map = (x: unknown, path: string) => {
    const o = c.record(x, path, ["urlTemplate", "attribution", "minZoom", "maxZoom"]);
    if (!o) return undefined;
    const m = {
      urlTemplate: c.field(o, path, "urlTemplate", c.string("bad_url", isTileUrl)),
      attribution: c.field(o, path, "attribution", (xs, at) => c.list(xs, at, attribution)),
      minZoom: c.field(o, path, "minZoom", zoom), maxZoom: c.field(o, path, "maxZoom", zoom),
    };
    if (m.attribution?.length === 0) c.add(join(path, "attribution"), "empty");
    if (m.minZoom !== undefined && m.maxZoom !== undefined && m.minZoom > m.maxZoom) c.add(join(path, "minZoom"), "bad_zoom");
    return m;
  };
  const privacy = (x: unknown, path: string) => {
    const o = c.record(x, path, ["contact", "noticeApprovedOn"]);
    return o && {
      contact: c.field(o, path, "contact", c.orNull(c.text(CAP_CONTACT))),
      noticeApprovedOn: c.field(o, path, "noticeApprovedOn", c.orNull(c.date)),
    };
  };

  const root = c.record(raw, "", ["schemaVersion", "name", "address", "location", "phone", "hours", "orderingWhenClosed", "lineAccountId",
    "promptPay", "pickupEnabled", "delivery", "loyaltyEnabled", "loyalty", "map", "privacy"]);
  if (!root) return { ok: false, error: c.issues };
  const shop = {
    schemaVersion: c.field(root, "", "schemaVersion", c.schemaVersion),
    name: c.field(root, "", "name", c.orNull(name)),
    address: c.field(root, "", "address", c.orNull(c.bilingual(CAP_DESCRIPTION))),
    location: c.field(root, "", "location", c.orNull(location)),
    phone: c.field(root, "", "phone", c.orNull(c.string("bad_phone", (s) => /^\+[1-9][0-9]{7,14}$/.test(s)))),
    hours: c.field(root, "", "hours", c.orNull(hours)),
    orderingWhenClosed: c.field(root, "", "orderingWhenClosed", c.orNull(c.oneOf("allow", "block"))),
    lineAccountId: c.field(root, "", "lineAccountId", c.orNull(c.string("bad_line_id", (s) => /^@[0-9a-z._-]{1,30}$/.test(s)))),
    promptPay: c.field(root, "", "promptPay", c.orNull(promptPay)),
    pickupEnabled: c.field(root, "", "pickupEnabled", c.orNull(c.boolean)),
    delivery: c.field(root, "", "delivery", delivery),
    loyaltyEnabled: c.field(root, "", "loyaltyEnabled", c.orNull(c.boolean)),
    loyalty: c.field(root, "", "loyalty", loyalty),
    map: c.field(root, "", "map", c.orNull(map)),
    privacy: c.field(root, "", "privacy", privacy),
  };
  return c.issues.length > 0 ? { ok: false, error: c.issues } : { ok: true, value: shop as unknown as Shop };
}

/** Strictly ascending. A distance that could not be read was reported already. */
const badStep = (before: Read<number>, here: Read<number>): boolean => before !== undefined && here !== undefined && here <= before;
