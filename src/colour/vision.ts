import type { RGB } from "../types";
import { linearToRgb, rgbToLinear } from "./oklch";

export const VISION_TYPES = ["normal", "protanopia", "deuteranopia", "tritanopia", "achromatopsia"] as const;

export type VisionType = (typeof VISION_TYPES)[number];

type Matrix = readonly [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]];

/**
 * Full-severity dichromacy matrices from Machado, Oliveira & Fernandes (2009),
 * "A Physiologically-based Model for Simulation of Color Vision Deficiency",
 * applied in linear sRGB.
 */
const MATRICES: Readonly<Record<"protanopia" | "deuteranopia" | "tritanopia", Matrix>> = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};

/** Approximates how a colour appears with the given colour-vision deficiency. */
export function simulateVision(rgb: RGB, type: VisionType): RGB {
  if (type === "normal") return rgb;
  const [r, g, b] = rgbToLinear(rgb);
  if (type === "achromatopsia") {
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return linearToRgb([y, y, y]);
  }
  const m = MATRICES[type];
  const row = (i: 0 | 1 | 2): number => m[i][0] * r + m[i][1] * g + m[i][2] * b;
  return linearToRgb([row(0), row(1), row(2)]);
}
