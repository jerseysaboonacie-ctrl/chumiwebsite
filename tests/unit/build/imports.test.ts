import { describe, expect, test } from "vitest";
import { accepted, build, buildPreview, fresh, guardBuilt, refused, SAY, TIME, vite } from "./build.ts";

describe("B-01 clean builds with the draft menu", TIME, () => {
  test("[B-01] npm run build", () => { const c = fresh(); accepted(build(c)); expect(c.has("dist/index.html")).toBe(true); expect(c.has("dist-preview")).toBe(false); expect(c.has("dist/404.html")).toBe(false); });
  test("[B-01] npm run build:preview", () => { const c = fresh(); accepted(buildPreview(c)); expect(c.has("dist-preview/index.html")).toBe(true); expect(c.has("dist")).toBe(false); });
});

describe("B-02 a production build never includes a test file", TIME, () => {
  const IMPORTS: [string, string][] = [
    ["a fixture", 'import fx from "../../tests/fixtures/content/menu.json"; console.log(fx);'],
    ["a fixture, dynamically", 'import("../../tests/fixtures/content/shop.json").then(console.log);'],
    ["a fixture as raw text", 'import fx from "../../tests/fixtures/content/menu.json?raw"; console.log(fx);'],
    ["a fixture as a URL", 'import fx from "../../tests/fixtures/content/menu.json?url"; console.log(fx);'],
    ["a fixture through a glob", 'console.log(import.meta.glob("../../tests/fixtures/content/*.json", { eager: true }));'],
    ["a harness file", 'import "../../tests/harness/map.tsx";'],
  ];
  for (const mode of ["final", "preview"] as const) for (const [name, code] of IMPORTS) test(`[B-02] ${mode}: ${name}`, () => {
    const c = fresh();
    guardBuilt(c);
    c.append("src/app/main.tsx", code);
    refused(mode === "final" ? vite(c) : vite(c, "--mode", "preview", "--outDir", "dist-preview"), SAY.fixtureImport, "tests/");
  });
  test("[B-02] (control) without such an import both builds work, and e2e may use fixtures", () => {
    const c = fresh();
    guardBuilt(c);
    accepted(vite(c));
    accepted(vite(c, "--mode", "preview", "--outDir", "dist-preview"));
    accepted(vite(c, "--mode", "e2e", "--outDir", "dist-e2e"));
  });
  test("[B-02] the whole build command stops too", () => {
    const c = fresh();
    c.append("src/app/main.tsx", IMPORTS[0]![1]);
    refused(build(c), SAY.fixtureImport, "tests/");
  });
});

describe("B-04 an e2e build writes only to dist-e2e", TIME, () => {
  for (const args of [["--outDir", "dist"], ["--outDir", "dist-preview"], [], ["--outDir", "./dist/"], ["--outDir", "dist/dist-e2e"], ["--outDir", "elsewhere"]]) test(`[B-04] ${args.join(" ") || "no outDir"}`, () => {
    const c = fresh();
    guardBuilt(c);
    refused(vite(c, "--mode", "e2e", ...args), SAY.e2eFolder);
    expect([...c.files("dist"), ...c.files("dist-preview"), ...c.files("elsewhere")]).toEqual([]);
  });
  test("[B-04] (control) dist-e2e works", () => { const c = fresh(); guardBuilt(c); accepted(vite(c, "--mode", "e2e", "--outDir", "dist-e2e")); expect(c.has("dist-e2e/index.html")).toBe(true); });
});
