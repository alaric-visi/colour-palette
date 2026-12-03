import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { focusPage, open } from "./helpers";

/**
 * WCAG 2.2 AA plus best practice, with two deliberate exclusions: the mock-up pictures and
 * the "Aa" contrast samples show the palette's real colour pairs, including weak ones, so
 * people can see them. Their text is incidental under WCAG 1.4.3, and the contrast table
 * states every ratio in accessible text.
 */
async function audit(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .exclude(".mock-frame")
    .exclude(".contrast-preview")
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

const PALETTES = ["?c=ff6936&h=complementary", "?c=3a7bd5&h=triadic", "?c=ffeb3b&h=shades", "?c=222222&h=square&m=hsl&fc=0"];

for (const scheme of ["light", "dark"] as const) {
  test.describe(`${scheme} theme`, () => {
    test.use({ colorScheme: scheme });

    for (const query of PALETTES) {
      test(`main page ${query}`, async ({ page }) => {
        await open(page, query);
        await page.evaluate(() => ((document.getElementById("scalesPanel") as HTMLDetailsElement).open = true));
        for (const b of await page.locator(".explain-btn").all()) await b.click();
        await audit(page);
      });
    }

    test("dialogs", async ({ page }) => {
      await open(page, "?c=3a7bd5&h=triadic");
      await focusPage(page);
      await page.keyboard.press("e");
      await audit(page);
      await page.keyboard.press("Escape");

      await page.keyboard.press("i");
      await page.setInputFiles("#importFile", fileURLToPath(new URL("./fixtures/beach.jpg", import.meta.url)));
      await expect(page.locator("#imageResult")).toBeVisible();
      await audit(page);
      await page.click("#tabCodes");
      await page.fill("#importCodes", "#264653 #2a9d8f #e9c46a");
      await audit(page);
      await page.keyboard.press("Escape");

      await page.keyboard.press("s");
      await audit(page);
      await page.press("#saveName", "Enter");
      await page.keyboard.press("l");
      await audit(page);
      await page.locator(".lib-item").first().getByRole("button", { name: /^Delete/ }).click();
      await audit(page);
      await page.keyboard.press("Escape");

      await page.keyboard.press("?");
      await audit(page);
    });
  });
}

test("mobile layout and bottom sheet @mobile", async ({ page }) => {
  await open(page, "?c=3a7bd5&h=triadic");
  await audit(page);
  await page.click("#sheetToggle");
  await audit(page);
});
