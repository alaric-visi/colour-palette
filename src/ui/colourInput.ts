import { hexToRgb, rgbToHex } from "../colour/convert";
import { parseColour, type ColourResolver } from "../colour/parse";
import type { RGB } from "../types";

export interface ColourInputOptions {
  readonly picker: HTMLInputElement;
  readonly text: HTMLInputElement;
  readonly resolve?: ColourResolver | undefined;
  /** Live, uncommitted change (dragging the picker, typing a valid colour). */
  onPreview(rgb: RGB): void;
  /** The user has settled on a colour. */
  onCommit(rgb: RGB): void;
  /** The user abandoned an edit (Escape, or left an invalid value). */
  onCancel(): void;
}

export interface ColourInput {
  /** Reflect a colour chosen elsewhere (random, undo…). Won't overwrite text the user is typing. */
  sync(rgb: RGB): void;
}

/**
 * Binds the native picker and the free-text field together. The text field accepts
 * hex, rgb(), hsl() and — via the resolver — CSS named colours and other CSS syntaxes.
 */
export function bindColourInput(opts: ColourInputOptions): ColourInput {
  const { picker, text, resolve } = opts;
  let lastSynced = picker.value;

  const showHex = (hex: string): void => {
    text.value = hex.toUpperCase();
    setInvalid(false);
  };

  const setInvalid = (invalid: boolean): void => {
    if (invalid) text.setAttribute("aria-invalid", "true");
    else text.removeAttribute("aria-invalid");
    text.classList.toggle("is-invalid", invalid);
  };

  // --- Native picker: preview while dragging (one update per frame), commit on release ---
  let frame = 0;
  picker.addEventListener("input", () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => opts.onPreview(hexToRgb(picker.value)));
  });
  picker.addEventListener("change", () => {
    cancelAnimationFrame(frame);
    opts.onCommit(hexToRgb(picker.value));
  });

  // --- Text field: preview valid input as you type, commit on Enter/blur ---
  text.addEventListener("input", () => {
    const rgb = parseColour(text.value, resolve);
    setInvalid(rgb === null && text.value.trim() !== "");
    if (rgb) {
      picker.value = rgbToHex(rgb);
      opts.onPreview(rgb);
    }
  });

  const commitText = (): void => {
    const rgb = parseColour(text.value, resolve);
    if (rgb) {
      opts.onCommit(rgb);
      showHex(rgbToHex(rgb)); // normalise e.g. "teal" → "#008080"
    } else {
      opts.onCancel();
      showHex(lastSynced);
    }
  };

  text.addEventListener("change", commitText);
  text.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commitText();
      text.select();
    } else if (e.key === "Escape") {
      e.preventDefault();
      opts.onCancel();
      showHex(lastSynced);
      text.select();
    }
  });
  text.addEventListener("focus", () => text.select());

  return {
    sync(rgb) {
      const hex = rgbToHex(rgb);
      lastSynced = hex;
      picker.value = hex;
      if (document.activeElement !== text) showHex(hex);
    },
  };
}
