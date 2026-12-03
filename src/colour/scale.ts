import type { RGB } from "../types";
import { oklchToRgb, rgbToOklch } from "./oklch";

export const SCALE_STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;

export type ScaleStep = (typeof SCALE_STEPS)[number];

export interface ScaleSwatch {
  readonly step: ScaleStep;
  readonly rgb: RGB;
}

/** Target OKLCH lightness per step: evenly perceived from near-white (50) to near-black (950). */
const LIGHTNESS = [0.975, 0.935, 0.87, 0.79, 0.7, 0.62, 0.54, 0.46, 0.38, 0.3, 0.22] as const;

/** Chroma tapers at the extremes so tints and shades stay clean rather than garish. */
const CHROMA_FACTOR = [0.18, 0.32, 0.55, 0.78, 0.94, 1, 0.96, 0.88, 0.78, 0.66, 0.52] as const;

/**
 * Expands a colour into an 11-step 50–950 ramp (Tailwind-style) with the colour's own hue.
 * Out-of-gamut steps are chroma-reduced rather than clipped.
 */
export function tonalScale(rgb: RGB): ScaleSwatch[] {
  const { c, h } = rgbToOklch(rgb);
  return SCALE_STEPS.map((step, i) => ({
    step,
    rgb: oklchToRgb({ l: LIGHTNESS[i]!, c: c * CHROMA_FACTOR[i]!, h }),
  }));
}

/** The step whose lightness is closest to the colour's own — useful to mark "≈ your colour". */
export function closestStep(rgb: RGB): ScaleStep {
  const { l } = rgbToOklch(rgb);
  let best = 0;
  LIGHTNESS.forEach((target, i) => {
    if (Math.abs(target - l) < Math.abs(LIGHTNESS[best]! - l)) best = i;
  });
  return SCALE_STEPS[best]!;
}
