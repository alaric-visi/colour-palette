import { describe, expect, it } from "vitest";
import { contrastRatio, preferredTextTone, relativeLuminance } from "./contrast";

describe("contrast", () => {
  it("computes WCAG luminance endpoints", () => {
    expect(relativeLuminance([0, 0, 0])).toBe(0);
    expect(relativeLuminance([255, 255, 255])).toBeCloseTo(1);
  });

  it("matches known WCAG contrast ratios", () => {
    expect(contrastRatio([0, 0, 0], [255, 255, 255])).toBeCloseTo(21);
    expect(contrastRatio([255, 255, 255], [255, 255, 255])).toBeCloseTo(1);
    // #767676 on white is the classic "just passes AA" grey (≈4.54:1).
    expect(contrastRatio([118, 118, 118], [255, 255, 255])).toBeCloseTo(4.54, 1);
  });

  it("is symmetric", () => {
    expect(contrastRatio([10, 200, 30], [40, 40, 90])).toBeCloseTo(contrastRatio([40, 40, 90], [10, 200, 30]));
  });

  it("picks the more readable text tone", () => {
    expect(preferredTextTone([0, 0, 0])).toBe("light");
    expect(preferredTextTone([255, 255, 255])).toBe("dark");
    expect(preferredTextTone([255, 235, 59])).toBe("dark"); // yellow
    expect(preferredTextTone([25, 50, 140])).toBe("light"); // navy
  });
});
