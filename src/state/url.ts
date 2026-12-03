import { hexToRgb, isValidHex, rgbToHex } from "../colour/convert";
import {
  COLOUR_MODELS,
  COLOUR_ROLES,
  HARMONY_TYPE_IDS,
  type ColourModel,
  type ColourRole,
  type HarmonyType,
  type Locks,
  type PaletteState,
  type RGB,
} from "../types";

/**
 * Query-string format, kept short so links stay tidy:
 *   ?c=ff6936&h=triadic            base colour + harmony (always present)
 *   &m=hsl                         colour model (omitted when the default, oklch)
 *   &fc=0                          auto-contrast off (omitted when on)
 *   &l=p,s0b9ccd,t281a16           locks: role initial, plus colour for non-primary roles
 */
const KEYS = { colour: "c", harmony: "h", model: "m", fix: "fc", locks: "l" } as const;

const ROLE_CODES: Readonly<Record<ColourRole, string>> = {
  Primary: "p",
  Secondary: "s",
  Accent: "a",
  Background: "b",
  Text: "t",
};

const CODE_TO_ROLE = new Map(COLOUR_ROLES.map((r) => [ROLE_CODES[r], r] as const));

const isOneOf = <T extends string>(list: readonly T[], value: string): value is T =>
  (list as readonly string[]).includes(value);

export type UrlState = Partial<PaletteState>;

function readLocks(raw: string, base: RGB | undefined): Locks {
  const locks: Partial<Record<ColourRole, RGB>> = {};
  for (const token of raw.split(",")) {
    const role = CODE_TO_ROLE.get(token.charAt(0).toLowerCase());
    if (!role) continue;
    if (role === "Primary") {
      if (base) locks.Primary = base;
      continue;
    }
    const hex = token.slice(1);
    if (isValidHex(hex)) locks[role] = hexToRgb(hex);
  }
  return locks;
}

/** Reads whatever valid state is in the query string; invalid or missing values are omitted. */
export function readStateFromSearch(search: string): UrlState {
  const params = new URLSearchParams(search);
  const result: { -readonly [K in keyof PaletteState]?: PaletteState[K] } = {};

  const c = params.get(KEYS.colour);
  if (c && isValidHex(c)) result.base = hexToRgb(c);

  const h = params.get(KEYS.harmony)?.toLowerCase();
  if (h && isOneOf<HarmonyType>(HARMONY_TYPE_IDS, h)) result.harmony = h;

  const m = params.get(KEYS.model)?.toLowerCase();
  if (m && isOneOf<ColourModel>(COLOUR_MODELS, m)) result.model = m;

  const fc = params.get(KEYS.fix);
  if (fc === "0" || fc === "1") result.fixContrast = fc === "1";

  const l = params.get(KEYS.locks);
  if (l) result.locks = readLocks(l, result.base);

  return result;
}

function locksToParam(locks: Locks): string {
  return COLOUR_ROLES.filter((role) => role in locks)
    .map((role) => {
      const rgb = locks[role];
      return role === "Primary" || !rgb ? ROLE_CODES[role] : ROLE_CODES[role] + rgbToHex(rgb).slice(1);
    })
    .join(",");
}

/**
 * Serialises state for the URL. With `canonical`, defaults are written out too —
 * used as an equality key, so two states are equal exactly when their keys match.
 */
export function stateToSearch(state: PaletteState, { canonical = false } = {}): string {
  const params = new URLSearchParams();
  params.set(KEYS.colour, rgbToHex(state.base).slice(1));
  params.set(KEYS.harmony, state.harmony);
  if (canonical || state.model !== "oklch") params.set(KEYS.model, state.model);
  if (canonical || !state.fixContrast) params.set(KEYS.fix, state.fixContrast ? "1" : "0");
  const locks = locksToParam(state.locks);
  if (canonical || locks) params.set(KEYS.locks, locks);
  // Keep commas readable in shared links.
  return `?${params.toString().replace(/%2C/g, ",")}`;
}
