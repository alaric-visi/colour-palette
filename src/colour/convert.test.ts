import { describe, expect, it } from "vitest";
import { hexToRgb, hslToRgb, isValidHex, normaliseHue, randomRgb, rgbToHex, rgbToHsl } from "./convert";
import type { RGB } from "../types";

describe("hexToRgb / rgbToHex", () => {
  it("parses 6-digit hex with or without #", () => {
    expect(hexToRgb("#ff6936")).toEqual([255, 105, 54]);
    expect(hexToRgb("FF6936")).toEqual([255, 105, 54]);
  });

  it("expands 3-digit shorthand", () => {
    expect(hexToRgb("#f0a")).toEqual([255, 0, 170]);
  });

  it("rejects invalid input", () => {
    expect(() => hexToRgb("#12345")).toThrow();
    expect(() => hexToRgb("zzzzzz")).toThrow();
    expect(isValidHex("#abc")).toBe(true);
    expect(isValidHex("#abcd")).toBe(false);
  });

  it("formats lower-case, zero-padded, clamped", () => {
    expect(rgbToHex([0, 5, 255])).toBe("#0005ff");
    expect(rgbToHex([-4, 300, 127.6])).toBe("#00ff80");
  });

  it("round-trips", () => {
    expect(rgbToHex(hexToRgb("#1a2b3c"))).toBe("#1a2b3c");
  });
});

describe("rgbToHsl / hslToRgb", () => {
  const cases: [RGB, { h: number; s: number; l: number }][] = [
    [[255, 0, 0], { h: 0, s: 1, l: 0.5 }],
    [[0, 255, 0], { h: 120, s: 1, l: 0.5 }],
    [[0, 0, 255], { h: 240, s: 1, l: 0.5 }],
    [[255, 255, 255], { h: 0, s: 0, l: 1 }],
    [[0, 0, 0], { h: 0, s: 0, l: 0 }],
  ];

  it.each(cases)("converts %j to HSL", (rgb, hsl) => {
    const out = rgbToHsl(rgb);
    expect(out.h).toBeCloseTo(hsl.h);
    expect(out.s).toBeCloseTo(hsl.s);
    expect(out.l).toBeCloseTo(hsl.l);
  });

  it.each(cases)("converts HSL back to %j", (rgb, hsl) => {
    expect(hslToRgb(hsl)).toEqual(rgb);
  });

  it("round-trips a spread of colours within ±1 per channel", () => {
    for (let i = 0; i < 500; i++) {
      const rgb = randomRgb();
      const back = hslToRgb(rgbToHsl(rgb));
      back.forEach((c, j) => expect(Math.abs(c - (rgb[j] ?? 0))).toBeLessThanOrEqual(1));
    }
  });

  it("wraps hue and clamps s/l", () => {
    expect(normaliseHue(-30)).toBe(330);
    expect(normaliseHue(720)).toBe(0);
    expect(hslToRgb({ h: 360, s: 2, l: 0.5 })).toEqual([255, 0, 0]);
  });
});

describe("randomRgb", () => {
  it("uses the injected RNG", () => {
    expect(randomRgb(() => 0)).toEqual([0, 0, 0]);
    expect(randomRgb(() => 0.999999)).toEqual([255, 255, 255]);
  });
});
