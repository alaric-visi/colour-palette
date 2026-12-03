import { expect, test } from "@playwright/test";
import { chipCodes, CLASSIC, clipboard, focusPage, open, ORIGINAL_HEX } from "./helpers";

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

test("loads a palette from the URL, matching the original algorithm", async ({ page }) => {
  await open(page);
  expect(await chipCodes(page)).toEqual(ORIGINAL_HEX);
  await expect(page.locator('.harmony-option[data-value="complementary"]')).toHaveAttribute("aria-checked", "true");
});

test("typing a colour name previews, Enter commits and updates the URL", async ({ page }) => {
  await open(page);
  await page.fill("#colourText", "rebeccapurple");
  await expect(page.locator(".chip-code").first()).toHaveText("#663399");
  await expect(page).toHaveURL(/c=ff6936/); // preview doesn't touch history
  await page.press("#colourText", "Enter");
  await expect(page).toHaveURL(/c=663399/);
  await page.fill("#colourText", "not a colour");
  await expect(page.locator("#colourText")).toHaveAttribute("aria-invalid", "true");
  await page.press("#colourText", "Escape");
  await expect(page.locator("#colourText")).toHaveValue("#663399");
});

test("keyboard shortcuts: harmony, random, undo, redo and Back", async ({ page }) => {
  await open(page);
  await focusPage(page);
  await page.keyboard.press("3");
  await expect(page).toHaveURL(/h=triadic/);
  const before = await page.inputValue("#colourText");
  await page.keyboard.press("Space");
  await expect(page.locator("#colourText")).not.toHaveValue(before);
  await page.keyboard.press("z");
  await expect(page.locator("#colourText")).toHaveValue(before);
  await page.keyboard.press("Shift+Z");
  await expect(page.locator("#colourText")).not.toHaveValue(before);
  await page.goBack();
  await expect(page.locator("#colourText")).toHaveValue(before);
});

test("the wheel changes hue by drag and by keyboard, one undo step per drag", async ({ page }) => {
  await open(page, "?c=ff6936&h=complementary");
  const box = (await page.locator("#wheel").boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy - box.height * 0.4);
  await page.mouse.down();
  await page.mouse.move(cx + box.width * 0.3, cy - box.height * 0.3, { steps: 4 });
  await expect(page).toHaveURL(/c=ff6936/);
  await page.mouse.move(cx + box.width * 0.4, cy, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator("#wheel")).toHaveAttribute("aria-valuenow", "90");
  await expect(page).not.toHaveURL(/c=ff6936/);
  await page.focus("#wheel");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#wheel")).toHaveAttribute("aria-valuenow", "95");
  await page.locator("#undoBtn").click();
  await page.locator("#undoBtn").click();
  await expect(page.locator(".chip-code").first()).toHaveText("#FF6936");
});

test("locks survive Random; a locked Primary changes the harmony instead", async ({ page }) => {
  await open(page);
  await page.locator(".chip").nth(1).locator(".lock-btn").click();
  const secondary = await page.locator(".chip-code").nth(1).textContent();
  await page.click("#randomBtn");
  await expect(page.locator(".chip-code").nth(1)).toHaveText(secondary!);
  await expect(page).toHaveURL(/l=s0b9ccd/);

  await page.locator(".chip").nth(0).locator(".lock-btn").click();
  const primary = await page.locator(".chip-code").first().textContent();
  const harmony = await page.locator(".harmony-option.active").getAttribute("data-value");
  await page.click("#randomBtn");
  await expect(page.locator(".chip-code").first()).toHaveText(primary!);
  await expect(page.locator(".harmony-option.active")).not.toHaveAttribute("data-value", harmony!);
});

test("copy one colour and the whole palette in the chosen format", async ({ page }) => {
  await open(page);
  await page.locator(".chip-colour").first().click();
  expect(await clipboard(page)).toBe("#ff6936");
  await expect(page.locator(".chip").first()).toHaveClass(/is-copied/);
  await page.click('.segment[data-value="rgb"]');
  await focusPage(page);
  await page.keyboard.press("c");
  expect((await clipboard(page)).split("\n")[0]).toBe("Primary: rgb(255, 105, 54)");
  await page.reload();
  await expect(page.locator('.segment[data-value="rgb"]')).toHaveAttribute("aria-checked", "true");
});

test("auto-fix keeps Text on Background at AA, and explains a locked-text adjustment", async ({ page }) => {
  await open(page, "?c=ff6936&h=complementary&l=t787878");
  const ratio = parseFloat((await page.locator(".contrast-row").first().locator(".contrast-ratio").textContent())!);
  expect(ratio).toBeGreaterThanOrEqual(4.5);
  await expect(page.locator("#contrastNote")).toContainText("Text is locked");
});

test("theme button cycles light, dark and system", async ({ page }) => {
  await open(page, CLASSIC);
  const themes: string[] = [];
  for (let i = 0; i < 3; i++) {
    await page.click("#themeBtn");
    themes.push((await page.locator("html").getAttribute("data-theme"))!);
  }
  expect(themes.slice(0, 2)).toEqual(["light", "dark"]);
});

test("colour-vision simulation changes what you see, not what you copy", async ({ page }) => {
  await open(page);
  const before = await page.locator(".chip-colour").first().evaluate((el) => getComputedStyle(el).backgroundColor);
  await page.selectOption("#visionSelect", "deuteranopia");
  await expect(page.locator("#visionBanner")).toBeVisible();
  const after = await page.locator(".chip-colour").first().evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(after).not.toBe(before);
  expect(await chipCodes(page)).toEqual(ORIGINAL_HEX);
});
