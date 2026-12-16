// The map test page. Built only by the tests, in a temporary copy, into dist-map; it is not part of any site build.
import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  root: import.meta.dirname, publicDir: false, plugins: [react(), tailwind()],
  build: { outDir: resolve(import.meta.dirname, "../../dist-map"), emptyOutDir: true, rollupOptions: { input: { index: resolve(import.meta.dirname, "index.html"), plain: resolve(import.meta.dirname, "plain.html") } } },
});
