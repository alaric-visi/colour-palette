import { expect, test } from "@playwright/test";
import { focusPage, open } from "./helpers";

/**
 * Visual regression snapshots @visual. Baselines live in tests/__screenshots__ and are
 * created on Linux in CI by the "Update visual baselines" workflow, so they always match
 * the CI browser. Fixed palettes and reduced motion make the screenshots deterministic.
 */
// No service worker: its "ready to work offline" toast would appear at an unpredictable moment.
test.use({ reducedMotion: "reduce", serviceWorkers: "block" });

for (const scheme of ["light", "dark"] as const) {
  test(`main page, ${scheme} @visual`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await open(page, "?c=ff6936&h=split-complementary");
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot(`main-${scheme}.png`, { fullPage: true });
  });
}

test("export dialog @visual", async ({ page }) => {
  await open(page, "?c=3a7bd5&h=triadic");
  await focusPage(page);
  await page.keyboard.press("e");
  await expect(page.locator("#exportCode")).toBeVisible();
  await expect(page).toHaveScreenshot("export-dialog.png");
});

test("mobile @visual", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "?c=ffeb3b&h=analogous");
  await expect(page).toHaveScreenshot("mobile.png");
});
