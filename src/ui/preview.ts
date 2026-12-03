import { preferredTextTone } from "../colour/contrast";
import type { Palette, RGB } from "../types";

/**
 * Feeds the palette into the mock-ups as CSS custom properties:
 * --m-primary, --m-secondary, --m-accent, --m-background, --m-text,
 * plus --m-on-<role> (black or white, whichever reads better on that colour).
 * The mock-up markup and styles live in index.html / styles.css.
 */
export function applyPreviewColours(root: HTMLElement, palette: Palette, display: (rgb: RGB) => RGB): void {
  for (const colour of palette) {
    const [r, g, b] = display(colour.rgb);
    const key = colour.role.toLowerCase();
    root.style.setProperty(`--m-${key}`, `rgb(${r} ${g} ${b})`);
    root.style.setProperty(`--m-on-${key}`, preferredTextTone([r, g, b]) === "light" ? "#ffffff" : "#000000");
  }
}
