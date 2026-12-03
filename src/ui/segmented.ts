import { h } from "./dom";

export interface SegmentedOption<T extends string> {
  readonly value: T;
  readonly label: string;
  readonly title?: string;
}

export interface Segmented<T extends string> {
  setValue(value: T): void;
}

/**
 * A radio-group of buttons with roving tabindex and arrow-key navigation (WAI-ARIA radio pattern).
 * `className` styles each button; the active one gets `.active` and `aria-checked="true"`.
 */
export function createSegmented<T extends string>(
  container: HTMLElement,
  options: readonly SegmentedOption<T>[],
  className: string,
  onSelect: (value: T) => void,
): Segmented<T> {
  const buttons = options.map((opt) => {
    const btn = h(
      "button",
      { className, textContent: opt.label, ...(opt.title ? { title: opt.title } : {}) },
      { type: "button", role: "radio", "data-value": opt.value },
    );
    btn.addEventListener("click", () => onSelect(opt.value));
    return btn;
  });
  container.replaceChildren(...buttons);

  container.addEventListener("keydown", (e) => {
    const delta = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (delta === undefined) return;
    e.preventDefault();
    const idx = buttons.findIndex((b) => b === document.activeElement);
    const next = buttons[(idx + delta + buttons.length) % buttons.length];
    if (next) {
      next.focus();
      next.click();
    }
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
