import type { KeyValueStore } from "../../../src/contracts/index.ts";

export interface FakeStore extends KeyValueStore { data: Map<string, string>; snapshot(): Record<string, string> }
export function fakeStore(init: Record<string, string> = {}): FakeStore {
  const data = new Map(Object.entries(init));
  return {
    data,
    get: (k) => data.get(k) ?? null,
    set: (k, v) => { data.set(k, v); },
    remove: (k) => { data.delete(k); },
    keys: () => [...data.keys()],
    snapshot: () => Object.fromEntries([...data.entries()].sort(([a], [b]) => (a < b ? -1 : 1))),
  };
}
type Op = "get" | "set" | "remove" | "keys";
export function throwing(base: KeyValueStore, ops: readonly Op[], name = "SecurityError"): KeyValueStore {
  const boom = (): never => { const e = new Error(name); e.name = name; throw e; };
  return {
    get: ops.includes("get") ? boom : (k) => base.get(k),
    set: ops.includes("set") ? boom : (k, v) => base.set(k, v),
    remove: ops.includes("remove") ? boom : (k) => base.remove(k),
    keys: ops.includes("keys") ? boom : () => base.keys(),
  };
}
/** Walks parsed JSON and returns the first object that satisfies `test`: independent of the envelope's inner shape. */
export function findObject(x: unknown, test: (o: Record<string, unknown>) => boolean): Record<string, unknown> | null {
  if (x === null || typeof x !== "object") return null;
  if (!Array.isArray(x) && test(x as Record<string, unknown>)) return x as Record<string, unknown>;
  for (const v of Object.values(x)) {
    const hit = findObject(v, test);
    if (hit) return hit;
  }
  return null;
}
