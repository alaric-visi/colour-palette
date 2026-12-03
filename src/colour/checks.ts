import type { ColourRole, Palette, RGB } from "../types";
import { contrastLevel, contrastRatio, preferredTextTone, type ContrastLevel } from "./contrast";

export type ContrastCheckId = "text-bg" | "primary-bg" | "secondary-bg" | "accent-bg" | "label-primary";

export interface ContrastCheck {
  /** Labels and usage notes for each id live in the message catalogue. */
  readonly id: ContrastCheckId;
  /** For "label-primary": whether white or black text was tested. */
  readonly tone?: "white" | "black";
  readonly foreground: RGB;
  readonly background: RGB;
  readonly ratio: number;
  readonly level: ContrastLevel;
}

const WHITE: RGB = [255, 255, 255];
const BLACK: RGB = [0, 0, 0];

/** The pairings that matter when a palette is used for a typical interface. */
export function paletteContrastChecks(palette: Palette): ContrastCheck[] {
  const get = (role: ColourRole): RGB | undefined => palette.find((c) => c.role === role)?.rgb;
  const bg = get("Background");
  const primary = get("Primary");
  const checks: ContrastCheck[] = [];

  const add = (id: ContrastCheckId, fg: RGB | undefined, back: RGB | undefined, tone?: "white" | "black"): void => {
    if (!fg || !back) return;
    const ratio = contrastRatio(fg, back);
    checks.push({ id, ...(tone ? { tone } : {}), foreground: fg, background: back, ratio, level: contrastLevel(ratio) });
  };

  add("text-bg", get("Text"), bg);
  add("primary-bg", primary, bg);
  add("secondary-bg", get("Secondary"), bg);
  add("accent-bg", get("Accent"), bg);
  if (primary) {
    const white = preferredTextTone(primary) === "light";
    add("label-primary", white ? WHITE : BLACK, primary, white ? "white" : "black");
  }
  return checks;
}
