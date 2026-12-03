import { describe, expect, it } from "vitest";
import { contrastRatio } from "../colour/contrast";
import { rgbToHex } from "../colour/convert";
import { deltaE } from "../colour/oklch";
import type { RGB } from "../types";
import { assignRoles } from "./assign";
import { parseColourList } from "./codes";
import { extractColours } from "./extract";

/** Builds RGBA pixel data from [colour, share] pairs, with optional per-pixel noise. */
function image(parts: [RGB, number][], total = 4000, noise = 0, transparent = 0): Uint8ClampedArray {
  const out: number[] = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2 * noise;
  for (const [rgb, share] of parts) {
    for (let i = 0; i < Math.round(total * share); i++) {
      out.push(...rgb.map((c) => Math.max(0, Math.min(255, Math.round(c + rnd())))), 255);
    }
  }
  for (let i = 0; i < transparent; i++) out.push(255, 0, 255, 0);
  return new Uint8ClampedArray(out);
}

describe("extractColours", () => {
  const navy: RGB = [20, 40, 90];
  const sand: RGB = [230, 210, 170];
  const coral: RGB = [240, 110, 90];

  it("recovers the colours in an image, most common first", () => {
    const result = extractColours(image([[navy, 0.6], [sand, 0.3], [coral, 0.1]], 4000, 6));
    expect(result).toHaveLength(3);
    expect(deltaE(result[0]!.rgb, navy)).toBeLessThan(0.02);
    expect(deltaE(result[1]!.rgb, sand)).toBeLessThan(0.02);
    expect(deltaE(result[2]!.rgb, coral)).toBeLessThan(0.02);
    expect(result[0]!.weight).toBeCloseTo(0.6, 1);
  });

  it("ignores transparent pixels", () => {
    const result = extractColours(image([[navy, 1]], 1000, 0, 5000));
    expect(result).toHaveLength(1);
    expect(result[0]!.weight).toBeCloseTo(1);
  });

  it("is deterministic for the same seed", () => {
    const px = image([[navy, 0.5], [sand, 0.25], [coral, 0.25]], 3000, 20);
    expect(extractColours(px).map((c) => rgbToHex(c.rgb))).toEqual(extractColours(px).map((c) => rgbToHex(c.rgb)));
  });

  it("returns nothing for an empty or fully transparent image", () => {
    expect(extractColours(new Uint8ClampedArray())).toEqual([]);
    expect(extractColours(image([], 0, 0, 100))).toEqual([]);
  });

  it("drops dull specks but keeps small vivid accents", () => {
    const grey: RGB = [120, 118, 115];
    const dull = extractColours(image([[navy, 0.993], [grey, 0.007]], 6000));
    expect(dull).toHaveLength(1);
    const red: RGB = [215, 40, 35];
    const vivid = extractColours(image([[navy, 0.993], [red, 0.007]], 6000));
    expect(vivid).toHaveLength(2);
    expect(deltaE(vivid[1]!.rgb, red)).toBeLessThan(0.03);
  });
});

describe("parseColourList", () => {
  it("finds hex codes in any separator, with or without #", () => {
    expect(parseColourList("#264653, 2a9d8f; e9c46a\nf4a261 #E76F51").map(rgbToHex)).toEqual([
      "#264653",
      "#2a9d8f",
      "#e9c46a",
      "#f4a261",
      "#e76f51",
    ]);
  });

  it("reads Coolors links", () => {
    expect(parseColourList("https://coolors.co/264653-2a9d8f-e9c46a").map(rgbToHex)).toEqual(["#264653", "#2a9d8f", "#e9c46a"]);
  });

  it("reads CSS colour functions and dedupes", () => {
    expect(parseColourList("rgb(255 0 0) hsl(0, 100%, 50%) oklch(70% 0.1 200) #f00").map(rgbToHex)).toHaveLength(2);
  });

  it("ignores text that merely contains hex letters", () => {
    expect(parseColourList("add a cafe, 2024-01-15, id abc123def")).toEqual([]);
  });
});

describe("assignRoles", () => {
  const white: RGB = [250, 248, 244];
  const ink: RGB = [30, 30, 40];
  const red: RGB = [220, 50, 50];
  const blue: RGB = [40, 90, 220];
  const green: RGB = [50, 170, 90];

  it("assigns all five roles sensibly", () => {
    const r = assignRoles(
      [white, ink, red, blue, green].map((rgb, i) => ({ rgb, weight: [0.5, 0.2, 0.1, 0.1, 0.1][i]! })),
      { fixContrast: true },
    )!;
    expect(r.locks.Background).toEqual(white);
    expect(r.locks.Text).toEqual(ink);
    expect([red, blue, green]).toContainEqual(r.base);
    expect(Object.keys(r.locks).sort()).toEqual(["Accent", "Background", "Secondary", "Text"]);
    expect(r.assigned).toHaveLength(5);
  });

  it("uses a single colour as the base only", () => {
    expect(assignRoles([{ rgb: red, weight: 1 }], { fixContrast: true })).toEqual({
      base: red,
      locks: {},
      assigned: ["Primary"],
      textAdjusted: false,
    });
  });

  it("leaves missing roles to the harmony", () => {
    const r = assignRoles([{ rgb: white, weight: 0.7 }, { rgb: blue, weight: 0.3 }], { fixContrast: true })!;
    expect(r.base).toEqual(blue);
    expect(Object.keys(r.locks)).toEqual(["Background"]);
  });

  it("fixes Text contrast when asked, keeping AA", () => {
    const grey: RGB = [150, 150, 150];
    const r = assignRoles([white, grey, red].map((rgb) => ({ rgb, weight: 1 / 3 })), { fixContrast: true })!;
    expect(r.textAdjusted).toBe(true);
    expect(contrastRatio(r.locks.Text!, r.locks.Background!)).toBeGreaterThanOrEqual(4.5);
    const raw = assignRoles([white, grey, red].map((rgb) => ({ rgb, weight: 1 / 3 })), { fixContrast: false })!;
    expect(raw.locks.Text).toEqual(grey);
  });

  it("prefers a muted colour for Text over a vivid one with similar contrast", () => {
    const sand: RGB = [226, 205, 160];
    const navy: RGB = [20, 72, 110];
    const boatRed: RGB = [198, 53, 47];
    const r = assignRoles(
      [
        { rgb: sand, weight: 0.4 },
        { rgb: navy, weight: 0.3 },
        { rgb: boatRed, weight: 0.02 },
        { rgb: [131, 179, 219], weight: 0.25 },
      ],
      { fixContrast: true },
    )!;
    expect(r.locks.Background).toEqual(sand);
    expect(r.locks.Text).toEqual(navy);
  });

  it("returns null for no colours", () => {
    expect(assignRoles([], { fixContrast: true })).toBeNull();
  });
});
