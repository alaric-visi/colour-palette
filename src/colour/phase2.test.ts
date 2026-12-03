import { describe, expect, it } from "vitest";
import { contrastLevel, contrastRatio, ensureContrast } from "./contrast";
import { nearestColourName, NAMED_COLOUR_COUNT } from "./names";
import { rgbToOklch } from "./oklch";
import { closestStep, SCALE_STEPS, tonalScale } from "./scale";
import { simulateVision, VISION_TYPES } from "./vision";
import type { RGB } from "../types";

describe("contrastLevel", () => {
  it("applies WCAG thresholds", () => {
    expect(contrastLevel(7)).toBe("AAA");
    expect(contrastLevel(4.5)).toBe("AA");
    expect(contrastLevel(3)).toBe("AA Large");
    expect(contrastLevel(2.99)).toBe("Fail");
  });
});

describe("ensureContrast", () => {
  const midGrey: RGB = [120, 120, 120];

  it("leaves passing pairs alone", () => {
    const r = ensureContrast([0, 0, 0], [255, 255, 255]);
    expect(r.textAdjusted || r.backgroundAdjusted).toBe(false);
    expect(r.met).toBe(true);
  });

  it("moves the text only, preserving its hue", () => {
    const text: RGB = [200, 60, 60];
    const bg: RGB = [230, 120, 120];
    const r = ensureContrast(text, bg);
    expect(r.textAdjusted).toBe(true);
    expect(r.background).toEqual(bg);
    expect(contrastRatio(r.text, r.background)).toBeGreaterThanOrEqual(4.5);
    expect(Math.abs(rgbToOklch(r.text).h - rgbToOklch(text).h)).toBeLessThan(8);
  });

  it("moves the background when the text can't move", () => {
    const r = ensureContrast(midGrey, [130, 130, 130], { canMoveText: false });
    expect(r.backgroundAdjusted).toBe(true);
    expect(r.text).toEqual(midGrey);
    expect(contrastRatio(r.text, r.background)).toBeGreaterThanOrEqual(4.5);
  });

  it("reports failure when both are locked", () => {
    const r = ensureContrast(midGrey, [130, 130, 130], { canMoveText: false, canMoveBackground: false });
    expect(r.met).toBe(false);
  });
});

describe("tonalScale", () => {
  it("produces 11 steps getting steadily darker", () => {
    const scale = tonalScale([255, 105, 54]);
    expect(scale.map((s) => s.step)).toEqual([...SCALE_STEPS]);
    const ls = scale.map((s) => rgbToOklch(s.rgb).l);
    ls.slice(1).forEach((l, i) => expect(l).toBeLessThan(ls[i]!));
  });

  it("keeps the colour's hue", () => {
    const hue = rgbToOklch([40, 90, 230]).h;
    for (const s of tonalScale([40, 90, 230]).slice(2, 9)) {
      expect(Math.abs(rgbToOklch(s.rgb).h - hue)).toBeLessThan(4);
    }
  });

  it("finds the step nearest the colour's lightness", () => {
    expect(closestStep([255, 255, 255])).toBe(50);
    expect(closestStep([0, 0, 0])).toBe(950);
  });
});

describe("nearestColourName", () => {
  it("has the CSS named colours", () => {
    expect(NAMED_COLOUR_COUNT).toBeGreaterThan(130);
  });

  it("matches exact colours", () => {
    expect(nearestColourName([255, 99, 71])).toMatchObject({ name: "Tomato", exact: true });
    expect(nearestColourName([102, 51, 153])).toMatchObject({ name: "Rebecca Purple", exact: true });
  });

  it("finds a close name for near colours", () => {
    const n = nearestColourName([250, 100, 75]);
    expect(n.name).toBe("Tomato");
    expect(n.exact).toBe(false);
  });
});

describe("simulateVision", () => {
  it("leaves black, white and normal vision untouched", () => {
    for (const type of VISION_TYPES) {
      expect(simulateVision([0, 0, 0], type)).toEqual([0, 0, 0]);
      const w = simulateVision([255, 255, 255], type);
      w.forEach((c) => expect(c).toBeGreaterThanOrEqual(254));
    }
    expect(simulateVision([12, 200, 99], "normal")).toEqual([12, 200, 99]);
  });

  it("achromatopsia gives greys", () => {
    const [r, g, b] = simulateVision([255, 0, 0], "achromatopsia");
    expect(r).toBe(g);
    expect(g).toBe(b);
  });

  it("red and green collapse to the same hue for red-green deficiencies", () => {
    // Dichromats with no red or green cones see both along the yellow–blue axis,
    // so the hue difference (≈110° normally) all but disappears; lightness can still differ.
    const red: RGB = [220, 40, 40];
    const green: RGB = [40, 160, 40];
    const hueGap = (a: RGB, b: RGB) => {
      const d = Math.abs(rgbToOklch(a).h - rgbToOklch(b).h) % 360;
      return d > 180 ? 360 - d : d;
    };
    expect(hueGap(red, green)).toBeGreaterThan(100);
    for (const type of ["protanopia", "deuteranopia"] as const) {
      expect(hueGap(simulateVision(red, type), simulateVision(green, type))).toBeLessThan(15);
    }
    // Tritanopia keeps red and green distinct.
    expect(hueGap(simulateVision(red, "tritanopia"), simulateVision(green, "tritanopia"))).toBeGreaterThan(60);
  });
});
