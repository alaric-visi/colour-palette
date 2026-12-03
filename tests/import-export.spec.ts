import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test, type Download } from "@playwright/test";
import { focusPage, open } from "./helpers";

test.use({ permissions: ["clipboard-read", "clipboard-write"], acceptDownloads: true });

const BEACH = fileURLToPath(new URL("./fixtures/beach.jpg", import.meta.url));

async function bytes(download: Download): Promise<Buffer> {
  return readFileSync((await download.path())!);
}

/** Minimal ASE reader to check the export is a well-formed swatch file. */
function readAse(buf: Buffer): { name: string; rgb: number[] }[] {
  expect(buf.subarray(0, 4).toString("ascii")).toBe("ASEF");
  const count = buf.readUInt32BE(8);
  let o = 12;
  const out: { name: string; rgb: number[] }[] = [];
  for (let i = 0; i < count; i++) {
    const type = buf.readUInt16BE(o);
    const len = buf.readUInt32BE(o + 2);
    const start = o + 6;
    if (type === 0x0001) {
      const n = buf.readUInt16BE(start);
      const name = buf.subarray(start + 2, start + n * 2).swap16().toString("utf16le");
      const p = start + 2 + n * 2 + 4;
      out.push({ name, rgb: [0, 4, 8].map((d) => Math.round(buf.readFloatBE(p + d) * 255)) });
    }
    o = start + len;
  }
  expect(o).toBe(buf.length);
  return out;
}

test("photo to Tailwind config: import, use all colours, export", async ({ page }) => {
  await open(page, "?c=ff6936&h=complementary");
  await focusPage(page);
  await page.keyboard.press("i");
  await page.setInputFiles("#importFile", BEACH);
  await expect(page.locator("#imageSwatches .import-swatch")).toHaveCount(6);
  await page.click("#importUseAll");
  await expect(page).toHaveURL(/l=/);
  // Muted navy becomes Text; the vivid boat red and yellow sun are kept.
  await expect(page.locator(".chip-code").nth(4)).toHaveText("#14486E");

  await page.keyboard.press("e");
  await page.locator("label.format-option", { has: page.locator('input[value="tailwind4"]') }).click();
  const [download] = await Promise.all([page.waitForEvent("download"), page.click("#exportDownload")]);
  const css = (await bytes(download)).toString();
  expect(download.suggestedFilename()).toMatch(/-theme\.css$/);
  expect(css).toContain("@theme {");
  expect(css).toContain("--color-text: #14486e;");
});

test("every export format downloads a valid file", async ({ page }) => {
  await open(page);
  await focusPage(page);
  await page.keyboard.press("e");
  await page.locator("#exportScales + .switch-track").click();
  const get = async (format: string): Promise<Download> => {
    await page.locator("label.format-option", { has: page.locator(`input[value="${format}"]`) }).click();
    const [d] = await Promise.all([page.waitForEvent("download"), page.click("#exportDownload")]);
    return d;
  };

  const css = (await bytes(await get("css"))).toString();
  expect(css.match(/--[a-z]+(-\d+)?:/g)).toHaveLength(60);

  const tokens = JSON.parse((await bytes(await get("tokens"))).toString());
  expect(tokens.$schema).toContain("2025.10");
  expect(tokens.color.primary.$value).toEqual({ colorSpace: "srgb", components: [1, 0.4118, 0.2118], hex: "#ff6936" });

  const swatches = readAse(await bytes(await get("ase")));
  expect(swatches).toHaveLength(60);
  expect(swatches[0]).toEqual({ name: "Primary", rgb: [255, 105, 54] });

  const png = await bytes(await get("png"));
  expect(png.readUInt32BE(16)).toBe(2400);
  expect(png.readUInt32BE(20)).toBe(1260);

  const svg = (await bytes(await get("svg"))).toString();
  expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);

  const tw3 = (await bytes(await get("tailwind3"))).toString();
  expect(tw3).toContain("DEFAULT: '#ff6936'");
});

test("pasting a Coolors link anywhere imports its colours", async ({ page }) => {
  await open(page);
  await focusPage(page);
  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.setData("text/plain", "https://coolors.co/264653-2a9d8f-e9c46a-f4a261-e76f51");
    document.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await expect(page.locator("#panelCodes")).toBeVisible();
  await expect(page.locator("#codeSwatches .import-swatch")).toHaveCount(5);
  await page.click("#importUseAll");
  expect(await page.locator(".chip-code").allTextContents()).toEqual(["#E76F51", "#2A9D8F", "#F4A261", "#E9C46A", "#264653"]);
});

test("dropping an image anywhere opens the import", async ({ page }) => {
  await open(page);
  const data = readFileSync(BEACH).toString("base64");
  await page.evaluate(async (b64) => {
    const blob = await (await fetch(`data:image/jpeg;base64,${b64}`)).blob();
    const dt = new DataTransfer();
    dt.items.add(new File([blob], "beach.jpg", { type: "image/jpeg" }));
    window.dispatchEvent(new DragEvent("dragenter", { dataTransfer: dt, bubbles: true }));
    window.dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, data);
  await expect(page.locator("#imageResult")).toBeVisible();
});

test("a file that isn't an image gets a clear error", async ({ page }) => {
  await open(page);
  await page.click("#importBtn");
  await page.setInputFiles("#importFile", { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
  await expect(page.locator("#imageError")).toHaveText(/isn't an image/);
});
