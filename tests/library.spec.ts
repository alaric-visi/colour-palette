import { expect, test } from "@playwright/test";
import { focusPage, open } from "./helpers";

test("save, persist, search, favourite, delete with undo, reopen", async ({ page }) => {
  await open(page);
  await focusPage(page);
  await page.keyboard.press("s");
  await expect(page.locator("#saveName")).toHaveValue(/ and /);
  await page.fill("#saveName", "Beach day");
  await page.fill("#saveTags", "summer, coast");
  await page.press("#saveName", "Enter");
  await expect(page.locator("#saveLabel")).toHaveText("Saved");

  await page.click("#randomBtn");
  await expect(page.locator("#saveLabel")).toHaveText("Save");
  await focusPage(page);
  await page.keyboard.press("s");
  await page.fill("#saveName", "Second");
  await page.press("#saveName", "Enter");

  await page.reload();
  await expect(page.locator("#libraryCount")).toHaveText("2");

  await focusPage(page);
  await page.keyboard.press("l");
  await page.fill("#librarySearch", "coast");
  await expect(page.locator(".lib-name")).toHaveText(["Open Beach day"]);
  await page.fill("#librarySearch", "");

  await page.locator(".lib-item", { hasText: "Beach day" }).locator(".lib-fav").click();
  await expect(page.locator(".lib-name").first()).toHaveText("Open Beach day");

  await page.locator(".lib-item", { hasText: "Second" }).getByRole("button", { name: /^Delete/ }).click();
  await expect(page.locator(".lib-deleted")).toContainText("Deleted “Second”");
  await expect(page.locator(".lib-deleted .link-btn")).toBeFocused();
  await page.locator(".lib-deleted .link-btn").click();
  await expect(page.locator(".lib-name")).toHaveCount(2);

  await page.locator(".lib-item", { hasText: "Beach day" }).locator(".lib-open").click();
  await expect(page.locator("#notificationText")).toHaveText("Opened “Beach day”");
  await expect(page).toHaveURL(/c=ff6936/);
  await expect(page.locator("#saveLabel")).toHaveText("Saved");
});
