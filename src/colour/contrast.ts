import type { RGB } from "../types";
import { oklchToRgb, rgbToOklch } from "./oklch";

const WHITE: RGB = [255, 255, 255];
const BLACK: RGB = [0, 0, 0];

/** WCAG 2.x relative luminance, 0 (black) to 1 (white). */
export function relativeLuminance([r, g, b]: RGB): number {
  const lin = (c8: number): number => {
    const c = c8 / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG 2.x contrast ratio, from 1 (identical) to 21 (black on white). */
export function contrastRatio(a: RGB, b: RGB): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** Whether light or dark text reads better on the given background. */
export function preferredTextTone(background: RGB): "light" | "dark" {
  return contrastRatio(background, WHITE) >= contrastRatio(background, BLACK) ? "light" : "dark";
}

// ---------------------------------------------------------------------------
// WCAG levels and automatic contrast fixing
// ---------------------------------------------------------------------------

/** WCAG 2.x thresholds. */
export const WCAG = { AAA: 7, AA: 4.5, AA_LARGE: 3 } as const;

export type ContrastLevel = "AAA" | "AA" | "AA Large" | "Fail";

export function contrastLevel(ratio: number): ContrastLevel {
  if (ratio >= WCAG.AAA) return "AAA";
  if (ratio >= WCAG.AA) return "AA";
  if (ratio >= WCAG.AA_LARGE) return "AA Large";
  return "Fail";
}

export interface ContrastFixResult {
  readonly text: RGB;
  readonly background: RGB;
  readonly textAdjusted: boolean;
  readonly backgroundAdjusted: boolean;
  /** False only when both colours are locked and the pair still fails. */
  readonly met: boolean;
}

const LIGHTNESS_STEP = 0.01;

/**
 * Which way to move a colour's lightness: preferably away from the other colour
 * (keeping the light/dark relationship), unless even the extreme in that direction
 * can't reach the target — then the other way.
 */
function chooseDirection(moving: RGB, fixed: RGB, target: number): 1 | -1 {
  const away = rgbToOklch(moving).l >= rgbToOklch(fixed).l ? 1 : -1;
  const extremeAway: RGB = away > 0 ? WHITE : BLACK;
  return contrastRatio(extremeAway, fixed) >= target ? away : away > 0 ? -1 : 1;
}

/** Steps `colour`'s OKLCH lightness in `dir` until it reaches `target` against `other`. */
function walkLightness(colour: RGB, other: RGB, dir: 1 | -1, target: number): RGB | null {
  const lch = rgbToOklch(colour);
  for (let l = lch.l; l >= -LIGHTNESS_STEP && l <= 1 + LIGHTNESS_STEP; l += dir * LIGHTNESS_STEP) {
    const candidate = oklchToRgb({ ...lch, l });
    if (contrastRatio(candidate, other) >= target) return candidate;
  }
  const extreme: RGB = dir > 0 ? WHITE : BLACK;
  return contrastRatio(extreme, other) >= target ? extreme : null;
}

/**
 * Nudges OKLCH lightness — keeping hue and chroma — until `text` on `background` reaches
 * `target`. The text moves first (one of black/white always clears 4.5:1 on any background).
 * If the text is locked, the background moves instead.
 */
export function ensureContrast(
  text: RGB,
  background: RGB,
  options: { target?: number; canMoveText?: boolean; canMoveBackground?: boolean } = {},
): ContrastFixResult {
  const { target = WCAG.AA, canMoveText = true, canMoveBackground = true } = options;
  const result = (t: RGB, b: RGB, met: boolean): ContrastFixResult => ({
    text: t,
    background: b,
    textAdjusted: t !== text,
    backgroundAdjusted: b !== background,
    met,
  });

  if (contrastRatio(text, background) >= target) return result(text, background, true);

  if (canMoveText) {
    const fixed = walkLightness(text, background, chooseDirection(text, background, target), target);
    if (fixed) return result(fixed, background, true);
  }
  if (canMoveBackground) {
    const fixed = walkLightness(background, text, chooseDirection(background, text, target), target);
    if (fixed) return result(text, fixed, true);
  }
  return result(text, background, false);
}
