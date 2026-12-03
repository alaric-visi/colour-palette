import { expect, type Page } from "@playwright/test";

/** A fixed palette (no randomness) in the original Classic model, so expected values are known. */
export const CLASSIC = "?c=ff6936&h=complementary&m=hsl&fc=0";
export const ORIGINAL_HEX = ["#FF6936", "#0B9CCD", "#176883", "#C56E51", "#281A16"];

export async function open(page: Page, query = CLASSIC): Promise<void> {
  await page.goto(query);
  await expect(page.locator(".chip")).toHaveCount(5);
}

export const chipCodes = (page: Page) => page.locator(".chip-code").allTextContents();

/** Clicks somewhere neutral so single-key shortcuts go to the page, not a control. */
export async function focusPage(page: Page): Promise<void> {
  await page.locator(".app-footer").click({ position: { x: 2, y: 2 } });
}

export async function clipboard(page: Page): Promise<string> {
  return page.evaluate(() => navigator.clipboard.readText());
}
