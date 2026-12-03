/** An sRGB colour with integer channels in the range 0–255. */
export type RGB = readonly [r: number, g: number, b: number];

/** A colour in HSL space: hue in degrees [0, 360), saturation and lightness in [0, 1]. */
export interface HSL {
  readonly h: number;
  readonly s: number;
  readonly l: number;
}

/** Order here is the order of the selector buttons and the 1–8 keyboard shortcuts. */
export const HARMONY_TYPE_IDS = [
  "complementary",
  "analogous",
  "triadic",
  "monochromatic",
  "split-complementary",
  "square",
  "compound",
  "shades",
] as const;

export type HarmonyType = (typeof HARMONY_TYPE_IDS)[number];

export const COLOUR_ROLES = ["Primary", "Secondary", "Accent", "Background", "Text"] as const;

export type ColourRole = (typeof COLOUR_ROLES)[number];

/** Which colour space palettes are derived in. */
export const COLOUR_MODELS = ["oklch", "hsl"] as const;

export type ColourModel = (typeof COLOUR_MODELS)[number];

/**
 * Roles pinned to a fixed colour. For `Primary` the presence of the key is what matters
 * (the primary is always the base colour); for other roles the stored value is used.
 */
export type Locks = Readonly<Partial<Record<ColourRole, RGB>>>;

export interface PaletteColour {
  readonly role: ColourRole;
  readonly rgb: RGB;
  /** Lower-case `#rrggbb`. */
  readonly hex: string;
  readonly locked: boolean;
  /** True when auto-contrast changed this colour from what the harmony produced. */
  readonly adjusted: boolean;
}

export type Palette = readonly PaletteColour[];

export const COLOUR_FORMATS = ["hex", "rgb", "hsl", "oklch"] as const;

export type ColourFormat = (typeof COLOUR_FORMATS)[number];

/** The user's undoable, shareable choices. Everything else is derived from this. */
export interface PaletteState {
  readonly base: RGB;
  readonly harmony: HarmonyType;
  readonly model: ColourModel;
  readonly fixContrast: boolean;
  readonly locks: Locks;
}
