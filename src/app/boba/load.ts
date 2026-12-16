import type * as Boba from "./index.ts";

export type BobaModule = typeof Boba;
let loading: Promise<BobaModule> | null = null;
let probe: boolean | null = null;

/** The one entry-side door to three: nothing is downloaded until this is called. */
export const loadBoba = (): Promise<BobaModule> => (loading ??= import("./index.ts"));

/** Not reduced motion, not data saver, and a WebGL2 context on a real GPU can be made (software drawing is too slow; probed once, then given back). */
export function canRun(): boolean {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true) return false;
  if (probe === null) {
    const forced = __BUILD__ !== "final" && new URLSearchParams(location.search).get("gpu") === "force";
    const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: !forced });
    const info = gl?.getExtension("WEBGL_debug_renderer_info"), name = gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
    probe = gl !== null && (forced || !/swiftshader|llvmpipe|software|basic render/i.test(name));
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  }
  return probe;
}
