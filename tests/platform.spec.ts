import { expect, test } from "@playwright/test";
import { focusPage, open } from "./helpers";

test.describe("US English", () => {
  test.use({ locale: "en-US" });

  test("uses American spelling everywhere, and the switch keeps the palette", async ({ page }) => {
    await open(page, "?c=2f4f4f&h=complementary");
    await expect(page).toHaveTitle("Color Palette Generator");
    await expect(page.locator("html")).toHaveAttribute("lang", "en-US");
    await expect(page.locator(".chip-name").first()).toHaveText("Dark Slate Gray");

    const british = await page.evaluate(() => {
      const rx = /\b(colour|favourite|neighbour|grey|analyse)/i;
      const hits: string[] = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        // The mock-ups are sample content; the locale option names its own spelling on purpose.
        if (n.parentElement?.closest(".mock-frame, option")) continue;
        if (rx.test(n.textContent ?? "")) hits.push(n.textContent!.trim());
      }
      for (const el of document.querySelectorAll("*")) {
        if (el.closest(".mock-frame")) continue;
        for (const a of ["title", "aria-label", "placeholder", "alt"]) {
          const v = el.getAttribute(a);
          if (v && rx.test(v)) hits.push(`${a}: ${v}`);
        }
      }
      return hits;
    });
    expect(british).toEqual([]);

    await page.selectOption("#localeSelect", "en-GB");
    await expect(page).toHaveTitle("Colour Palette Generator");
    await expect(page).toHaveURL(/c=2f4f4f/);
  });
});

test("works offline once loaded, including image import", async ({ page, context }) => {
  await open(page, "?c=3a7bd5&h=triadic");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect(page.locator("#notificationText")).toHaveText("Ready to work offline", { timeout: 15_000 });

  await context.setOffline(true);
  await page.goto("?c=ff6936&h=square");
  await expect(page.locator(".chip-code").first()).toHaveText("#FF6936");
  expect(await page.evaluate(() => document.fonts.check('600 16px "Instrument Sans Variable"'))).toBe(true);

  await focusPage(page);
  await page.keyboard.press("i");
  await page.setInputFiles("#importFile", new URL("./fixtures/beach.jpg", import.meta.url).pathname);
  await expect(page.locator("#imageSwatches .import-swatch")).not.toHaveCount(0);
  await context.setOffline(false);
});

test("has an installable web app manifest", async ({ page, request }) => {
  await open(page);
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  const manifest = await (await request.get(new URL(href!, page.url()).toString())).json();
  expect(manifest).toMatchObject({ display: "standalone", start_url: "./" });
  expect(manifest.icons.some((i: { purpose?: string }) => i.purpose === "maskable")).toBe(true);
});

test("sends no analytics or other third-party requests by default", async ({ page }) => {
  const external: string[] = [];
  page.on("request", (r) => {
    if (!/^(http:\/\/localhost|data:|blob:)/.test(r.url())) external.push(r.url());
  });
  await open(page);
  await page.locator(".harmony-option").nth(2).click();
  await expect(page.locator("#analyticsSetting")).toBeHidden();
  expect(external).toEqual([]);
});

test("mobile: the control panel is a bottom sheet @mobile", async ({ page }) => {
  await open(page);
  await expect(page.locator("#panelMore")).toBeHidden();
  await page.click("#sheetToggle");
  await expect(page.locator("#wheel")).toBeVisible();
  await expect(page.locator("#sheetToggle")).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(page.locator("#panelMore")).toBeHidden();
});
