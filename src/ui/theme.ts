import { ensureContrast, preferredTextTone } from "../colour/contrast";
import { rgbToHex } from "../colour/convert";
import type { Palette, RGB } from "../types";

export const THEME_PREFERENCES = ["system", "light", "dark"] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];
export type ResolvedTheme = "light" | "dark";

const STORAGE_KEY = "colour-palette:theme";

/**
 * Panel surfaces per theme. These must match --surface-1 in styles.css; they are used
 * to derive an accent colour that clears 3:1 (WCAG non-text contrast) against the UI.
 */
const SURFACE: Readonly<Record<ResolvedTheme, RGB>> = {
  light: [246, 246, 246],
  dark: [44, 44, 44],
};

export function loadThemePreference(): ThemePreference {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && (THEME_PREFERENCES as readonly string[]).includes(saved)) return saved as ThemePreference;
  } catch {
    // Storage unavailable; use the system setting.
  }
  return "system";
}

export function saveThemePreference(pref: ThemePreference): void {
  try {
    localStorage.setItem(STORAGE_KEY, pref);
  } catch {
    // Non-essential.
  }
}

const systemQuery = (): MediaQueryList | null =>
  typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: dark)") : null;

export function resolveTheme(pref: ThemePreference): ResolvedTheme {
  if (pref !== "system") return pref;
  return systemQuery()?.matches ? "dark" : "light";
}

/** Applies the theme to <html> and keeps it in sync with the OS while on "system". */
export function applyTheme(pref: ThemePreference, onSystemChange: () => void): () => void {
  const root = document.documentElement;
  const apply = (): void => {
    const resolved = resolveTheme(pref);
    root.dataset.theme = resolved;
    root.style.colorScheme = resolved;
  };
  apply();
  const mq = systemQuery();
  if (pref !== "system" || !mq) return () => {};
  const listener = (): void => {
    apply();
    onSystemChange();
  };
  mq.addEventListener("change", listener);
  return () => mq.removeEventListener("change", listener);
}

/**
 * The interface takes its accent from the palette's Primary, adjusted in lightness
 * (hue kept) so focus rings and selected states stay visible on the current theme.
 */
export function applyAdaptiveAccent(primary: RGB, theme: ResolvedTheme): void {
  const surface = SURFACE[theme];
  const { text: accent } = ensureContrast(primary, surface, { target: 3, canMoveBackground: false });
  const root = document.documentElement.style;
  root.setProperty("--accent", rgbToHex(accent));
  root.setProperty("--accent-ink", preferredTextTone(accent) === "light" ? "#ffffff" : "#000000");
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = theme === "dark" ? "#232323" : "#e9e9e9";
}

/** A favicon made of the current palette: five vertical stripes, like a swatch strip. */
export function updateFavicon(palette: Palette): void {
  const stripes = palette
    .map((c, i) => `<rect x="${i * 6.4}" y="0" width="6.6" height="32" fill="${c.hex}"/>`)
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><clipPath id="r"><rect width="32" height="32" rx="7"/></clipPath><g clip-path="url(#r)">${stripes}</g></svg>`;
  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!link) {
    link = document.createElement("link");
    link.rel = "icon";
    link.type = "image/svg+xml";
    document.head.append(link);
  }
  link.href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
