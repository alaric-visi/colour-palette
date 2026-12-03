import { rgbToHex } from "../colour/convert";
import { parseColour } from "../colour/parse";
import type { RGB } from "../types";

/**
 * Finds every colour in free text: hex codes (with or without #, e.g. in a Coolors link
 * like coolors.co/264653-2a9d8f-e9c46a) and rgb()/hsl()/oklch() functions.
 * Order is preserved and duplicates removed.
 */
export function parseColourList(text: string, max = 12): RGB[] {
  const pattern = /(?:rgba?|hsla?|oklch)\([^()]*\)|#[0-9a-f]{6}\b|#[0-9a-f]{3}\b|(?<![0-9a-z#])[0-9a-f]{6}(?![0-9a-z])/gi;
  const seen = new Set<string>();
  const out: RGB[] = [];
  for (const match of text.matchAll(pattern)) {
    const rgb = parseColour(match[0]);
    if (!rgb) continue;
    const hex = rgbToHex(rgb);
    if (seen.has(hex)) continue;
    seen.add(hex);
    out.push(rgb);
    if (out.length >= max) break;
  }
  return out;
}
