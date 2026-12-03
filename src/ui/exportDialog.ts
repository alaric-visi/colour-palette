import { FORMAT_LABELS } from "../colour/format";
import { EXPORT_FORMATS, EXPORT_INFO, exportFileName, exportText, toAse, type ExportFormat, type ExportInput } from "../export/formats";
import { renderPng } from "../export/png";
import { COLOUR_FORMATS, type ColourFormat } from "../types";
import { t, type MessageKey } from "../i18n";
import { h } from "./dom";
import { downloadBlob } from "./download";
import { createModal } from "./modal";

export interface ExportDialogDeps {
  /** Palette, name and subtitle at the moment of export. */
  current(): Pick<ExportInput, "name" | "palette" | "subtitle">;
  /** The app's current copy format, used as the default value format. */
  appFormat(): ColourFormat;
  copyText(text: string, success: string): Promise<boolean>;
  notify(message: string): void;
  /** Called after a successful copy or download (for usage statistics). */
  onExported?(format: ExportFormat): void;
}

export interface ExportDialog {
  open(): void;
}

const PREF_KEY = "colour-palette:export";

interface Prefs {
  format: ExportFormat;
  includeScales: boolean;
}

function loadPrefs(): Prefs {
  try {
    const raw = JSON.parse(localStorage.getItem(PREF_KEY) ?? "{}") as Partial<Prefs>;
    return {
      format: raw.format && (EXPORT_FORMATS as readonly string[]).includes(raw.format) ? raw.format : "css",
      includeScales: raw.includeScales === true,
    };
  } catch {
    return { format: "css", includeScales: false };
  }
}

const formatLabel = (f: ExportFormat): string => t(`export.format.${f}.label` as MessageKey);

export function createExportDialog(deps: ExportDialogDeps): ExportDialog {
  const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
  const overlay = $<HTMLDivElement>("exportOverlay");
  const formatsBox = $<HTMLDivElement>("exportFormats");
  const valueSelect = $<HTMLSelectElement>("exportValueFormat");
  const scales = $<HTMLInputElement>("exportScales");
  const fileName = $<HTMLParagraphElement>("exportFilename");
  const code = $<HTMLPreElement>("exportCode");
  const image = $<HTMLImageElement>("exportImage");
  const note = $<HTMLParagraphElement>("exportNote");
  const copyBtn = $<HTMLButtonElement>("exportCopy");
  const copyLabel = copyBtn.querySelector("span")!;
  const downloadBtn = $<HTMLButtonElement>("exportDownload");
  const modal = createModal(overlay, $<HTMLButtonElement>("exportClose"));

  const prefs = loadPrefs();
  let valueFormat: ColourFormat = "hex";
  let imageUrl: string | null = null;
  let renderToken = 0;

  formatsBox.replaceChildren(
    ...EXPORT_FORMATS.map((f) =>
      h("label", { className: "format-option" }, {}, [
        (() => {
          const input = h("input", {}, { type: "radio", name: "exportFormat", value: f });
          input.checked = f === prefs.format;
          input.addEventListener("change", () => {
            prefs.format = f;
            savePrefs();
            void render();
          });
          return input;
        })(),
        h("span", { className: "format-option-text" }, {}, [
          h("span", { className: "format-option-label", textContent: formatLabel(f) }),
          h("span", { className: "format-option-desc", textContent: t(`export.format.${f}.description` as MessageKey) }),
        ]),
      ]),
    ),
  );
  valueSelect.replaceChildren(...COLOUR_FORMATS.map((f) => h("option", { textContent: FORMAT_LABELS[f] }, { value: f })));
  valueSelect.addEventListener("change", () => {
    valueFormat = valueSelect.value as ColourFormat;
    void render();
  });
  scales.addEventListener("change", () => {
    prefs.includeScales = scales.checked;
    savePrefs();
    void render();
  });

  function savePrefs(): void {
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
    } catch {
      // Non-essential.
    }
  }

  const input = (): ExportInput => ({ ...deps.current(), valueFormat, includeScales: prefs.includeScales });

  const clearImage = (): void => {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    imageUrl = null;
  };

  async function render(): Promise<void> {
    const token = ++renderToken;
    const info = EXPORT_INFO[prefs.format];
    const data = input();
    valueSelect.disabled = !info.usesValueFormat;
    scales.disabled = !info.supportsScales;
    scales.closest("label")?.classList.toggle("is-disabled", !info.supportsScales);
    fileName.textContent = exportFileName(data.name, prefs.format);

    code.hidden = info.kind !== "text";
    image.hidden = info.kind !== "image";
    note.hidden = true;
    copyBtn.disabled = false;
    copyLabel.textContent = t(info.kind === "image" ? "export.copyImage" : "export.copy");

    if (info.kind === "text") {
      code.firstElementChild!.textContent = exportText(prefs.format, data) ?? "";
    } else if (prefs.format === "ase") {
      const count = data.palette.length * (data.includeScales ? 12 : 1);
      note.hidden = false;
      note.textContent = t("export.ase.note", { count, name: data.name });
      copyBtn.disabled = true;
    } else {
      clearImage();
      const blob =
        prefs.format === "svg"
          ? new Blob([exportText("svg", data) ?? ""], { type: "image/svg+xml" })
          : await renderPng(data);
      if (token !== renderToken) return;
      imageUrl = URL.createObjectURL(blob);
      image.src = imageUrl;
      image.alt = t("export.image.alt", { format: formatLabel(prefs.format), name: data.name });
      if (prefs.format === "png" && typeof ClipboardItem === "undefined") copyBtn.disabled = true;
    }
  }

  async function makeBlob(): Promise<Blob> {
    const data = input();
    const info = EXPORT_INFO[prefs.format];
    if (prefs.format === "png") return renderPng(data);
    if (prefs.format === "ase") return new Blob([toAse(data)], { type: info.mime });
    return new Blob([exportText(prefs.format, data) ?? ""], { type: info.mime });
  }

  copyBtn.addEventListener("click", async () => {
    if (prefs.format === "png") {
      try {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": renderPng(input()) })]);
        deps.notify(t("export.imageCopied"));
        deps.onExported?.(prefs.format);
      } catch {
        deps.notify(t("export.imageCopyFailed"));
      }
      return;
    }
    const text = exportText(prefs.format, input());
    if (text !== null && (await deps.copyText(text, t("export.copied", { format: formatLabel(prefs.format) })))) deps.onExported?.(prefs.format);
  });

  downloadBtn.addEventListener("click", async () => {
    try {
      const name = exportFileName(input().name, prefs.format);
      downloadBlob(await makeBlob(), name);
      deps.notify(t("export.downloaded", { file: name }));
      deps.onExported?.(prefs.format);
    } catch (err) {
      deps.notify(err instanceof Error ? err.message : t("export.failed"));
    }
  });

  return {
    open() {
      valueFormat = deps.appFormat();
      valueSelect.value = valueFormat;
      scales.checked = prefs.includeScales;
      void render();
      modal.open(formatsBox.querySelector<HTMLInputElement>("input:checked"));
    },
  };
}
