import { describe, expect, it } from "vitest";
import { generatePalette } from "../colour/harmony";
import {
  exportFileName,
  fileSlug,
  toAse,
  toCss,
  toDesignTokens,
  toScss,
  toSvg,
  toTailwind3,
  toTailwind4,
  type ExportInput,
} from "./formats";

const palette = generatePalette([255, 105, 54], "complementary", { model: "hsl", fixContrast: false });
const input = (over: Partial<ExportInput> = {}): ExportInput => ({
  name: "Tomato & Teal",
  palette,
  valueFormat: "hex",
  includeScales: false,
  ...over,
});

describe("text exports", () => {
  it("CSS variables", () => {
    const css = toCss(input());
    expect(css).toContain(":root {");
    expect(css).toContain("  --primary: #ff6936;");
    expect(css).toContain("  --text: #281a16;");
    expect(css.match(/--/g)).toHaveLength(5);
  });

  it("adds 11 scale steps per colour when asked", () => {
    const css = toCss(input({ includeScales: true }));
    expect(css.match(/--/g)).toHaveLength(5 * 12);
    expect(css).toMatch(/--primary-50: #[0-9a-f]{6};/);
    expect(css).toMatch(/--text-950: #[0-9a-f]{6};/);
  });

  it("uses the chosen value format", () => {
    expect(toScss(input({ valueFormat: "rgb" }))).toContain("$primary: rgb(255, 105, 54);");
    expect(toTailwind4(input({ valueFormat: "oklch" }))).toMatch(/--color-primary: oklch\(/);
  });

  it("Tailwind v4 uses an @theme block with --color-* names", () => {
    const tw = toTailwind4(input({ includeScales: true }));
    expect(tw).toContain("@theme {");
    expect(tw).toContain("  --color-secondary: #0b9ccd;");
    expect(tw).toContain("--color-secondary-500:");
  });

  it("Tailwind v3 config is valid JavaScript with DEFAULT and steps", () => {
    const js = toTailwind3(input({ includeScales: true }));
    const config = new Function(js.replace("export default", "return"))() as {
      theme: { extend: { colors: Record<string, Record<string, string>> } };
    };
    expect(config.theme.extend.colors.primary!.DEFAULT).toBe("#ff6936");
    expect(Object.keys(config.theme.extend.colors.primary!)).toHaveLength(12);
    const flat = new Function(toTailwind3(input()).replace("export default", "return"))() as {
      theme: { extend: { colors: Record<string, string> } };
    };
    expect(flat.theme.extend.colors.accent).toBe("#176883");
  });

  it("design tokens follow DTCG 2025.10", () => {
    const json = JSON.parse(toDesignTokens(input({ includeScales: true })));
    expect(json.$schema).toBe("https://www.designtokens.org/schemas/2025.10/format.json");
    expect(json.color.$type).toBe("color");
    expect(json.color.primary.$value).toEqual({ colorSpace: "srgb", components: [1, 0.4118, 0.2118], hex: "#ff6936" });
    expect(json.color.primary.$description).toMatch(/^Primary, /);
    expect(json.color["primary-500"].$value.colorSpace).toBe("srgb");
    expect(Object.keys(json.color)).toHaveLength(1 + 5 * 12);
  });

  it("SVG is well-formed and escapes the name", () => {
    const svg = toSvg(input({ name: `Rock & "Roll" <3` }));
    const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
    expect(doc.querySelector("parsererror")).toBeNull();
    expect(doc.querySelectorAll("text")[0]!.textContent).toBe(`Rock & "Roll" <3`);
    expect(svg).toContain('fill="#ff6936"');
    expect(svg).toContain("#FF6936");
  });
});

/** Minimal ASE reader, written from the format description, to check what we write. */
function readAse(bytes: Uint8Array): { group: string; swatches: { name: string; rgb: number[] }[] } {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let o = 0;
  const sig = String.fromCharCode(...bytes.slice(0, 4));
  if (sig !== "ASEF") throw new Error("bad signature");
  o = 4;
  expect(v.getUint16(o)).toBe(1);
  expect(v.getUint16(o + 2)).toBe(0);
  o += 4;
  const blocks = v.getUint32(o);
  o += 4;
  const readName = (): string => {
    const len = v.getUint16(o);
    o += 2;
    let s = "";
    for (let i = 0; i < len - 1; i++) s += String.fromCharCode(v.getUint16(o + i * 2));
    o += len * 2;
    return s;
  };
  let group = "";
  const swatches: { name: string; rgb: number[] }[] = [];
  for (let b = 0; b < blocks; b++) {
    const type = v.getUint16(o);
    const len = v.getUint32(o + 2);
    o += 6;
    const end = o + len;
    if (type === 0xc001) group = readName();
    if (type === 0x0001) {
      const name = readName();
      const model = String.fromCharCode(...bytes.slice(o, o + 4));
      expect(model).toBe("RGB ");
      o += 4;
      const rgb = [v.getFloat32(o), v.getFloat32(o + 4), v.getFloat32(o + 8)].map((x) => Math.round(x * 255));
      swatches.push({ name, rgb });
    }
    o = end;
  }
  expect(o).toBe(bytes.length);
  return { group, swatches };
}

describe("ASE export", () => {
  it("writes a readable swatch file", () => {
    const { group, swatches } = readAse(toAse(input()));
    expect(group).toBe("Tomato & Teal");
    expect(swatches.map((s) => s.name)).toEqual(["Primary", "Secondary", "Accent", "Background", "Text"]);
    expect(swatches[0]!.rgb).toEqual([255, 105, 54]);
  });

  it("includes scale swatches", () => {
    const { swatches } = readAse(toAse(input({ includeScales: true })));
    expect(swatches).toHaveLength(60);
    expect(swatches[1]!.name).toBe("Primary 50");
  });
});

describe("file names", () => {
  it("slugs names safely", () => {
    expect(fileSlug("Tomato & Teal")).toBe("tomato-and-teal");
    expect(fileSlug("Crème brûlée!!")).toBe("creme-brulee");
    expect(fileSlug("   ")).toBe("palette");
  });

  it("names files per format", () => {
    expect(exportFileName("Tomato & Teal", "css")).toBe("tomato-and-teal.css");
    expect(exportFileName("Tomato & Teal", "tokens")).toBe("tomato-and-teal.tokens.json");
    expect(exportFileName("Tomato & Teal", "tailwind4")).toBe("tomato-and-teal-theme.css");
    expect(exportFileName("x", "tailwind3")).toBe("tailwind.config.js");
  });
});
