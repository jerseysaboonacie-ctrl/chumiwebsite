import { realpathSync } from "node:fs";
import { relative, resolve, sep } from "node:path";
import type { Plugin } from "vite";

/** Only the e2e build (kind "test") may bundle anything under tests/, and it may only write to dist-e2e. */
export function fixtureGuard(kind: string): Plugin {
  let root = process.cwd();
  const real = (p: string) => { try { return realpathSync(p); } catch { return p; } };
  const underTests = (id: string): string | null => {
    const file = real((id.replace(/^\0+/, "").replace(/^\/@fs\//, "/").split(/[?#]/)[0] ?? ""));
    const rel = relative(root, file);
    return rel === "tests" || rel.startsWith(`tests${sep}`) ? rel : null;
  };
  return {
    name: "chumi-fixture-guard",
    enforce: "pre",
    configResolved(c) {
      root = real(c.root);
      if (c.command !== "build") return;
      const out = resolve(c.root, c.build.outDir);
      const want = resolve(c.root, kind === "test" ? "dist-e2e" : kind === "preview" ? "dist-preview" : "dist");
      if (out === want) return;
      if (kind === "test") throw new Error(`chumi-build: e2e-output-folder ${c.build.outDir}`);
      throw new Error(`chumi-build: output-folder ${kind} must write to ${relative(c.root, want)}`);
    },
    async resolveId(source, importer, options) {
      if (kind === "test") return null;
      const r = await this.resolve(source, importer, { ...options, skipSelf: true });
      const bad = r ? underTests(r.id) : null;
      if (bad) this.error(`chumi-build: fixture-import ${bad}`);
      return null;
    },
    load(id) {
      if (kind === "test") return null;
      const bad = underTests(id);
      if (bad) this.error(`chumi-build: fixture-import ${bad}`);
      return null;
    },
    generateBundle() {
      if (kind === "test") return;
      for (const id of this.getModuleIds()) {
        const bad = underTests(id);
        if (bad) this.error(`chumi-build: fixture-import ${bad}`);
      }
    },
  };
}
