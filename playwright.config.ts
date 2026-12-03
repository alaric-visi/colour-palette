import { defineConfig, devices } from "@playwright/test";

const PORT = 4173;

/**
 * End-to-end, accessibility and visual tests run against the production build
 * (offline support only exists there). Visual snapshot tests are tagged @visual and
 * run in their own project: their baselines are generated in CI, on Linux, by the
 * "Update visual baselines" workflow, so they match the CI browser exactly.
 */
export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"]],
  snapshotPathTemplate: "{testDir}/__screenshots__/{testFilePath}/{arg}{ext}",
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: "disabled" } },
  use: {
    baseURL: `http://localhost:${PORT}/`,
    locale: "en-GB",
    trace: "retain-on-failure",
    // Lets you run against an existing Chromium (e.g. where downloads are blocked).
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } }, grepInvert: /@visual|@mobile/ },
    { name: "mobile", use: { ...devices["Pixel 7"] }, grep: /@mobile/, grepInvert: /@visual/ },
    { name: "visual", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } }, grep: /@visual/ },
  ],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
