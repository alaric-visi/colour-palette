import type { RGB } from "../types";
import { hexToRgb, hslToRgb, isValidHex } from "./convert";
import { oklchToRgb } from "./oklch";

/**
 * Turns any CSS colour string into a canonical form (`#rrggbb` or `rgb[a](...)`),
 * or `null` if it isn't a colour. In the browser this is backed by the canvas API,
 * which lets us accept named colours and modern syntaxes without shipping tables.
 */
export type ColourResolver = (input: string) => string | null;

const clamp255 = (n: number): number => Math.round(Math.min(255, Math.max(0, n)));

/** Parses a number token, optionally with a `%` suffix. Returns null for anything else. */
function parseNumber(token: string): { value: number; percent: boolean } | null {
  const percent = token.endsWith("%");
  const raw = percent ? token.slice(0, -1) : token;
  if (raw === "" || !/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/.test(raw)) return null;
  return { value: Number(raw), percent };
}

const HUE_UNITS: Record<string, number> = { deg: 1, grad: 0.9, rad: 180 / Math.PI, turn: 360 };

function parseHue(token: string): number | null {
  const unit = /(deg|grad|rad|turn)$/.exec(token)?.[1];
  const num = parseNumber(unit ? token.slice(0, -unit.length) : token);
  if (!num || num.percent) return null;
  return num.value * (unit ? (HUE_UNITS[unit] ?? 1) : 1);
}

/** Splits the inside of `fn(...)` on commas, slashes and whitespace; accepts 3 or 4 components. */
function splitArgs(args: string): string[] | null {
  const parts = args.split(/[\s,/]+/).filter(Boolean);
  return parts.length === 3 || parts.length === 4 ? parts : null;
}

function parseRgbArgs(args: string): RGB | null {
  const parts = splitArgs(args);
  if (!parts) return null;
  const channels = parts.slice(0, 3).map(parseNumber);
  if (channels.some((c) => c === null)) return null;
  const [r, g, b] = channels.map((c) => clamp255(c!.percent ? (c!.value * 255) / 100 : c!.value));
  return [r!, g!, b!];
}

function parseHslArgs(args: string): RGB | null {
  const parts = splitArgs(args);
  if (!parts) return null;
  const h = parseHue(parts[0]!);
  const s = parseNumber(parts[1]!);
  const l = parseNumber(parts[2]!);
  if (h === null || !s || !l) return null;
  // CSS Color 4 allows bare numbers for s/l in modern syntax; treat them as percentages.
  return hslToRgb({ h, s: s.value / 100, l: l.value / 100 });
}

function parseOklchArgs(args: string): RGB | null {
  const parts = splitArgs(args);
  if (!parts) return null;
  const l = parseNumber(parts[0]!);
  const c = parseNumber(parts[1]!);
  const h = parts[2] === "none" ? 0 : parseHue(parts[2]!);
  if (!l || !c || h === null) return null;
  // L is 0–1 or a percentage; C is a number or a percentage of 0.4 (CSS Color 4).
  return oklchToRgb({ l: l.percent ? l.value / 100 : l.value, c: c.percent ? (c.value / 100) * 0.4 : c.value, h });
}

/**
 * Parses hex (`#f60`, `ff6600`), `rgb()`/`rgba()`, `hsl()`/`hsla()` (legacy or modern syntax) and `oklch()`.
 * Anything else (named colours, `lab()`, `color()`…) is passed to the optional resolver. Alpha is ignored.
 */
export function parseColour(input: string, resolve?: ColourResolver): RGB | null {
  const s = input.trim().toLowerCase();
  if (!s) return null;
  if (isValidHex(s)) return hexToRgb(s);

  const fn = /^(rgba?|hsla?|oklch)\(\s*([^()]*)\)$/.exec(s);
  if (fn) {
    if (fn[1] === "oklch") return parseOklchArgs(fn[2]!);
    return fn[1]!.startsWith("rgb") ? parseRgbArgs(fn[2]!) : parseHslArgs(fn[2]!);
  }

  if (resolve) {
    const resolved = resolve(input.trim());
    // Recurse without the resolver: its output is always hex or rgb().
    if (resolved) return parseColour(resolved);
  }
  return null;
}
