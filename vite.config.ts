import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fixtureGuard } from "./scripts/fixture-guard.ts";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { defineConfig } from "vite";

const root = import.meta.dirname;
const kindOf = (mode: string) => (mode === "e2e" ? "test" : mode === "preview" ? "preview" : "final");

export default defineConfig(({ mode }) => {
  const kind = kindOf(mode);
  const dir = kind === "test" ? "tests/fixtures/content" : "src/content";
  const menu = resolve(root, dir, "menu.json"), shop = resolve(root, dir, "shop.json");
  const read = (p: string) => (existsSync(p) ? readFileSync(p) : Buffer.alloc(0));
  const revision = createHash("sha256").update(Buffer.concat([read(menu), Buffer.from("\n"), read(shop)])).digest("hex").slice(0, 12);
  return {
    plugins: [fixtureGuard(kind), react(), tailwind()],
    resolve: { alias: { "@content-data": resolve(root, dir) } },
    define: { __BUILD__: JSON.stringify(kind), __CONTENT_REVISION__: JSON.stringify(revision) },
    build: { outDir: "dist", emptyOutDir: true },
    server: { port: 5173 },
  };
});
