import { nearestColourName } from "../colour/names";
import type { HarmonyType, Palette } from "../types";

export interface SavedPalette {
  readonly id: string;
  readonly name: string;
  readonly tags: readonly string[];
  readonly favourite: boolean;
  /** The palette's shareable query string, e.g. "?c=ff6936&h=triadic". */
  readonly search: string;
  /** Canonical form used to recognise the same palette (see stateToSearch canonical). */
  readonly key: string;
  /** Hex values for the thumbnail and search, Primary first. */
  readonly colours: readonly string[];
  readonly harmony: HarmonyType;
  readonly createdAt: number;
  readonly updatedAt: number;
}

/** "tag one, Tag Two ,tag one" → ["tag one", "tag two"] */
export function parseTags(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split(/[,\n]/)) {
    const tag = raw.trim().replace(/\s+/g, " ").toLowerCase().slice(0, 32);
    if (tag && !out.includes(tag)) out.push(tag);
  }
  return out.slice(0, 12);
}

export interface NameWording {
  join(first: string, second: string): string;
  readonly untitled: string;
  localise(text: string): string;
}

const ENGLISH: NameWording = { join: (a, b) => `${a} and ${b}`, untitled: "Untitled palette", localise: (s) => s };

/** A readable default name from the two most characterful colours, e.g. "Tomato and Teal". */
export function suggestName(palette: Palette, wording: NameWording = ENGLISH): string {
  const names = palette
    .filter((c) => c.role === "Primary" || c.role === "Secondary" || c.role === "Accent")
    .map((c) => wording.localise(nearestColourName(c.rgb).name));
  const unique = names.filter((n, i) => names.indexOf(n) === i);
  if (unique.length >= 2) return wording.join(unique[0]!, unique[1]!);
  return unique[0] ?? wording.untitled;
}

/**
 * Filters by a free-text query (every word must match the name, a tag, a hex value or the
 * harmony) and optionally favourites. Favourites first, then most recently updated.
 */
export function filterPalettes(list: readonly SavedPalette[], query: string, favouritesOnly: boolean): SavedPalette[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean).map((w) => w.replace(/^#/, ""));
  return list
    .filter((p) => !favouritesOnly || p.favourite)
    .filter((p) => {
      if (words.length === 0) return true;
      const hay = [p.name, ...p.tags, p.harmony, ...p.colours.map((c) => c.replace("#", ""))].join(" ").toLowerCase();
      return words.every((w) => hay.includes(w));
    })
    .sort((a, b) => Number(b.favourite) - Number(a.favourite) || b.updatedAt - a.updatedAt);
}

export function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
