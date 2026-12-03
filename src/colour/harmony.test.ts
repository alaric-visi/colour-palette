import { describe, expect, it } from "vitest";
import { generatePalette, HARMONY_TYPES } from "./harmony";
import { contrastRatio } from "./contrast";
import { rgbToHsl } from "./convert";
import { rgbToOklch } from "./oklch";
import { COLOUR_ROLES, HARMONY_TYPE_IDS, type RGB } from "../types";

const BASE: RGB = [255, 105, 54]; // #ff6936, the app's default
const CLASSIC = { model: "hsl", fixContrast: false } as const;

const hueDistance = (a: number, b: number): number => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

describe("generatePalette", () => {
  it.each(HARMONY_TYPE_IDS)("%s returns five colours with the expected roles", (type) => {
    const palette = generatePalette(BASE, type);
    expect(palette.map((c) => c.role)).toEqual([...COLOUR_ROLES]);
    palette.forEach((c) => expect(c.hex).toMatch(/^#[0-9a-f]{6}$/));
  });

  it("keeps the primary as the exact input colour", () => {
    for (const type of HARMONY_TYPE_IDS) {
      expect(generatePalette(BASE, type)[0]?.hex).toBe("#ff6936");
    }
  });

  it("complementary secondary sits ~180° from the base", () => {
    const base = rgbToHsl(BASE).h;
    const secondary = generatePalette(BASE, "complementary", CLASSIC)[1];
    expect(secondary).toBeDefined();
    expect(hueDistance(rgbToHsl(secondary!.rgb).h, base)).toBeCloseTo(180, -1);
  });

  it("monochromatic colours share the base hue", () => {
    const base = rgbToHsl(BASE).h;
    for (const c of generatePalette(BASE, "monochromatic", CLASSIC).slice(1)) {
      expect(hueDistance(rgbToHsl(c.rgb).h, base)).toBeLessThan(3);
    }
  });

  // Expected values were produced by running the original single-file JavaScript
  // implementation on #ff6936, to prove the TypeScript port is behaviour-identical.
  it.each([
    ["complementary", ["#ff6936", "#0b9ccd", "#176883", "#c56e51", "#281a16"]],
    ["analogous", ["#ff6936", "#a78213", "#de1949", "#d18c45", "#2b1313"]],
    ["triadic", ["#ff6936", "#09b034", "#220675", "#a6d225", "#0f272e"]],
    ["monochromatic", ["#ff6936", "#eb450c", "#a73813", "#632c19", "#2b1913"]],
  ] as const)("%s matches the original implementation", (type, expected) => {
    expect(generatePalette(BASE, type, CLASSIC).map((c) => c.hex)).toEqual(expected);
  });

  it("handles greys, black and white in both models without NaN", () => {
    for (const model of ["oklch", "hsl"] as const) {
      for (const base of [[128, 128, 128], [0, 0, 0], [255, 255, 255]] as RGB[]) {
        for (const type of HARMONY_TYPE_IDS) {
          for (const c of generatePalette(base, type, { model })) {
            c.rgb.forEach((ch) => {
              expect(Number.isInteger(ch)).toBe(true);
              expect(ch).toBeGreaterThanOrEqual(0);
              expect(ch).toBeLessThanOrEqual(255);
            });
          }
        }
      }
    }
  });

  it("every harmony type has a definition with four variants", () => {
    for (const id of HARMONY_TYPE_IDS) {
      expect(HARMONY_TYPES[id].id).toBe(id);
      expect(HARMONY_TYPES[id].variants).toHaveLength(4);
    }
  });

  it("auto-contrast makes Text on Background reach AA for many random bases, in both models", () => {
    let seed = 42;
    const rng = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    for (let i = 0; i < 300; i++) {
      const base: RGB = [Math.floor(rng() * 256), Math.floor(rng() * 256), Math.floor(rng() * 256)];
      for (const model of ["oklch", "hsl"] as const) {
        for (const type of HARMONY_TYPE_IDS) {
          const p = generatePalette(base, type, { model, fixContrast: true });
          expect(contrastRatio(p[4]!.rgb, p[3]!.rgb)).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it("flags colours that auto-contrast changed", () => {
    const off = generatePalette(BASE, "monochromatic", { fixContrast: false });
    const on = generatePalette(BASE, "monochromatic", { fixContrast: true });
    const changed = on.filter((c, i) => c.hex !== off[i]!.hex);
    expect(changed.length).toBeGreaterThan(0);
    changed.forEach((c) => expect(c.adjusted).toBe(true));
  });

  it("keeps locked colours when the base or harmony changes", () => {
    const locks = { Secondary: [1, 2, 3] as RGB, Primary: BASE };
    const a = generatePalette(BASE, "triadic", { locks });
    const b = generatePalette([10, 200, 90], "square", { locks });
    expect(a[1]!.hex).toBe("#010203");
    expect(b[1]!.hex).toBe("#010203");
    expect(a[1]!.locked && a[0]!.locked).toBe(true);
    expect(b[2]!.locked).toBe(false);
  });

  it("adjusts the background instead when Text is locked", () => {
    const grey: RGB = [120, 120, 120];
    const p = generatePalette(BASE, "complementary", { locks: { Text: grey } });
    expect(p[4]!.hex).toBe("#787878");
    expect(p[3]!.adjusted).toBe(true);
    expect(contrastRatio(p[4]!.rgb, p[3]!.rgb)).toBeGreaterThanOrEqual(4.5);
  });

  it("OKLCH monochromatic keeps the base hue more faithfully than HSL", () => {
    // Perceived hue drift is what OKLCH fixes; measure drift in OKLCH hue for both models.
    const blue: RGB = [40, 90, 230];
    const drift = (model: "oklch" | "hsl") => {
      const baseHue = rgbToOklch(blue).h;
      return Math.max(
        ...generatePalette(blue, "monochromatic", { model, fixContrast: false })
          .slice(1)
          .map((c) => hueDistance(rgbToOklch(c.rgb).h, baseHue)),
      );
    };
    expect(drift("oklch")).toBeLessThan(drift("hsl"));
    expect(drift("oklch")).toBeLessThan(3);
  });
});
