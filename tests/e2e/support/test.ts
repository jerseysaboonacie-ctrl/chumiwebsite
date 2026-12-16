import { test as base, expect, type Page } from "@playwright/test";
import { PNG } from "pngjs";
import { closeSites, type Site, siteFor, type SiteSpec } from "./site.ts";

/** Everything that left the page, and everything that went wrong in it. */
export class World {
  readonly line: string[] = [];
  readonly maps: string[] = [];
  readonly grab: string[] = [];
  readonly tiles: string[] = [];
  readonly unexpected: string[] = [];
  readonly errors: string[] = [];
  /** What the tile stub does: answer, refuse, or never answer. */
  tileMode: "ok" | "fail" | "hang" = "ok";
  /** Set by tests that cause a failed load on purpose. */
  errorsExpected = false;
}
const grey = (() => { const p = new PNG({ width: 256, height: 256 }); p.data.fill(0xcc); return PNG.sync.write(p); })();
// A Tuesday, 12:00:05 in Bangkok: the fixture shop is open 10:00 to 20:00. The clock runs on from there, so Leaflet's timers work.
export const TUESDAY_NOON = "2026-12-01T12:00:05+07:00";

interface Options { site: SiteSpec; now: string | null }
export const test = base.extend<Options & { built: Site; world: World }, { sites: void }>({
  site: [{ kind: "e2e" }, { option: true }],
  now: [TUESDAY_NOON, { option: true }],
  contextOptions: { serviceWorkers: "block" },
  sites: [async ({ browserName: _b }, use) => { void _b; await use(); await closeSites(); }, { scope: "worker", auto: true }],
  built: [async ({ site }, use) => { await use(await siteFor(site)); }, { timeout: 150_000 }],
  baseURL: async ({ built }, use) => { await use(built.origin); },
  world: [async ({ context, built, now }, use) => {
    const w = new World();
    await context.route(() => true, async (route) => {
      const url = route.request().url(), u = new URL(url);
      if (u.protocol === "data:" || u.protocol === "blob:" || u.origin === built.origin) return route.continue();
      if ((u.origin === "https://zzfix.invalid" || u.origin === "https://tiles.invalid") && /^\/(ZZFIX|t)\/.*\.png$/.test(u.pathname)) {
        w.tiles.push(url);
        if (w.tileMode === "ok") return route.fulfill({ contentType: "image/png", body: grey });
        return w.tileMode === "fail" ? route.abort("failed") : undefined;
      }
      // 204 leaves the page where it is, as when the phone hands the link to an app.
      const nav = route.request().isNavigationRequest();
      if (nav && u.hostname === "line.me") { w.line.push(url); return route.fulfill({ status: 204 }); }
      if (nav && u.hostname === "app.grab.com") { w.grab.push(url); return route.fulfill({ status: 204 }); }
      if (nav && u.hostname === "www.google.com" && u.pathname.startsWith("/maps/")) { w.maps.push(url); return route.fulfill({ status: 204 }); }
      w.unexpected.push(`${route.request().method()} ${url}`);
      return route.abort("blockedbyclient");
    });
    await context.routeWebSocket(() => true, (ws) => { w.unexpected.push(`WebSocket ${ws.url()}`); void ws.close(); });
    context.on("console", (m) => { if (m.type() === "error") w.errors.push(`console: ${m.text()} (${m.location().url})`); });
    context.on("weberror", (e) => { w.errors.push(`page: ${e.error().stack ?? e.error().message}`); });
    if (now !== null) await context.clock.install({ time: new Date(now) });
    await use(w);
    expect(w.unexpected, "requests outside the local server").toEqual([]);
    if (!w.errorsExpected) expect(w.errors, "console errors and unhandled rejections (E-17)").toEqual([]);
  }, { auto: true }],
});
export { expect };
export type { Page };
