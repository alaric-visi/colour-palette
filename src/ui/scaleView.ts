import { preferredTextTone } from "../colour/contrast";
import { formatColour } from "../colour/format";
import { closestStep, tonalScale, type ScaleSwatch } from "../colour/scale";
import type { ColourFormat, ColourRole, Palette, RGB } from "../types";
import { t } from "../i18n";
import { h } from "./dom";

export type ScaleCopyHandler = (label: string, value: string) => void;

export interface ScaleRow {
  readonly role: ColourRole;
  readonly steps: readonly ScaleSwatch[];
}

export function buildScales(palette: Palette): ScaleRow[] {
  return palette.map((c) => ({ role: c.role, steps: tonalScale(c.rgb) }));
}

/** CSS custom properties, e.g. `--primary-500: #ff6936;` — ready to paste into `:root {}`. */
export function scalesToCss(rows: readonly ScaleRow[], format: ColourFormat): string {
  return [
    ":root {",
    ...rows.flatMap((row) =>
      row.steps.map((s) => `  --${row.role.toLowerCase()}-${s.step}: ${formatColour(s.rgb, format)};`),
    ),
    "}",
  ].join("\n");
}

export function renderScales(
  container: HTMLElement,
  palette: Palette,
  format: ColourFormat,
  display: (rgb: RGB) => RGB,
  onCopy: ScaleCopyHandler,
): void {
  const rows = buildScales(palette);
  container.replaceChildren(
    ...rows.map((row, r) => {
      const nearest = closestStep(palette[r]!.rgb);
      return h("div", { className: "scale-row" }, { role: "group", "aria-label": t("scales.row", { role: row.role }) }, [
        h("span", { className: "scale-role", textContent: row.role }),
        h(
          "div",
          { className: "scale-chips" },
          {},
          row.steps.map((s) => {
            const value = formatColour(s.rgb, format);
            const seen = display(s.rgb);
            const chip = h(
              "button",
              {
                className: "scale-chip",
                textContent: String(s.step),
                title: t(s.step === nearest ? "scales.chip.title.nearest" : "scales.chip.title", { role: row.role, step: s.step, value }),
              },
              { type: "button", "aria-label": t("scales.chip", { role: row.role, step: s.step, value }) },
            );
            chip.style.backgroundColor = `rgb(${seen[0]}, ${seen[1]}, ${seen[2]})`;
            chip.dataset.tone = preferredTextTone(seen);
            chip.classList.toggle("is-nearest", s.step === nearest);
            chip.addEventListener("click", () => onCopy(`${row.role} ${s.step}`, value));
            return chip;
          }),
        ),
      ]);
    }),
  );
}
