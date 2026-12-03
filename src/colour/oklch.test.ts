import { describe, expect, it } from "vitest";
import { deltaE, oklchToRgb, rgbToOklch } from "./oklch";
import { randomRgb } from "./convert";
import type { RGB } from "../types";

describe("OKLCH", () => {
  it("matches reference values", () => {
    // Reference: CSS Color 4 / Ottosson — sRGB red is oklch(0.628 0.2577 29.23).
    const red = rgbToOklch([255, 0, 0]);
    expect(red.l).toBeCloseTo(0.628, 3);
    expect(red.c).toBeCloseTo(0.2577, 3);
    expect(red.h).toBeCloseTo(29.23, 1);
    expect(rgbToOklch([255, 255, 255]).l).toBeCloseTo(1, 4);
    expect(rgbToOklch([0, 0, 0]).l).toBeCloseTo(0, 6);
  });

  it("gives greys zero chroma and hue", () => {
    const g = rgbToOklch([128, 128, 128]);
    expect(g.c).toBeLessThan(1e-4);
    expect(g.h).toBe(0);
  });

  it("round-trips sRGB colours exactly", () => {
    for (let i = 0; i < 500; i++) {
      const rgb = randomRgb();
      expect(oklchToRgb(rgbToOklch(rgb))).toEqual(rgb);
    }
  });

  it("maps out-of-gamut colours by reducing chroma, keeping lightness and hue", () => {
    const target = { l: 0.7, c: 0.4, h: 150 }; // far outside sRGB
    const rgb = oklchToRgb(target);
    const back = rgbToOklch(rgb);
    expect(back.l).toBeCloseTo(0.7, 2);
    expect(Math.abs(back.h - 150)).toBeLessThan(2);
    expect(back.c).toBeLessThan(0.4);
    expect(back.c).toBeGreaterThan(0.1);
  });

  it("deltaE is zero for identical colours and large for black/white", () => {
    const c: RGB = [12, 34, 56];
    expect(deltaE(c, c)).toBe(0);
    expect(deltaE([0, 0, 0], [255, 255, 255])).toBeCloseTo(1, 3);
  });
});
