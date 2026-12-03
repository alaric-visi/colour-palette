import { preferredTextTone } from "../colour/contrast";
import { formatColour } from "../colour/format";
import { nearestColourName } from "../colour/names";
import { localise, t } from "../i18n";
import { COLOUR_FORMATS, type ColourFormat, type ColourRole, type Palette, type PaletteColour, type RGB } from "../types";
import { h } from "./dom";
import { icon, ICONS } from "./icons";

export interface PaletteViewHandlers {
  onCopy(colour: PaletteColour): void;
  onToggleLock(role: ColourRole): void;
}

export interface RenderOptions {
  /** Transforms colours for display only (e.g. colour-vision simulation). Labels stay true. */
  readonly display: (rgb: RGB) => RGB;
}

export interface PaletteView {
  render(palette: Palette, format: ColourFormat, options: RenderOptions): void;
  /** Brief "Copied" confirmation on the chip that was copied. */
  flashCopied(role: ColourRole): void;
}

interface ChipRefs {
  readonly chip: HTMLElement;
  readonly colour: HTMLButtonElement;
  readonly copied: HTMLSpanElement;
  readonly role: HTMLSpanElement;
  readonly lock: HTMLButtonElement;
  readonly name: HTMLParagraphElement;
  readonly code: HTMLParagraphElement;
  readonly alt: HTMLParagraphElement;
  readonly tag: HTMLSpanElement;
}

const COPIED_MS = 1100;

/**
 * The palette as a swatch strip: five chips edge to edge, each a block of colour with a
 * printed-style label beneath (role, nearest colour name, value), like a paint sample card.
 */
export function createPaletteView(container: HTMLElement, handlers: PaletteViewHandlers): PaletteView {
  let chips: ChipRefs[] = [];
  let current: Palette = [];
  const timers = new Map<ColourRole, ReturnType<typeof setTimeout>>();

  const createChip = (index: number): ChipRefs => {
    const copied = h("span", { className: "chip-copied", textContent: t("chip.copied") }, { "aria-hidden": "true" });
    const colour = h("button", { className: "chip-colour" }, { type: "button" }, [copied]);
    colour.addEventListener("click", () => {
      const c = current[index];
      if (c) handlers.onCopy(c);
    });

    const lock = h("button", { className: "lock-btn" }, { type: "button" });
    lock.addEventListener("click", () => {
      const c = current[index];
      if (c) handlers.onToggleLock(c.role);
    });

    const role = h("span", { className: "chip-role" });
    const name = h("p", { className: "chip-name" });
    const code = h("p", { className: "chip-code" });
    const alt = h("p", { className: "chip-alt" });
    const tag = h("span", {
      className: "chip-tag",
      textContent: t("chip.adjusted"),
      title: t("chip.adjusted.title"),
    });

    const chip = h("article", { className: "chip" }, {}, [
      colour,
      h("div", { className: "chip-label" }, {}, [h("div", { className: "chip-top" }, {}, [role, lock]), name, code, alt, tag]),
    ]);
    // Lets the View Transitions API morph each chip between palettes.
    chip.style.setProperty("view-transition-name", `chip-${index}`);
    return { chip, colour, copied, role, lock, name, code, alt, tag };
  };

  const updateChip = (refs: ChipRefs, colour: PaletteColour, format: ColourFormat, display: RenderOptions["display"]): void => {
    const shown = formatColour(colour.rgb, format);
    const seen = display(colour.rgb);
    const named = nearestColourName(colour.rgb);
    const name = localise(named.name);

    refs.chip.classList.toggle("is-locked", colour.locked);
    refs.colour.style.backgroundColor = `rgb(${seen[0]} ${seen[1]} ${seen[2]})`;
    refs.colour.dataset.tone = preferredTextTone(seen);
    refs.colour.setAttribute("aria-label", t(named.exact ? "chip.copy" : "chip.copy.approx", { role: colour.role, name, value: shown }));
    refs.role.textContent = colour.role;

    refs.lock.replaceChildren(icon(colour.locked ? ICONS.lock : ICONS.unlock));
    refs.lock.setAttribute("aria-pressed", String(colour.locked));
    refs.lock.setAttribute("aria-label", t("chip.lock", { role: colour.role }));
    refs.lock.title = colour.locked
      ? t("chip.unlock.title", { role: colour.role })
      : t(colour.role === "Primary" ? "chip.lockPrimary.title" : "chip.lock.title", { role: colour.role });

    refs.name.replaceChildren(
      ...(named.exact ? [] : [h("span", { className: "approx", textContent: "≈ ", title: t("chip.approx.title") })]),
      document.createTextNode(name),
    );
    refs.code.textContent = format === "hex" ? shown.toUpperCase() : shown;
    refs.alt.replaceChildren(
      ...COLOUR_FORMATS.filter((f) => f !== format).map((f) => h("span", { textContent: formatColour(colour.rgb, f) })),
    );
    refs.tag.hidden = !colour.adjusted;
  };

  return {
    render(palette, format, { display }) {
      current = palette;
      if (chips.length !== palette.length) {
        chips = palette.map((_, i) => createChip(i));
        container.replaceChildren(...chips.map((c) => c.chip));
      }
      palette.forEach((colour, i) => {
        const refs = chips[i];
        if (refs) updateChip(refs, colour, format, display);
      });
    },
    flashCopied(role) {
      const refs = chips[current.findIndex((c) => c.role === role)];
      if (!refs) return;
      clearTimeout(timers.get(role));
      refs.chip.classList.remove("is-copied");
      void refs.chip.offsetWidth; // restart the animation on repeated copies
      refs.chip.classList.add("is-copied");
      timers.set(role, setTimeout(() => refs.chip.classList.remove("is-copied"), COPIED_MS));
    },
  };
}
