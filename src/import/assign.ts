import { contrastRatio, ensureContrast, WCAG } from "../colour/contrast";
import { deltaE, rgbToOklch } from "../colour/oklch";
import type { ColourRole, Locks, RGB } from "../types";

export interface WeightedColour {
  readonly rgb: RGB;
  /** Prominence, e.g. share of an image. Equal weights are fine for typed colour codes. */
  readonly weight: number;
}

export interface RoleAssignment {
  readonly base: RGB;
  readonly locks: Locks;
  /** Which roles were filled from the input (the rest come from the harmony). */
  readonly assigned: readonly ColourRole[];
  /** True if Text was lightened or darkened to reach AA on Background. */
  readonly textAdjusted: boolean;
}

const hueGap = (a: number, b: number): number => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

/**
 * Turns a set of colours (from an image or pasted codes) into a palette:
 * - Background: the most prominent very light or very dark colour (or the most extreme one).
 * - Text: good contrast on Background, preferring muted colours.
 * - Primary: the most vivid, prominent remaining colour; it becomes the base.
 * - Secondary and Accent: vivid colours that differ most in hue from what's chosen.
 * Roles other than Primary are locked so they survive; missing roles come from the harmony.
 */
export function assignRoles(input: readonly WeightedColour[], options: { fixContrast: boolean }): RoleAssignment | null {
  // Drop near-duplicates, keeping the more prominent.
  const colours: WeightedColour[] = [];
  for (const c of [...input].sort((a, b) => b.weight - a.weight)) {
    if (!colours.some((d) => deltaE(d.rgb, c.rgb) < 0.03)) colours.push(c);
  }
  if (colours.length === 0) return null;
  if (colours.length === 1) return { base: colours[0]!.rgb, locks: {}, assigned: ["Primary"], textAdjusted: false };

  const info = colours.map((c) => ({ ...c, lch: rgbToOklch(c.rgb) }));
  const take = <T>(list: T[], item: T): void => {
    list.splice(list.indexOf(item), 1);
  };
  const pool = [...info];
  const roles: Partial<Record<ColourRole, RGB>> = {};

  // Background
  const extremes = pool.filter((c) => c.lch.l >= 0.9 || c.lch.l <= 0.25);
  const background =
    extremes.sort((a, b) => b.weight - a.weight)[0] ??
    [...pool].sort((a, b) => Math.abs(b.lch.l - 0.55) - Math.abs(a.lch.l - 0.55))[0]!;
  take(pool, background);
  roles.Background = background.rgb;

  // Text, chosen before Primary when there are enough colours: good contrast on the
  // background, strongly preferring muted colours (body text in a vivid red is rarely wanted).
  const vividness = (c: (typeof info)[number]): number => c.lch.c * Math.sqrt(c.weight + 0.05);
  if (pool.length >= 2) {
    const textScore = (c: (typeof info)[number]): number =>
      contrastRatio(c.rgb, background.rgb) * (1 - 0.6 * Math.min(1, c.lch.c / 0.2));
    const text = [...pool].sort((a, b) => textScore(b) - textScore(a))[0]!;
    take(pool, text);
    roles.Text = text.rgb;
  }

  // Primary: the most vivid, prominent remaining colour.
  const primary = [...pool].sort((a, b) => vividness(b) - vividness(a))[0]!;
  take(pool, primary);
  roles.Primary = primary.rgb;

  // Secondary, then Accent: vivid and far in hue from the colours already picked.
  const chosenHues = [primary.lch.h];
  for (const role of ["Secondary", "Accent"] as const) {
    if (pool.length === 0) break;
    const score = (c: (typeof info)[number]): number =>
      c.lch.c * (0.5 + Math.min(...chosenHues.map((h) => hueGap(h, c.lch.h))) / 180) * Math.sqrt(c.weight + 0.05);
    const pick = [...pool].sort((a, b) => score(b) - score(a))[0]!;
    take(pool, pick);
    roles[role] = pick.rgb;
    chosenHues.push(pick.lch.h);
  }

  let textAdjusted = false;
  if (options.fixContrast && roles.Text && roles.Background && contrastRatio(roles.Text, roles.Background) < WCAG.AA) {
    roles.Text = ensureContrast(roles.Text, roles.Background, { canMoveBackground: false }).text;
    textAdjusted = true;
  }

  const locks: Partial<Record<ColourRole, RGB>> = {};
  for (const role of ["Secondary", "Accent", "Background", "Text"] as const) {
    if (roles[role]) locks[role] = roles[role];
  }
  return {
    base: roles.Primary!,
    locks,
    assigned: (["Primary", "Secondary", "Accent", "Background", "Text"] as const).filter((r) => roles[r]),
    textAdjusted,
  };
}
