import type { RGB } from "../types";
import { normaliseHue } from "./convert";

/**
 * OKLab / OKLCH (Björn Ottosson, 2020): a perceptual colour space where equal
 * lightness values look equally light across hues — unlike HSL, where a "50%"
 * yellow is far brighter than a "50%" blue.
 *
 * L: 0–1 lightness · C: chroma (0 = grey, ~0.37 max in sRGB) · h: hue in degrees.
 */
export interface OKLCH {
  readonly l: number;
  readonly c: number;
  readonly h: number;
}

export interface OKLab {
  readonly l: number;
  readonly a: number;
  readonly b: number;
}

type Vec3 = readonly [number, number, number];

const toLinear = (c8: number): number => {
  const c = c8 / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

const fromLinear = (c: number): number =>
  c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;

export function rgbToLinear([r, g, b]: RGB): Vec3 {
  return [toLinear(r), toLinear(g), toLinear(b)];
}

/** Linear sRGB → 8-bit sRGB, clamped. */
export function linearToRgb([r, g, b]: Vec3): RGB {
  const to8 = (c: number): number => Math.round(Math.min(1, Math.max(0, fromLinear(c))) * 255);
  return [to8(r), to8(g), to8(b)];
}

export function rgbToOklab(rgb: RGB): OKLab {
  const [r, g, b] = rgbToLinear(rgb);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return {
    l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

/** OKLab → linear sRGB (may be out of the 0–1 range, i.e. out of gamut). */
export function oklabToLinear({ l: L, a, b }: OKLab): Vec3 {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

export function rgbToOklch(rgb: RGB): OKLCH {
  const { l, a, b } = rgbToOklab(rgb);
  const c = Math.hypot(a, b);
  // Hue is meaningless for greys; report 0 rather than noise.
  const h = c < 1e-4 ? 0 : normaliseHue((Math.atan2(b, a) * 180) / Math.PI);
  return { l, c, h };
}

const oklchToLinear = ({ l, c, h }: OKLCH): Vec3 => {
  const rad = (h * Math.PI) / 180;
  return oklabToLinear({ l, a: c * Math.cos(rad), b: c * Math.sin(rad) });
};

const EPS = 1e-6;
const inGamut = (v: Vec3): boolean => v.every((x) => x >= -EPS && x <= 1 + EPS);

/**
 * OKLCH → sRGB. Colours outside the sRGB gamut keep their lightness and hue and
 * lose just enough chroma to fit (binary search), which looks far more natural
 * than clipping each channel.
 */
export function oklchToRgb(lch: OKLCH): RGB {
  const l = Math.min(1, Math.max(0, lch.l));
  const c = Math.max(0, lch.c);
  const h = normaliseHue(lch.h);
  const direct = oklchToLinear({ l, c, h });
  if (inGamut(direct)) return linearToRgb(direct);

  let lo = 0;
  let hi = c;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (inGamut(oklchToLinear({ l, c: mid, h }))) lo = mid;
    else hi = mid;
  }
  return linearToRgb(oklchToLinear({ l, c: lo, h }));
}

/** Perceptual colour difference (ΔE in OKLab). ~0.02 is a just-noticeable difference. */
export function deltaE(a: RGB, b: RGB): number {
  const x = rgbToOklab(a);
  const y = rgbToOklab(b);
  return Math.hypot(x.l - y.l, x.a - y.a, x.b - y.b);
}
