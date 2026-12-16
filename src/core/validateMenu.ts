import type { Id, Menu, MenuIssueCode, Profile, Result, ValidationIssue } from "../contracts/index.ts";
import { CAP_DESCRIPTION, CAP_NAME, Checker, join } from "./check.ts";
import type { Fields, Read, Reader } from "./check.ts";

const MAX_VARIANTS = 12;
const isId = (s: string): boolean => s.length <= 48 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s);

/** CONTRACTS 2.1. */
export function validateMenu(raw: unknown, p: Profile): Result<Menu, ValidationIssue[]> {
  const c = new Checker("menu");
  const bad = (path: string, code: MenuIssueCode): undefined => c.add(path, code);
  const name = c.bilingual(CAP_NAME);
  const description = c.orNull(c.bilingual(CAP_DESCRIPTION));

  /** A malformed ID is reported and still returned, so that what refers to it is not reported as well. */
  const id: Reader<Id> = (x, path) => {
    if (typeof x !== "string") return bad(path, "shape");
    if (!isId(x)) bad(path, "bad_id");
    return x;
  };
  const profileId: Reader<Id> = (x, path) => {
    const v = id(x, path);
    if (v !== undefined && v.startsWith("test-") !== (p === "test")) bad(path, "test_data");
    return v;
  };
  const ref: Reader<Id> = c.string("shape", () => true);
  const number: Reader<number> = (x, path) => (typeof x === "number" ? x : bad(path, "shape"));
  const uniqueIds = (xs: Read<readonly Read<{ readonly id: Read<Id> }>[]>, path: string): void =>
    c.unique((xs ?? []).map((x) => x?.id), (i) => join(join(path, i), "id"), "duplicate_id");

  const category = (x: unknown, path: string) => {
    const o = c.record(x, path, ["id", "name"]);
    return o && { id: c.field(o, path, "id", profileId), name: c.field(o, path, "name", name) };
  };
  const option = (x: unknown, path: string) => {
    const o = c.record(x, path, ["id", "label", "description", "deltaSatang", "available"]);
    return o && {
      id: c.field(o, path, "id", id), label: c.field(o, path, "label", name), description: c.field(o, path, "description", description),
      deltaSatang: c.field(o, path, "deltaSatang", c.orNull(c.money)), available: c.field(o, path, "available", c.boolean),
    };
  };
  const group = (x: unknown, path: string) => {
    const o = c.record(x, path, ["id", "label", "selection", "min", "max", "options"]);
    if (!o) return undefined;
    const g = {
      id: c.field(o, path, "id", profileId), label: c.field(o, path, "label", name),
      selection: c.field(o, path, "selection", c.oneOf("single", "multi")),
      min: c.field(o, path, "min", number), max: c.field(o, path, "max", number),
      options: c.field(o, path, "options", (xs, at) => c.list(xs, at, option)),
    };
    uniqueIds(g.options, join(path, "options"));
    if (g.options?.length === 0) bad(join(path, "options"), "empty");
    if (!boundsHold(g.min, g.max, g.options?.length, g.selection)) bad(path, "bad_min_max");
    return g;
  };
  const variant = (x: unknown, path: string) => {
    const o = c.record(x, path, ["id", "label", "priceSatang", "available"]);
    return o && {
      id: c.field(o, path, "id", id), label: c.field(o, path, "label", c.orNull(name)),
      priceSatang: c.field(o, path, "priceSatang", c.orNull(c.money)), available: c.field(o, path, "available", c.boolean),
    };
  };
  const binding = (x: unknown, path: string) => {
    const o = c.record(x, path, ["groupId", "variantIds"]);
    return o && {
      groupId: c.field(o, path, "groupId", ref),
      variantIds: c.field(o, path, "variantIds", c.orNull((xs, at) => c.list(xs, at, ref))),
    };
  };
  const item = (x: unknown, path: string) => {
    const o: Read<Fields> = c.record(x, path, ["id", "categoryId", "name", "description", "available", "variants", "optionGroups"]);
    if (!o) return undefined;
    const it = {
      id: c.field(o, path, "id", profileId), categoryId: c.field(o, path, "categoryId", ref),
      name: c.field(o, path, "name", name), description: c.field(o, path, "description", description),
      available: c.field(o, path, "available", c.boolean),
      variants: c.field(o, path, "variants", (xs, at) => c.list(xs, at, variant)),
      optionGroups: c.field(o, path, "optionGroups", (xs, at) => c.list(xs, at, binding)),
    };
    const { variants, optionGroups } = it;
    const variantsPath = join(path, "variants"), groupsPath = join(path, "optionGroups");
    if (variants) {
      if (variants.length < 1 || variants.length > MAX_VARIANTS) bad(variantsPath, "shape");
      uniqueIds(variants, variantsPath);
      if (variants.length > 1) variants.forEach((v, i) => { if (v?.label === null) bad(join(join(variantsPath, i), "label"), "label_required"); });
    }
    if (optionGroups) {
      c.unique(optionGroups.map((b) => b?.groupId), (i) => join(join(groupsPath, i), "groupId"), "duplicate_ref");
      const known = variants && new Set(variants.map((v) => v?.id));
      optionGroups.forEach((b, i) => {
        const ids = b?.variantIds;
        if (!ids) return;
        const at = join(join(groupsPath, i), "variantIds");
        if (ids.length === 0) bad(at, "duplicate_ref");
        c.unique(ids, (j) => join(at, j), "duplicate_ref");
        ids.forEach((v, j) => { if (v !== undefined && known && !known.has(v)) bad(join(at, j), "unknown_ref"); });
      });
    }
    return it;
  };

  const root = c.record(raw, "", ["schemaVersion", "ownerApprovedOn", "categories", "optionGroups", "items"]);
  if (!root) return { ok: false, error: c.issues };
  const menu = {
    schemaVersion: c.field(root, "", "schemaVersion", c.schemaVersion),
    ownerApprovedOn: c.field(root, "", "ownerApprovedOn", c.orNull(c.date)),
    categories: c.field(root, "", "categories", (xs, at) => c.list(xs, at, category)),
    optionGroups: c.field(root, "", "optionGroups", (xs, at) => c.list(xs, at, group)),
    items: c.field(root, "", "items", (xs, at) => c.list(xs, at, item)),
  };
  const { categories, optionGroups, items } = menu;
  uniqueIds(categories, "categories");
  uniqueIds(optionGroups, "optionGroups");
  uniqueIds(items, "items");

  // References into a list that is itself unreadable are not reported a second time.
  const categoryIds = categories && new Set(categories.map((x) => x?.id));
  const groupIds = optionGroups && new Set(optionGroups.map((x) => x?.id));
  items?.forEach((it, i) => {
    const path = join("items", i);
    if (it?.categoryId !== undefined && categoryIds && !categoryIds.has(it.categoryId)) bad(join(path, "categoryId"), "unknown_ref");
    it?.optionGroups?.forEach((b, j) => {
      if (b?.groupId !== undefined && groupIds && !groupIds.has(b.groupId)) bad(`${path}.optionGroups.${j}.groupId`, "unknown_ref");
    });
  });
  if (items) {
    const used = new Set(items.map((it) => it?.categoryId));
    categories?.forEach((x, i) => { if (x?.id !== undefined && !used.has(x.id)) bad(join("categories", i), "empty"); });
  }
  return c.issues.length > 0 ? { ok: false, error: c.issues } : { ok: true, value: menu as Menu };
}

/** Values that could not be read were reported already, so they break no bound here. */
function boundsHold(min: Read<number>, max: Read<number>, count: Read<number>, selection: Read<"single" | "multi">): boolean {
  if (min !== undefined && (!Number.isInteger(min) || min < 0)) return false;
  if (max !== undefined && (!Number.isInteger(max) || max < 1)) return false;
  if (max !== undefined && count !== undefined && max > count) return false;
  if (max !== undefined && selection === "single" && max !== 1) return false;
  return min === undefined || max === undefined || min <= max;
}
