import { formatColour } from "../colour/format";
import { nearestColourName } from "../colour/names";
import { tonalScale } from "../colour/scale";
import type { ColourFormat, ColourRole, Palette, RGB } from "../types";

export const EXPORT_FORMATS = ["css", "scss", "tailwind4", "tailwind3", "tokens", "ase", "svg", "png"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

/** Labels and descriptions for each format live in the message catalogue. */
export interface ExportFormatInfo {
  readonly extension: string;
  readonly mime: string;
  /** Whether the HEX/RGB/HSL/OKLCH value setting applies. */
  readonly usesValueFormat: boolean;
  /** Whether "include tonal scales" applies. */
  readonly supportsScales: boolean;
  readonly kind: "text" | "binary" | "image";
}

export const EXPORT_INFO: Readonly<Record<ExportFormat, ExportFormatInfo>> = {
  css: { extension: "css", mime: "text/css", usesValueFormat: true, supportsScales: true, kind: "text" },
  scss: { extension: "scss", mime: "text/x-scss", usesValueFormat: true, supportsScales: true, kind: "text" },
  tailwind4: { extension: "css", mime: "text/css", usesValueFormat: true, supportsScales: true, kind: "text" },
  tailwind3: { extension: "js", mime: "text/javascript", usesValueFormat: true, supportsScales: true, kind: "text" },
  tokens: { extension: "tokens.json", mime: "application/json", usesValueFormat: false, supportsScales: true, kind: "text" },
  ase: { extension: "ase", mime: "application/octet-stream", usesValueFormat: false, supportsScales: true, kind: "binary" },
  svg: { extension: "svg", mime: "image/svg+xml", usesValueFormat: true, supportsScales: false, kind: "image" },
  png: { extension: "png", mime: "image/png", usesValueFormat: true, supportsScales: false, kind: "image" },
};

export interface ExportInput {
  readonly name: string;
  readonly palette: Palette;
  readonly valueFormat: ColourFormat;
  readonly includeScales: boolean;
  /** Shown on image exports, e.g. "Complementary harmony, OKLCH model". */
  readonly subtitle?: string;
  /** First-line comment / description, e.g. "Sea and Sand, from Colour Palette Generator". */
  readonly credit?: string;
  /** Locale-aware spelling for generated text such as colour names. */
  readonly localise?: (text: string) => string;
}

const identity = (s: string): string => s;

interface TokenEntry {
  readonly role: ColourRole;
  /** e.g. "primary" or "primary-500" */
  readonly key: string;
  readonly step: number | null;
  readonly rgb: RGB;
}

const roleKey = (role: ColourRole): string => role.toLowerCase();

/** Every token in output order: each role, followed by its 50–950 scale when requested. */
export function tokenEntries(palette: Palette, includeScales: boolean): TokenEntry[] {
  return palette.flatMap((c) => [
    { role: c.role, key: roleKey(c.role), step: null, rgb: c.rgb },
    ...(includeScales
      ? tonalScale(c.rgb).map((s) => ({ role: c.role, key: `${roleKey(c.role)}-${s.step}`, step: s.step, rgb: s.rgb }))
      : []),
  ]);
}

const header = (input: ExportInput, comment: (s: string) => string): string =>
  comment(input.credit ?? `${input.name}, from Colour Palette Generator`);

export function toCss(input: ExportInput): string {
  const { palette, valueFormat, includeScales } = input;
  const lines = tokenEntries(palette, includeScales).map((t) => `  --${t.key}: ${formatColour(t.rgb, valueFormat)};`);
  return `${header(input, (s) => `/* ${s} */`)}\n:root {\n${lines.join("\n")}\n}\n`;
}

export function toScss(input: ExportInput): string {
  const { palette, valueFormat, includeScales } = input;
  const lines = tokenEntries(palette, includeScales).map((t) => `$${t.key}: ${formatColour(t.rgb, valueFormat)};`);
  return `${header(input, (s) => `// ${s}`)}\n${lines.join("\n")}\n`;
}

export function toTailwind4(input: ExportInput): string {
  const { palette, valueFormat, includeScales } = input;
  const lines = tokenEntries(palette, includeScales).map((t) => `  --color-${t.key}: ${formatColour(t.rgb, valueFormat)};`);
  return `${header(input, (s) => `/* ${s}. Add after @import "tailwindcss"; */`)}\n@theme {\n${lines.join("\n")}\n}\n`;
}

export function toTailwind3(input: ExportInput): string {
  const { palette, valueFormat, includeScales } = input;
  const q = (s: string): string => `'${s}'`;
  const colours = palette.map((c) => {
    const value = formatColour(c.rgb, valueFormat);
    if (!includeScales) return `        ${roleKey(c.role)}: ${q(value)},`;
    const steps = tonalScale(c.rgb).map((s) => `          ${s.step}: ${q(formatColour(s.rgb, valueFormat))},`);
    return [`        ${roleKey(c.role)}: {`, `          DEFAULT: ${q(value)},`, ...steps, "        },"].join("\n");
  });
  return [
    header(input, (s) => `// ${s}`),
    "/** @type {import('tailwindcss').Config} */",
    "export default {",
    "  theme: {",
    "    extend: {",
    "      colors: {",
    ...colours,
    "      },",
    "    },",
    "  },",
    "};",
    "",
  ].join("\n");
}

const round4 = (n: number): number => Math.round(n * 10000) / 10000;

/** W3C Design Tokens (DTCG) 2025.10: sRGB components in 0–1 with a hex fallback. */
export function toDesignTokens(input: ExportInput): string {
  const { name, palette, includeScales } = input;
  const loc = input.localise ?? identity;
  const tokens: Record<string, unknown> = { $type: "color" };
  for (const t of tokenEntries(palette, includeScales)) {
    const named = nearestColourName(t.rgb);
    tokens[t.key] = {
      $value: {
        colorSpace: "srgb",
        components: t.rgb.map((c) => round4(c / 255)),
        hex: formatColour(t.rgb, "hex"),
      },
      ...(t.step === null ? { $description: loc(`${t.role}, ${named.exact ? "" : "close to "}${named.name}`) } : {}),
    };
  }
  return `${JSON.stringify(
    {
      $schema: "https://www.designtokens.org/schemas/2025.10/format.json",
      $description: input.credit ?? name,
      color: tokens,
    },
    null,
    2,
  )}\n`;
}

/**
 * Adobe Swatch Exchange (ASE) v1.0, big-endian: "ASEF", version, block count, then a group
 * named after the palette containing one RGB global swatch per colour.
 */
export function toAse({ name, palette, includeScales }: ExportInput): Uint8Array<ArrayBuffer> {
  const entries = tokenEntries(palette, includeScales);
  const nameBytes = (s: string): number => (s.length + 1) * 2; // UTF-16BE incl. null terminator

  const groupName = name || "Palette";
  const colourBlockLen = (s: string): number => 2 + nameBytes(s) + 4 + 12 + 2;
  const label = (t: TokenEntry): string => (t.step === null ? t.role : `${t.role} ${t.step}`);

  const total =
    12 + // header
    6 + 2 + nameBytes(groupName) + // group start
    entries.reduce((n, t) => n + 6 + colourBlockLen(label(t)), 0) +
    6; // group end
  const buf = new ArrayBuffer(total);
  const view = new DataView(buf);
  let o = 0;
  const u16 = (v: number): void => {
    view.setUint16(o, v);
    o += 2;
  };
  const u32 = (v: number): void => {
    view.setUint32(o, v);
    o += 4;
  };
  const str = (s: string): void => {
    u16(s.length + 1);
    for (let i = 0; i < s.length; i++) u16(s.charCodeAt(i));
    u16(0);
  };
  const ascii = (s: string): void => {
    for (let i = 0; i < s.length; i++) view.setUint8(o++, s.charCodeAt(i));
  };

  ascii("ASEF");
  u16(1);
  u16(0);
  u32(entries.length + 2);

  u16(0xc001);
  u32(2 + nameBytes(groupName));
  str(groupName);

  for (const t of entries) {
    const n = label(t);
    u16(0x0001);
    u32(colourBlockLen(n));
    str(n);
    ascii("RGB ");
    for (const c of t.rgb) {
      view.setFloat32(o, c / 255);
      o += 4;
    }
    u16(0); // 0 = global swatch
  }

  u16(0xc002);
  u32(0);
  return new Uint8Array(buf);
}

// ---------------------------------------------------------------------------
// Share card (SVG; the PNG is drawn with the same layout on a canvas)
// ---------------------------------------------------------------------------

export const CARD = { width: 1200, height: 630, margin: 56, gap: 6, top: 168, blockHeight: 300, radius: 18 } as const;

const escapeXml = (s: string): string =>
  s.replace(/[<>&'"]/g, (ch) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[ch]!);

export interface CardChip {
  readonly x: number;
  readonly width: number;
  readonly colour: string;
  readonly role: string;
  readonly name: string;
  readonly value: string;
}

/** Shared geometry for SVG and PNG so both images match exactly. */
export function cardLayout(input: ExportInput): CardChip[] {
  const loc = input.localise ?? identity;
  const n = input.palette.length;
  const inner = CARD.width - CARD.margin * 2;
  const width = (inner - CARD.gap * (n - 1)) / n;
  return input.palette.map((c, i) => {
    const named = nearestColourName(c.rgb);
    return {
      x: CARD.margin + i * (width + CARD.gap),
      width,
      colour: c.hex,
      role: c.role,
      name: loc(named.exact ? named.name : `≈ ${named.name}`),
      value: formatColour(c.rgb, input.valueFormat === "hex" ? "hex" : input.valueFormat),
    };
  });
}

export function toSvg(input: ExportInput): string {
  const chips = cardLayout(input);
  const font = `'Instrument Sans', 'Instrument Sans Variable', Helvetica, Arial, sans-serif`;
  const labelTop = CARD.top + CARD.blockHeight;
  const labelHeight = CARD.height - CARD.margin + 12 - labelTop;
  const body = chips
    .map(
      (c) => `  <rect x="${c.x}" y="${CARD.top}" width="${c.width}" height="${CARD.blockHeight}" fill="${c.colour}"/>
  <rect x="${c.x}" y="${labelTop}" width="${c.width}" height="${labelHeight}" fill="#ffffff"/>
  <text x="${c.x + 18}" y="${labelTop + 32}" font-size="16" fill="#555555">${escapeXml(c.role)}</text>
  <text x="${c.x + 18}" y="${labelTop + 64}" font-size="24" font-weight="600" fill="#1a1a1a" font-stretch="condensed">${escapeXml(c.name)}</text>
  <text x="${c.x + 18}" y="${labelTop + 96}" font-size="17" fill="#1a1a1a">${escapeXml(input.valueFormat === "hex" ? c.value.toUpperCase() : c.value)}</text>`,
    )
    .join("\n");
  const clipW = CARD.width - CARD.margin * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD.width}" height="${CARD.height}" viewBox="0 0 ${CARD.width} ${CARD.height}" font-family="${font}">
  <rect width="${CARD.width}" height="${CARD.height}" fill="#e9e9e9"/>
  <text x="${CARD.margin}" y="92" font-size="44" font-weight="600" fill="#1a1a1a" font-stretch="condensed">${escapeXml(input.name)}</text>
  ${input.subtitle ? `<text x="${CARD.margin}" y="128" font-size="18" fill="#555555">${escapeXml(input.subtitle)}</text>` : ""}
  <clipPath id="strip"><rect x="${CARD.margin}" y="${CARD.top}" width="${clipW}" height="${CARD.height - CARD.margin + 12 - CARD.top}" rx="${CARD.radius}"/></clipPath>
  <rect x="${CARD.margin}" y="${CARD.top}" width="${clipW}" height="${CARD.height - CARD.margin + 12 - CARD.top}" rx="${CARD.radius}" fill="#d6d6d6"/>
  <g clip-path="url(#strip)">
${body}
  </g>
</svg>
`;
}

/** A safe file name from the palette name. */
export function fileSlug(name: string): string {
  const slug = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "palette";
}

export function exportFileName(name: string, format: ExportFormat): string {
  if (format === "tailwind3") return "tailwind.config.js";
  const suffix = format === "tailwind4" ? "-theme" : "";
  return `${fileSlug(name)}${suffix}.${EXPORT_INFO[format].extension}`;
}

/** Text content for the text formats (and SVG). */
export function exportText(format: ExportFormat, input: ExportInput): string | null {
  switch (format) {
    case "css":
      return toCss(input);
    case "scss":
      return toScss(input);
    case "tailwind4":
      return toTailwind4(input);
    case "tailwind3":
      return toTailwind3(input);
    case "tokens":
      return toDesignTokens(input);
    case "svg":
      return toSvg(input);
    default:
      return null;
  }
}
