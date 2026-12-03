import type { HSL, RGB } from "../types";

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** Wraps any hue (including negatives) into [0, 360). */
export const normaliseHue = (h: number): number => ((h % 360) + 360) % 360;

const HEX_PATTERN = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

export function isValidHex(hex: string): boolean {
  return HEX_PATTERN.test(hex.trim());
}

/**
 * Parses `#rgb` or `#rrggbb` (the `#` is optional).
 * @throws {Error} if the string is not a valid hex colour.
 */
export function hexToRgb(hex: string): RGB {
  const match = HEX_PATTERN.exec(hex.trim());
  if (!match?.[1]) {
    throw new Error(`Invalid hex colour: "${hex}"`);
  }
  let digits = match[1];
  if (digits.length === 3) {
    digits = digits
      .split("")
      .map((d) => d + d)
      .join("");
  }
  return [
    parseInt(digits.slice(0, 2), 16),
    parseInt(digits.slice(2, 4), 16),
    parseInt(digits.slice(4, 6), 16),
  ];
}

/** Returns a lower-case `#rrggbb` string. Channels are rounded and clamped to 0–255. */
export function rgbToHex([r, g, b]: RGB): string {
  const toHex = (c: number): string => clamp(Math.round(c), 0, 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function rgbToHsl([r8, g8, b8]: RGB): HSL {
  const r = r8 / 255;
  const g = g8 / 255;
  const b = b8 / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;

  if (max === min) {
    return { h: 0, s: 0, l };
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  switch (max) {
    case r:
      h = (g - b) / d + (g < b ? 6 : 0);
      break;
    case g:
      h = (b - r) / d + 2;
      break;
    default:
      h = (r - g) / d + 4;
      break;
  }
  return { h: normaliseHue(h * 60), s, l };
}

export function hslToRgb({ h, s, l }: HSL): RGB {
  const hue = normaliseHue(h) / 360;
  const sat = clamp(s, 0, 1);
  const light = clamp(l, 0, 1);

  if (sat === 0) {
    const v = Math.round(light * 255);
    return [v, v, v];
  }

  const hue2rgb = (p: number, q: number, tIn: number): number => {
    let t = tIn;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };

  const q = light < 0.5 ? light * (1 + sat) : light + sat - light * sat;
  const p = 2 * light - q;
  return [
    Math.round(hue2rgb(p, q, hue + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, hue) * 255),
    Math.round(hue2rgb(p, q, hue - 1 / 3) * 255),
  ];
}

/** A uniformly random sRGB colour. Accepts an injectable RNG for deterministic tests. */
export function randomRgb(rng: () => number = Math.random): RGB {
  const channel = (): number => Math.floor(rng() * 256);
  return [channel(), channel(), channel()];
}
