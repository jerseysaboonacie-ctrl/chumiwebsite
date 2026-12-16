import { resolve } from "node:path";
import { defineConfig } from "vitest/config";
import base from "./vite.config.ts";
const cfg = (base as (e: { mode: string; command: string }) => Record<string, unknown>)({ mode: "e2e", command: "serve" }) as { resolve: object; define: Record<string, string> };
export default defineConfig({
  resolve: { alias: { "@content-data": resolve(import.meta.dirname, "tests/fixtures/content") } },
  define: cfg.define,
  test: { environment: "node", include: ["tests/unit/**/*.test.ts", "tests/unit/**/*.test.tsx"], passWithNoTests: false, testTimeout: 10000 },
});
