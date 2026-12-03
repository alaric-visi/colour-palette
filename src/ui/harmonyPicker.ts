import { HARMONY_TYPES } from "../colour/harmony";
import { HARMONY_TYPE_IDS, type HarmonyType } from "../types";
import { t, type MessageKey } from "../i18n";
import { h } from "./dom";

const SVG_NS = "http://www.w3.org/2000/svg";

export const harmonyLabel = (id: HarmonyType): string => t(`harmony.${id}.label` as MessageKey);

export interface HarmonyPicker {
  setValue(value: HarmonyType): void;
}

/**
 * A tiny diagram of a harmony's recipe: each dot is a palette colour at its hue offset
 * from the base (top). Distance from the centre follows its lightness factor, so
 * monochromatic and shades show as a single spoke of lighter and darker steps.
 */
export function harmonyGlyph(id: HarmonyType): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 32 32");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "harmony-glyph");
  const add = (tag: string, attrs: Record<string, string | number>): void => {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    svg.append(el);
  };
  add("circle", { cx: 16, cy: 16, r: 14, class: "glyph-ring" });
  const points = [
    { hueShift: 0, lightFactor: 1, base: true },
    ...HARMONY_TYPES[id].variants.map((v) => ({ ...v, base: false })),
  ];
  for (const p of points) {
    const r = 4 + 10 * Math.min(1, p.lightFactor / 1.1);
    const rad = (p.hueShift * Math.PI) / 180;
    const x = 16 + r * Math.sin(rad);
    const y = 16 - r * Math.cos(rad);
    add("line", { x1: 16, y1: 16, x2: x, y2: y, class: "glyph-spoke" });
    add("circle", { cx: x, cy: y, r: p.base ? 3 : 2.2, class: p.base ? "glyph-dot is-base" : "glyph-dot" });
  }
  return svg;
}

/** Vertical radio list of harmonies with glyphs, shortcut numbers and (toggleable) explanations. */
export function createHarmonyPicker(container: HTMLElement, onSelect: (id: HarmonyType) => void): HarmonyPicker {
  const buttons = HARMONY_TYPE_IDS.map((id, i) => {
    const descId = `harmony-desc-${id}`;
    const btn = h(
      "button",
      { className: "harmony-option" },
      { type: "button", role: "radio", "data-value": id, "aria-describedby": descId },
      [
        harmonyGlyph(id),
        h("span", { className: "harmony-name", textContent: harmonyLabel(id) }),
        h("kbd", { className: "harmony-key", textContent: String(i + 1) }, { "aria-hidden": "true" }),
        h("span", { className: "harmony-desc explain", textContent: t(`harmony.${id}.description` as MessageKey) }, { id: descId }),
      ],
    );
    btn.addEventListener("click", () => onSelect(id));
    return btn;
  });
  container.replaceChildren(...buttons);

  container.addEventListener("keydown", (e) => {
    const delta = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (delta === undefined) return;
    e.preventDefault();
    const idx = buttons.findIndex((b) => b === document.activeElement);
    const next = buttons[(idx + delta + buttons.length) % buttons.length];
    next?.focus();
    next?.click();
  });

  return {
    setValue(value) {
      for (const btn of buttons) {
        const active = btn.dataset.value === value;
        btn.classList.toggle("active", active);
        btn.setAttribute("aria-checked", String(active));
        btn.tabIndex = active ? 0 : -1;
      }
    },
  };
}
