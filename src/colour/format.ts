import type { ColourFormat, Palette, RGB } from "../types";
import { rgbToHex, rgbToHsl } from "./convert";
import { rgbToOklch } from "./oklch";

export const FORMAT_LABELS: Readonly<Record<ColourFormat, string>> = {
  hex: "HEX",
  rgb: "RGB",
  hsl: "HSL",
  oklch: "OKLCH",
};

/** Formats a colour as CSS text that can be pasted straight into a stylesheet. */
export function formatColour(rgb: RGB, format: ColourFormat): string {
  switch (format) {
    case "hex":
      return rgbToHex(rgb);
    case "rgb":
      return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
    case "hsl": {
      const { h, s, l } = rgbToHsl(rgb);
      return `hsl(${Math.round(h) % 360}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
    }
    case "oklch": {
      // CSS Color 4 syntax, as used by Tailwind v4. Hue is omitted (0) for greys.
      const { l, c, h } = rgbToOklch(rgb);
      const hue = c < 0.0005 ? 0 : Math.round(h * 10) / 10;
      return `oklch(${(l * 100).toFixed(1)}% ${c.toFixed(3)} ${hue})`;
    }
  }
}

/** One `Role: value` line per colour — readable on its own and easy to paste into notes or code. */
export function formatPalette(palette: Palette, format: ColourFormat): string {
  return palette.map((c) => `${c.role}: ${formatColour(c.rgb, format)}`).join("\n");
}
