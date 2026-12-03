import {
  COLOUR_ROLES,
  type ColourModel,
  type ColourRole,
  type HarmonyType,
  type Locks,
  type Palette,
  type PaletteColour,
  type RGB,
} from "../types";
import { ensureContrast } from "./contrast";
import { hslToRgb, normaliseHue, rgbToHex, rgbToHsl } from "./convert";
import { oklchToRgb, rgbToOklch } from "./oklch";

/**
 * How to derive one palette colour from the (adjusted) base colour:
 * hue is shifted by `hueShift` degrees; saturation/chroma and lightness are multiplied.
 * The same recipe is applied in whichever colour model is selected.
 */
interface Variant {
  readonly hueShift: number;
  readonly satFactor: number;
  readonly lightFactor: number;
}

export interface HarmonyDefinition {
  readonly id: HarmonyType;
  /** Secondary, Accent, Background, Text — in that order. */
  readonly variants: readonly [Variant, Variant, Variant, Variant];
}

const v = (hueShift: number, satFactor: number, lightFactor: number): Variant => ({
  hueShift,
  satFactor,
  lightFactor,
});

/**
 * Data-driven harmony rules. Adding a scheme means adding an entry here, its id to
 * HARMONY_TYPE_IDS, and a label and description to src/i18n/messages.ts.
 */
export const HARMONY_TYPES: Readonly<Record<HarmonyType, HarmonyDefinition>> = {
  complementary: {
    id: "complementary",
    variants: [v(180, 0.9, 0.7), v(180, 0.7, 0.5), v(0, 0.5, 0.9), v(0, 0.3, 0.2)],
  },
  analogous: {
    id: "analogous",
    variants: [v(30, 0.8, 0.6), v(-30, 0.8, 0.8), v(15, 0.6, 0.9), v(-15, 0.4, 0.2)],
  },
  triadic: {
    id: "triadic",
    variants: [v(120, 0.9, 0.6), v(240, 0.9, 0.4), v(60, 0.7, 0.8), v(180, 0.5, 0.2)],
  },
  monochromatic: {
    id: "monochromatic",
    variants: [v(0, 0.9, 0.8), v(0, 0.8, 0.6), v(0, 0.6, 0.4), v(0, 0.4, 0.2)],
  },
  "split-complementary": {
    id: "split-complementary",
    variants: [v(150, 0.9, 0.7), v(210, 0.85, 0.55), v(0, 0.45, 0.9), v(180, 0.3, 0.2)],
  },
  square: {
    id: "square",
    variants: [v(90, 0.85, 0.65), v(180, 0.9, 0.55), v(270, 0.5, 0.9), v(0, 0.3, 0.2)],
  },
  compound: {
    id: "compound",
    variants: [v(30, 0.85, 0.7), v(180, 0.9, 0.6), v(210, 0.5, 0.9), v(0, 0.35, 0.2)],
  },
  shades: {
    id: "shades",
    variants: [v(0, 1, 0.75), v(0, 1, 0.5), v(0, 1, 1.3), v(0, 1, 0.25)],
  },
};

export const COLOUR_MODEL_LABELS: Readonly<Record<ColourModel, string>> = {
  oklch: "OKLCH",
  hsl: "Classic",
};

export interface GenerateOptions {
  /** `oklch` (perceptual, default) or `hsl` (the original algorithm). */
  readonly model: ColourModel;
  /** Nudge Text/Background lightness until they reach WCAG AA (4.5:1). */
  readonly fixContrast: boolean;
  /** Roles pinned to a fixed colour. `Primary` is always the base colour. */
  readonly locks: Locks;
}

export const DEFAULT_GENERATE_OPTIONS: GenerateOptions = { model: "oklch", fixContrast: true, locks: {} };

// Floors/ceilings applied to the base before deriving variants, so that very dull,
// very dark or very light inputs still produce a usable palette.
const HSL_LIMITS = { minS: 0.4, minL: 0.2, maxL: 0.9 } as const;
const OKLCH_LIMITS = { minC: 0.08, minL: 0.3, maxL: 0.92 } as const;

type VariantFn = (variant: Variant) => RGB;

function hslVariants(base: RGB): VariantFn {
  const { h, s: rawS, l: rawL } = rgbToHsl(base);
  const s = Math.max(rawS, HSL_LIMITS.minS);
  const l = Math.min(Math.max(rawL, HSL_LIMITS.minL), HSL_LIMITS.maxL);
  return ({ hueShift, satFactor, lightFactor }) =>
    hslToRgb({ h: normaliseHue(h + hueShift), s: s * satFactor, l: l * lightFactor });
}

function oklchVariants(base: RGB): VariantFn {
  const { h, c: rawC, l: rawL } = rgbToOklch(base);
  const c = Math.max(rawC, OKLCH_LIMITS.minC);
  const l = Math.min(Math.max(rawL, OKLCH_LIMITS.minL), OKLCH_LIMITS.maxL);
  return ({ hueShift, satFactor, lightFactor }) =>
    oklchToRgb({ h: normaliseHue(h + hueShift), c: c * satFactor, l: Math.min(0.985, l * lightFactor) });
}

const toColour = (role: ColourRole, rgb: RGB, extra: Partial<PaletteColour> = {}): PaletteColour => ({
  role,
  rgb,
  hex: rgbToHex(rgb),
  locked: false,
  adjusted: false,
  ...extra,
});

export function generatePalette(
  base: RGB,
  harmony: HarmonyType,
  options: Partial<GenerateOptions> = {},
): Palette {
  const { model, fixContrast, locks } = { ...DEFAULT_GENERATE_OPTIONS, ...options };
  const derive = model === "hsl" ? hslVariants(base) : oklchVariants(base);

  // Primary is always the user's exact colour; other roles come from the recipe unless locked.
  const colours: PaletteColour[] = COLOUR_ROLES.map((role, i) => {
    const locked = role in locks;
    if (role === "Primary") return toColour(role, base, { locked });
    const lockedRgb = locks[role];
    if (lockedRgb) return toColour(role, lockedRgb, { locked: true });
    const variant = HARMONY_TYPES[harmony].variants[i - 1]!;
    return toColour(role, derive(variant));
  });

  if (fixContrast) {
    const bgIndex = COLOUR_ROLES.indexOf("Background");
    const textIndex = COLOUR_ROLES.indexOf("Text");
    const bg = colours[bgIndex]!;
    const text = colours[textIndex]!;
    const fix = ensureContrast(text.rgb, bg.rgb, {
      canMoveText: !text.locked,
      canMoveBackground: !bg.locked,
    });
    if (fix.textAdjusted) colours[textIndex] = toColour("Text", fix.text, { adjusted: true });
    if (fix.backgroundAdjusted) colours[bgIndex] = toColour("Background", fix.background, { adjusted: true });
  }

  return colours;
}
