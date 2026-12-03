import { enGB, type MessageKey, type Messages } from "./messages";
import { toUsSpelling } from "./spelling";

export const LOCALES = ["en-GB", "en-US"] as const;
export type Locale = (typeof LOCALES)[number];

export const LOCALE_LABELS: Readonly<Record<Locale, string>> = {
  "en-GB": "British (colour)",
  "en-US": "American (color)",
};

const STORAGE_KEY = "colour-palette:locale";

/** Hand-written US strings, for anything the spelling transform can't handle. */
const US_OVERRIDES: Partial<Messages> = {};

const catalogues: Partial<Record<Locale, Messages>> = { "en-GB": enGB };

function catalogue(locale: Locale): Messages {
  let c = catalogues[locale];
  if (!c) {
    const derived = {} as Record<MessageKey, string>;
    for (const key of Object.keys(enGB) as MessageKey[]) derived[key] = US_OVERRIDES[key] ?? toUsSpelling(enGB[key]);
    c = catalogues[locale] = derived;
  }
  return c;
}

let current: Locale = "en-GB";

/** Saved choice, else the browser's preference: US English gets American spelling, everyone else British. */
export function detectLocale(languages: readonly string[] = typeof navigator === "undefined" ? [] : navigator.languages): Locale {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && (LOCALES as readonly string[]).includes(saved)) return saved as Locale;
  } catch {
    // Storage unavailable.
  }
  const firstEnglish = languages.find((l) => l.toLowerCase().startsWith("en"));
  return firstEnglish?.toLowerCase() === "en-us" ? "en-US" : "en-GB";
}

export function saveLocale(locale: Locale): void {
  try {
    localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    // Non-essential.
  }
}

export function setLocale(locale: Locale): void {
  current = locale;
}

export function getLocale(): Locale {
  return current;
}

/** Looks up a message and fills {placeholders}. */
export function t(key: MessageKey, params: Record<string, string | number> = {}): string {
  const text = catalogue(current)[key];
  return text.replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match));
}

/** Picks key.one for 1 and the plain key otherwise ({count} is filled in). */
export function tCount(key: MessageKey, count: number, params: Record<string, string | number> = {}): string {
  const one = `${key}.one` as MessageKey;
  return count === 1 && one in enGB ? t(one, params) : t(key, { ...params, count });
}

/** Locale-aware spelling for generated text such as colour names ("Dark Slate Grey"). */
export function localise(text: string): string {
  return current === "en-US" ? toUsSpelling(text) : text;
}

/**
 * Translates static markup:
 *   data-i18n="key"                    → textContent
 *   data-i18n-html="key"               → innerHTML (only for our own catalogue strings)
 *   data-i18n-attr="title:key;aria-label:key2"
 */
export function translateDocument(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>("[data-i18n]").forEach((el) => {
    el.textContent = t(el.dataset.i18n as MessageKey);
  });
  root.querySelectorAll<HTMLElement>("[data-i18n-html]").forEach((el) => {
    el.innerHTML = t(el.dataset.i18nHtml as MessageKey);
  });
  root.querySelectorAll<HTMLElement>("[data-i18n-attr]").forEach((el) => {
    for (const pair of el.dataset.i18nAttr!.split(";")) {
      const [attr, key] = pair.split(":").map((s) => s.trim());
      if (attr && key) el.setAttribute(attr, t(key as MessageKey));
    }
  });
  if (root === document) {
    document.documentElement.lang = current;
    document.title = t("app.name");
    document.querySelector('meta[name="description"]')?.setAttribute("content", t("app.description"));
  }
}

export type { MessageKey };
