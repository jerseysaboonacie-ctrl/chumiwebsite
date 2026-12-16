import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "tests/e2e", fullyParallel: true, workers: 4, retries: 0, forbidOnly: true, reporter: [["list"]],
  expect: { timeout: 4000 }, timeout: 20000,
  use: { baseURL: "http://127.0.0.1:4317", timezoneId: "Asia/Bangkok", trace: "off" },
  projects: [{ name: "phone", use: { ...devices["Pixel 5"] } }],
  webServer: { command: "npx vite build --mode e2e --outDir dist-e2e && npx vite preview --mode e2e --outDir dist-e2e --host 127.0.0.1 --port 4317 --strictPort", url: "http://127.0.0.1:4317/", reuseExistingServer: false, timeout: 120000 },
});
