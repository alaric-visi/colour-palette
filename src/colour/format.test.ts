import { describe, expect, it } from "vitest";
import { formatColour, formatPalette } from "./format";
import { parseColour } from "./parse";
import { generatePalette } from "./harmony";
import { COLOUR_FORMATS, type RGB } from "../types";

const ORANGE: RGB = [255, 105, 54];

describe("formatColour", () => {
  it("formats each format", () => {
    expect(formatColour(ORANGE, "hex")).toBe("#ff6936");
    expect(formatColour(ORANGE, "rgb")).toBe("rgb(255, 105, 54)");
    expect(formatColour(ORANGE, "hsl")).toBe("hsl(15, 100%, 61%)");
    expect(formatColour(ORANGE, "oklch")).toMatch(/^oklch\(\d+\.\d% 0\.\d{3} \d+(\.\d)?\)$/);
    expect(formatColour([128, 128, 128], "oklch")).toMatch(/ 0\.000 0\)$/);
  });

  it("never prints a 360° hue", () => {
    expect(formatColour([255, 0, 1], "hsl")).toMatch(/^hsl\(0,/);
  });

  it.each(COLOUR_FORMATS)("%s output parses back to (nearly) the same colour", (format) => {
    const back = parseColour(formatColour(ORANGE, format));
    expect(back).not.toBeNull();
    back!.forEach((c, i) => expect(Math.abs(c - ORANGE[i]!)).toBeLessThanOrEqual(3));
  });
});

describe("formatPalette", () => {
  it("writes one labelled line per colour", () => {
    const text = formatPalette(generatePalette(ORANGE, "complementary", { model: "hsl", fixContrast: false }), "hex");
    expect(text.split("\n")).toEqual([
      "Primary: #ff6936",
      "Secondary: #0b9ccd",
      "Accent: #176883",
      "Background: #c56e51",
      "Text: #281a16",
    ]);
  });
});
