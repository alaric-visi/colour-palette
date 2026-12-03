import { preferredTextTone } from "../colour/contrast";
import { rgbToHex } from "../colour/convert";
import { nearestColourName } from "../colour/names";
import type { WeightedColour } from "../import/assign";
import { parseColourList } from "../import/codes";
import { coloursFromImage } from "../import/imageColours";
import type { RGB } from "../types";
import { localise, t, tCount } from "../i18n";
import { h } from "./dom";
import { createModal } from "./modal";

export interface ImportDialogDeps {
  /** Use one colour as the base, keeping the current harmony. */
  onUseBase(rgb: RGB, source: "image" | "codes"): void;
  /** Build the whole palette from these colours. */
  onUseAll(colours: WeightedColour[], source: "image" | "codes"): void;
}

export interface ImportDialog {
  open(tab?: "image" | "codes"): void;
  openWithFile(file: File): void;
  openWithText(text: string): void;
  readonly isOpen: boolean;
}

type Tab = "image" | "codes";

export function createImportDialog(deps: ImportDialogDeps): ImportDialog {
  const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
  const overlay = $<HTMLDivElement>("importOverlay");
  const modal = createModal(overlay, $<HTMLButtonElement>("importClose"));
  const tabs: Record<Tab, HTMLButtonElement> = { image: $("tabImage"), codes: $("tabCodes") };
  const panels: Record<Tab, HTMLDivElement> = { image: $("panelImage"), codes: $("panelCodes") };
  const fileInput = $<HTMLInputElement>("importFile");
  const dropzone = $<HTMLLabelElement>("dropzone");
  const result = $<HTMLDivElement>("imageResult");
  const preview = $<HTMLImageElement>("importPreview");
  const imageSwatches = $<HTMLDivElement>("imageSwatches");
  const imageError = $<HTMLParagraphElement>("imageError");
  const another = $<HTMLButtonElement>("importAnother");
  const codes = $<HTMLTextAreaElement>("importCodes");
  const codeSwatches = $<HTMLDivElement>("codeSwatches");
  const codeLabel = $<HTMLParagraphElement>("codeSwatchesLabel");
  const status = $<HTMLParagraphElement>("importStatus");
  const useAll = $<HTMLButtonElement>("importUseAll");

  let tab: Tab = "image";
  let imageColours: WeightedColour[] = [];
  let codeColours: WeightedColour[] = [];
  let previewUrl: string | null = null;

  const current = (): WeightedColour[] => (tab === "image" ? imageColours : codeColours);

  function updateActions(): void {
    const n = current().length;
    useAll.disabled = n === 0;
    useAll.textContent = t(n > 5 ? "import.useTopFive" : n === 1 ? "import.useOne" : "import.useAll");
    status.textContent = t(n > 0 ? "import.status.select" : tab === "image" ? "import.status.image" : "import.status.codes");
  }

  function selectTab(next: Tab, focus = false): void {
    tab = next;
    (Object.keys(tabs) as Tab[]).forEach((t) => {
      const active = t === next;
      tabs[t].setAttribute("aria-selected", String(active));
      tabs[t].tabIndex = active ? 0 : -1;
      panels[t].hidden = !active;
    });
    if (focus) tabs[next].focus();
    updateActions();
  }

  function renderSwatches(container: HTMLElement, colours: WeightedColour[], showShare: boolean): void {
    container.replaceChildren(
      ...colours.map((c) => {
        const hex = rgbToHex(c.rgb);
        const name = localise(nearestColourName(c.rgb).name);
        const share = showShare ? `${Math.max(1, Math.round(c.weight * 100))}%` : "";
        // The accessible name is the visible text with hidden context around it, so speech
        // and voice-control users hear and can say exactly what is shown.
        const hidden = (text: string): HTMLSpanElement => h("span", { className: "visually-hidden", textContent: text });
        const btn = h("button", { className: "import-swatch" }, { type: "button", title: t("import.swatch.title") }, [
          hidden(t("import.swatch.use")),
          h("span", { className: "import-swatch-hex", textContent: hex.toUpperCase() }),
          hidden(t(share ? "import.swatch.closeShare" : "import.swatch.close", { name })),
          ...(share ? [h("span", { className: "import-swatch-share", textContent: share }), hidden(t("import.swatch.share"))] : []),
        ]);
        btn.style.backgroundColor = hex;
        btn.dataset.tone = preferredTextTone(c.rgb);
        btn.addEventListener("click", () => {
          modal.close();
          deps.onUseBase(c.rgb, tab);
        });
        return btn;
      }),
    );
  }

  async function loadFile(file: File): Promise<void> {
    selectTab("image");
    imageError.hidden = true;
    dropzone.classList.add("is-busy");
    try {
      const { url, colours } = await coloursFromImage(file);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = url;
      preview.src = url;
      imageColours = colours;
      result.hidden = false;
      dropzone.hidden = true;
      renderSwatches(imageSwatches, colours, true);
      if (colours.length === 0) {
        imageError.textContent = t("import.error.transparent");
        imageError.hidden = false;
      }
    } catch (err) {
      imageError.textContent = err instanceof Error ? err.message : t("import.error.unreadable");
      imageError.hidden = false;
    } finally {
      dropzone.classList.remove("is-busy");
      updateActions();
    }
  }

  function parseCodes(): void {
    codeColours = parseColourList(codes.value).map((rgb) => ({ rgb, weight: 1 }));
    codeLabel.hidden = codeColours.length === 0;
    codeLabel.textContent = tCount("import.codes.found", codeColours.length);
    renderSwatches(codeSwatches, codeColours, false);
    updateActions();
  }

  // --- Wiring ---
  (Object.keys(tabs) as Tab[]).forEach((t) => tabs[t].addEventListener("click", () => selectTab(t)));
  overlay.querySelector('[role="tablist"]')!.addEventListener("keydown", (e) => {
    const key = (e as KeyboardEvent).key;
    if (key !== "ArrowLeft" && key !== "ArrowRight") return;
    e.preventDefault();
    selectTab(tab === "image" ? "codes" : "image", true);
  });
  fileInput.addEventListener("change", () => {
    const file = fileInput.files?.[0];
    if (file) void loadFile(file);
    fileInput.value = "";
  });
  dropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropzone.classList.add("is-over");
  });
  dropzone.addEventListener("dragleave", () => dropzone.classList.remove("is-over"));
  dropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    e.stopPropagation();
    dropzone.classList.remove("is-over");
    const file = e.dataTransfer?.files[0];
    if (file) void loadFile(file);
  });
  another.addEventListener("click", () => {
    result.hidden = true;
    dropzone.hidden = false;
    imageColours = [];
    updateActions();
    fileInput.click();
  });
  codes.addEventListener("input", parseCodes);
  useAll.addEventListener("click", () => {
    const colours = current();
    if (colours.length === 0) return;
    modal.close();
    deps.onUseAll(colours, tab);
  });

  return {
    open(t = tab) {
      selectTab(t);
      modal.open(t === "codes" ? codes : tabs[t]);
    },
    openWithFile(file) {
      if (!modal.isOpen) modal.open(tabs.image);
      void loadFile(file);
    },
    openWithText(text) {
      selectTab("codes");
      codes.value = text;
      parseCodes();
      if (!modal.isOpen) modal.open(codes);
    },
    get isOpen() {
      return modal.isOpen;
    },
  };
}
