import type { ContrastCheck } from "../colour/checks";
import type { Palette, RGB } from "../types";
import { t, type MessageKey } from "../i18n";
import { h } from "./dom";

const css = ([r, g, b]: RGB): string => `rgb(${r}, ${g}, ${b})`;

const LEVEL_CLASS = {
  AAA: "pass",
  AA: "pass",
  "AA Large": "partial",
  Fail: "fail",
} as const;

export interface ContrastViewState {
  readonly checks: readonly ContrastCheck[];
  readonly palette: Palette;
  readonly fixContrast: boolean;
  readonly display: (rgb: RGB) => RGB;
}

/** Renders the WCAG contrast table. Ratios are always for the true colours, not the simulated ones. */
export function renderContrast(list: HTMLElement, note: HTMLElement, state: ContrastViewState): void {
  list.replaceChildren(
    ...state.checks.map((check) => {
      const preview = h("span", { className: "contrast-preview", textContent: "Aa" }, { "aria-hidden": "true" });
      preview.style.color = css(state.display(check.foreground));
      preview.style.backgroundColor = css(state.display(check.background));
      return h("li", { className: "contrast-row" }, {}, [
        preview,
        h("span", { className: "contrast-label" }, {}, [
          h("strong", {
            textContent: t((check.tone ? `contrast.${check.id}.label.${check.tone}` : `contrast.${check.id}.label`) as MessageKey),
          }),
          h("span", { className: "contrast-usage", textContent: t(`contrast.${check.id}.usage` as MessageKey) }),
        ]),
        h("span", { className: "contrast-ratio", textContent: `${check.ratio.toFixed(2)}:1` }),
        h("span", { className: `contrast-badge is-${LEVEL_CLASS[check.level]}`, textContent: t(`contrast.level.${check.level}` as MessageKey) }),
      ]);
    }),
  );

  const text = state.palette.find((c) => c.role === "Text");
  const bg = state.palette.find((c) => c.role === "Background");
  const textBg = state.checks.find((c) => c.id === "text-bg");
  let message = "";
  if (!state.fixContrast) {
    message = t("contrast.note.off");
  } else if (textBg && textBg.ratio < 4.5 && text?.locked && bg?.locked) {
    message = t("contrast.note.bothLocked");
  } else if (text?.adjusted) {
    message = t("contrast.note.text");
  } else if (bg?.adjusted) {
    message = t("contrast.note.background");
  }
  note.textContent = message;
  note.hidden = message === "";
}
