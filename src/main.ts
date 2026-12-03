import "@fontsource-variable/instrument-sans/wdth.css";
import "./styles.css";
import { paletteContrastChecks } from "./colour/checks";
import { randomRgb } from "./colour/convert";
import { formatColour, formatPalette, FORMAT_LABELS } from "./colour/format";
import { COLOUR_MODEL_LABELS, DEFAULT_GENERATE_OPTIONS, generatePalette } from "./colour/harmony";
import { simulateVision, VISION_TYPES, type VisionType } from "./colour/vision";
import { detectLocale, getLocale, LOCALE_LABELS, LOCALES, localise, saveLocale, setLocale, t, translateDocument, type Locale, type MessageKey } from "./i18n";
import { createStore, statesEqual, type ChangeSource } from "./state/store";
import { readStateFromSearch, stateToSearch } from "./state/url";
import {
  COLOUR_FORMATS,
  COLOUR_MODELS,
  HARMONY_TYPE_IDS,
  type ColourFormat,
  type ColourRole,
  type Palette,
  type PaletteColour,
  type PaletteState,
  type RGB,
} from "./types";
import { createCanvasResolver } from "./ui/canvasResolver";
import { copyToClipboard } from "./ui/clipboard";
import { bindColourInput } from "./ui/colourInput";
import { renderContrast } from "./ui/contrastView";
import { byId, h } from "./ui/dom";
import { createHarmonyPicker, harmonyLabel } from "./ui/harmonyPicker";
import { createModal } from "./ui/modal";
import { createNotifier } from "./ui/notification";
import { createPaletteView } from "./ui/paletteView";
import { applyPreviewColours } from "./ui/preview";
import { buildScales, renderScales, scalesToCss } from "./ui/scaleView";
import { createSegmented } from "./ui/segmented";
import { getShortcut, SHORTCUT_HELP } from "./ui/shortcuts";
import {
  applyAdaptiveAccent,
  applyTheme,
  loadThemePreference,
  resolveTheme,
  saveThemePreference,
  THEME_PREFERENCES,
  updateFavicon,
  type ThemePreference,
} from "./ui/theme";
import { createWheel } from "./ui/wheel";
import { setUpPwa } from "./ui/pwa";
import { browserAnalytics, browserOptedOut } from "./analytics";
import { assignRoles, type WeightedColour } from "./import/assign";
import { parseColourList } from "./import/codes";
import { openLibrary } from "./library/db";
import { suggestName, type SavedPalette } from "./library/model";
import { createExportDialog } from "./ui/exportDialog";
import { createImportDialog } from "./ui/importDialog";
import { createLibrary, type Library } from "./ui/libraryView";
import { ICONS } from "./ui/icons";
import { isTextEntry } from "./ui/shortcuts";

const FORMAT_STORAGE_KEY = "colour-palette:format";

const THEME_ICONS: Readonly<Record<ThemePreference, string>> = {
  system: "M12 22c5.52 0 10-4.48 10-10S17.52 2 12 2 2 6.48 2 12s4.48 10 10 10zm1-17.93c3.94.49 7 3.85 7 7.93s-3.05 7.44-7 7.93V4.07z",
  light:
    "M12 7a5 5 0 100 10 5 5 0 000-10zM2 13h2a1 1 0 000-2H2a1 1 0 000 2zm18 0h2a1 1 0 000-2h-2a1 1 0 000 2zM11 2v2a1 1 0 002 0V2a1 1 0 00-2 0zm0 18v2a1 1 0 002 0v-2a1 1 0 00-2 0zM5.99 4.58a1 1 0 00-1.41 1.41l1.06 1.06a1 1 0 001.41-1.41L5.99 4.58zm12.37 12.37a1 1 0 00-1.41 1.41l1.06 1.06a1 1 0 001.41-1.41l-1.06-1.06zm1.06-10.96a1 1 0 00-1.41-1.41l-1.06 1.06a1 1 0 001.41 1.41l1.06-1.06zM7.05 18.36a1 1 0 00-1.41-1.41l-1.06 1.06a1 1 0 001.41 1.41l1.06-1.06z",
  dark: "M12 3a9 9 0 109 9c0-.46-.04-.92-.1-1.36a5.389 5.389 0 01-4.4 2.26 5.403 5.403 0 01-3.14-9.8c-.44-.06-.9-.1-1.36-.1z",
};

const themeLabel = (pref: ThemePreference): string => t(`theme.${pref}` as MessageKey);
const visionLabel = (v: VisionType): string => t(`vision.${v}` as MessageKey);

function loadFormat(): ColourFormat {
  try {
    const saved = localStorage.getItem(FORMAT_STORAGE_KEY);
    if (saved && (COLOUR_FORMATS as readonly string[]).includes(saved)) return saved as ColourFormat;
  } catch {
    // Storage can be unavailable (privacy modes, sandboxed frames) — fall back to the default.
  }
  return "hex";
}

function saveFormat(format: ColourFormat): void {
  try {
    localStorage.setItem(FORMAT_STORAGE_KEY, format);
  } catch {
    // Non-essential preference; ignore.
  }
}

const cycle = <T>(list: readonly T[], current: T): T => list[(list.indexOf(current) + 1) % list.length]!;

const prefersReducedMotion = (): boolean =>
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Runs a DOM update inside a View Transition where supported, so the strip morphs between palettes. */
function withTransition(update: () => void): void {
  if (typeof document.startViewTransition !== "function" || prefersReducedMotion() || document.hidden) {
    update();
    return;
  }
  document.startViewTransition(update);
}

function init(): void {
  setLocale(detectLocale());
  translateDocument();
  const els = {
    palette: byId("paletteContainer", HTMLDivElement),
    brandMark: byId("brandMark", HTMLSpanElement),
    themeBtn: byId("themeBtn", HTMLButtonElement),
    randomBtn: byId("randomBtn", HTMLButtonElement),
    undoBtn: byId("undoBtn", HTMLButtonElement),
    redoBtn: byId("redoBtn", HTMLButtonElement),
    copyAllBtn: byId("copyAllBtn", HTMLButtonElement),
    shortcutsBtn: byId("shortcutsBtn", HTMLButtonElement),
    picker: byId("primaryColour", HTMLInputElement),
    colourText: byId("colourText", HTMLInputElement),
    wheel: byId("wheel", HTMLDivElement),
    harmonyButtons: byId("harmonyButtons", HTMLDivElement),
    modelButtons: byId("modelButtons", HTMLDivElement),
    fixContrast: byId("fixContrast", HTMLInputElement),
    formatButtons: byId("formatButtons", HTMLDivElement),
    visionSelect: byId("visionSelect", HTMLSelectElement),
    visionBanner: byId("visionBanner", HTMLParagraphElement),
    previewRoot: byId("previewRoot", HTMLDivElement),
    contrastList: byId("contrastList", HTMLUListElement),
    contrastNote: byId("contrastNote", HTMLParagraphElement),
    scalesPanel: byId("scalesPanel", HTMLDetailsElement),
    scalesContainer: byId("scalesContainer", HTMLDivElement),
    copyScalesBtn: byId("copyScalesBtn", HTMLButtonElement),
    controlPanel: byId("controlPanel", HTMLElement),
    sheetToggle: byId("sheetToggle", HTMLButtonElement),
    shortcutList: byId("shortcutList", HTMLDListElement),
    notification: byId("notification", HTMLDivElement),
    notificationText: byId("notificationText", HTMLSpanElement),
    shortcutsOverlay: byId("shortcutsOverlay", HTMLDivElement),
    shortcutsClose: byId("shortcutsClose", HTMLButtonElement),
    importBtn: byId("importBtn", HTMLButtonElement),
    libraryBtn: byId("libraryBtn", HTMLButtonElement),
    libraryCount: byId("libraryCount", HTMLSpanElement),
    saveBtn: byId("saveBtn", HTMLButtonElement),
    saveIcon: document.getElementById("saveIcon") as SVGPathElement | null,
    saveLabel: byId("saveLabel", HTMLSpanElement),
    exportBtn: byId("exportBtn", HTMLButtonElement),
    dropOverlay: byId("dropOverlay", HTMLDivElement),
  };

  // --- State: URL first (shared links), otherwise a random colour like the original ---
  const fromUrl = readStateFromSearch(location.search);
  const initial: PaletteState = {
    base: fromUrl.base ?? randomRgb(),
    harmony: fromUrl.harmony ?? "complementary",
    model: fromUrl.model ?? DEFAULT_GENERATE_OPTIONS.model,
    fixContrast: fromUrl.fixContrast ?? DEFAULT_GENERATE_OPTIONS.fixContrast,
    locks: fromUrl.locks ?? {},
  };
  const store = createStore(initial);
  history.replaceState(null, "", stateToSearch(initial));

  // View-only preferences (not part of the shareable palette).
  let format = loadFormat();
  let vision: VisionType = "normal";
  let themePref = loadThemePreference();
  let palette: Palette = [];
  let lastRendered: PaletteState | null = null;

  const display = (rgb: RGB): RGB => simulateVision(rgb, vision);

  // --- Usage statistics (inert unless configured at build time) ---
  const analytics = browserAnalytics();
  const analyticsSetting = document.getElementById("analyticsSetting");
  const analyticsToggle = document.getElementById("analyticsToggle") as HTMLInputElement | null;
  const analyticsHelp = document.getElementById("analyticsHelp");
  if (analytics.configured && analyticsSetting && analyticsToggle && analyticsHelp) {
    const blocked = browserOptedOut(navigator as Navigator & { globalPrivacyControl?: boolean });
    analyticsSetting.hidden = false;
    analyticsHelp.hidden = false;
    analyticsToggle.checked = analytics.enabled;
    analyticsToggle.disabled = blocked;
    if (blocked) analyticsHelp.textContent = t("footer.analytics.blocked");
    analyticsToggle.addEventListener("change", () => analytics.setUserEnabled(analyticsToggle.checked));
  }
  analytics.pageview();

  // --- Components ---
  const notifier = createNotifier(els.notification, els.notificationText);
  const shortcutsModal = createModal(els.shortcutsOverlay, els.shortcutsClose);
  const view = createPaletteView(els.palette, {
    onCopy: (colour) => void copyColour(colour),
    onToggleLock: (role) => toggleLock(role),
  });
  const wheel = createWheel(els.wheel, {
    onPreview: (base) => store.preview({ base }),
    onCommit: (base) => store.commit({ base }),
  });
  const harmonyPicker = createHarmonyPicker(els.harmonyButtons, (harmony) => {
    store.commit({ harmony });
    analytics.track({ name: "Harmony", props: { type: harmony } });
  });

  const modelSelector = createSegmented(
    els.modelButtons,
    COLOUR_MODELS.map((m) => ({ value: m, label: COLOUR_MODEL_LABELS[m], title: t(`panel.model.${m}.title` as MessageKey) })),
    "segment",
    (model) => {
      store.commit({ model });
      analytics.track({ name: "Model", props: { model } });
    },
  );

  const formatSelector = createSegmented(
    els.formatButtons,
    COLOUR_FORMATS.map((f) => ({ value: f, label: FORMAT_LABELS[f], title: t("toolbar.format.title", { format: FORMAT_LABELS[f] }) })),
    "segment",
    (f) => setFormat(f),
  );

  els.visionSelect.replaceChildren(...VISION_TYPES.map((v) => h("option", { textContent: visionLabel(v) }, { value: v })));

  const colourInput = bindColourInput({
    picker: els.picker,
    text: els.colourText,
    resolve: createCanvasResolver(),
    onPreview: (base) => store.preview({ base }),
    onCommit: (base) => store.commit({ base }),
    onCancel: () => store.cancelPreview(),
  });

  els.shortcutList.replaceChildren(
    ...SHORTCUT_HELP.flatMap(({ keys, description }) => [
      h("dt", {}, {}, keys.flatMap((k, i) => {
        const label = k.startsWith("shortcuts.") ? t(k as MessageKey) : k;
        return i ? [document.createTextNode(" "), h("kbd", { textContent: label })] : [h("kbd", { textContent: label })];
      })),
      h("dd", { textContent: t(description) }),
    ]),
  );

  // --- Theme ---
  let stopThemeSync = (): void => {};
  function setTheme(pref: ThemePreference): void {
    themePref = pref;
    saveThemePreference(pref);
    stopThemeSync();
    stopThemeSync = applyTheme(pref, () => applyChromeColours());
    els.themeBtn.replaceChildren(
      (() => {
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("viewBox", "0 0 24 24");
        svg.setAttribute("aria-hidden", "true");
        const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
        p.setAttribute("d", THEME_ICONS[pref]);
        p.setAttribute("fill", "currentColor");
        svg.append(p);
        return svg;
      })(),
    );
    els.themeBtn.setAttribute("aria-label", t("theme.change", { current: themeLabel(pref) }));
    els.themeBtn.title = t("theme.title", { current: themeLabel(pref) });
    applyChromeColours();
  }

  /** The interface's own colours that follow the palette: accent, brand mark, favicon. */
  function applyChromeColours(): void {
    const primary = palette[0];
    if (!primary) return;
    applyAdaptiveAccent(primary.rgb, resolveTheme(themePref));
    els.brandMark.replaceChildren(
      ...palette.map((c) => {
        const s = document.createElement("span");
        s.style.backgroundColor = c.hex;
        return s;
      }),
    );
    updateFavicon(palette);
  }

  // --- Rendering ---
  function renderDerived(): void {
    const state = store.state;
    view.render(palette, format, { display });
    wheel.render(palette, state.model, display);
    applyPreviewColours(els.previewRoot, palette, display);
    renderContrast(els.contrastList, els.contrastNote, {
      checks: paletteContrastChecks(palette),
      palette,
      fixContrast: state.fixContrast,
      display,
    });
    if (els.scalesPanel.open) {
      renderScales(els.scalesContainer, palette, format, display, (label, value) => void copyText(value, t("toast.scaleCopied", { label, value })));
    }
    els.visionBanner.hidden = vision === "normal";
    els.visionBanner.textContent = t("vision.banner", { vision: visionLabel(vision).toLowerCase() });
  }

  function render(state: PaletteState, source: ChangeSource | "init"): void {
    // Morph only for a genuinely new palette, not while dragging or when a preview is committed.
    const isNew = source !== "preview" && source !== "cancel" && source !== "init" && (lastRendered === null || !statesEqual(state, lastRendered));
    lastRendered = state;

    const update = (): void => {
      palette = generatePalette(state.base, state.harmony, state);
      renderDerived();
      colourInput.sync(state.base);
      harmonyPicker.setValue(state.harmony);
      modelSelector.setValue(state.model);
      els.fixContrast.checked = state.fixContrast;
      els.undoBtn.disabled = !store.canUndo;
      els.redoBtn.disabled = !store.canRedo;
      applyChromeColours();
      syncSaveState();
    };
    if (isNew) withTransition(update);
    else update();
  }

  store.subscribe((state, source) => {
    render(state, source);
    // Deliberate changes get their own browser-history entry so Back/Forward work.
    if (source === "commit" || source === "undo" || source === "redo") {
      const search = stateToSearch(state);
      if (search !== location.search) history.pushState(null, "", search);
    }
  });

  window.addEventListener("popstate", () => {
    const fromHistory = readStateFromSearch(location.search);
    // The URL omits default values, so an absent field means "default", not "unchanged".
    store.restore({
      base: fromHistory.base ?? store.state.base,
      harmony: fromHistory.harmony ?? "complementary",
      model: fromHistory.model ?? DEFAULT_GENERATE_OPTIONS.model,
      fixContrast: fromHistory.fixContrast ?? DEFAULT_GENERATE_OPTIONS.fixContrast,
      locks: fromHistory.locks ?? {},
    });
  });

  // --- Library ---
  let library: Library | null = null;
  els.saveBtn.disabled = true;

  const canonicalKey = (): string => stateToSearch(store.state, { canonical: true });
  const savedEntry = (): SavedPalette | undefined => library?.findByKey(canonicalKey());
  const paletteName = (): string =>
    savedEntry()?.name ??
    suggestName(palette, { join: (a, b) => t("save.nameJoin", { first: a, second: b }), untitled: t("save.untitled"), localise });

  function syncSaveState(): void {
    if (!library) return;
    const entry = savedEntry();
    els.saveLabel.textContent = t(entry ? "toolbar.saved" : "toolbar.save");
    els.saveIcon?.setAttribute("d", entry ? ICONS.bookmarkFilled : ICONS.bookmark);
    els.saveBtn.classList.toggle("is-saved", Boolean(entry));
    els.saveBtn.title = entry ? t("toolbar.saved.title", { name: entry.name }) : t("toolbar.save.title");
    els.libraryCount.hidden = library.count === 0;
    els.libraryCount.textContent = String(library.count);
    els.libraryBtn.setAttribute("aria-label", library.count === 1 ? t("header.library.aria.one") : t("header.library.aria", { count: library.count }));
  }

  void openLibrary().then(async (storeImpl) => {
    library = await createLibrary({
      store: storeImpl,
      current: () => ({ state: store.state, palette, search: stateToSearch(store.state), key: canonicalKey() }),
      onOpen: (entry) => {
        const s = readStateFromSearch(entry.search);
        store.commit({
          base: s.base ?? store.state.base,
          harmony: s.harmony ?? "complementary",
          model: s.model ?? DEFAULT_GENERATE_OPTIONS.model,
          fixContrast: s.fixContrast ?? DEFAULT_GENERATE_OPTIONS.fixContrast,
          locks: s.locks ?? {},
        });
        notifier.show(t("toast.opened", { name: entry.name }));
      },
      notify: (message, action) => notifier.show(message, action),
      onChange: syncSaveState,
      onSaved: () => analytics.track({ name: "Save" }),
    });
    els.saveBtn.disabled = false;
    syncSaveState();
  });

  // --- Import ---
  function useImported(colours: WeightedColour[], source: "image" | "codes"): void {
    const result = assignRoles(colours, { fixContrast: store.state.fixContrast });
    if (!result) return;
    store.commit({ base: result.base, locks: result.locks });
    analytics.track({ name: "Import", props: { source, use: "all" } });
    const note = t(`toast.${result.assigned.length < 5 ? "importPartial" : "importFull"}.${source}` as MessageKey);
    notifier.show(result.textAdjusted ? t("toast.textAdjusted", { note }) : note, { label: t("toast.undo"), onClick: () => store.undo() });
  }

  const importer = createImportDialog({
    onUseBase: (rgb, source) => {
      store.commit({ base: rgb });
      analytics.track({ name: "Import", props: { source, use: "base" } });
      notifier.show(t("toast.importBase"), { label: t("toast.undo"), onClick: () => store.undo() });
    },
    onUseAll: useImported,
  });

  // --- Export ---
  const exporter = createExportDialog({
    current: () => ({
      name: paletteName(),
      palette,
      subtitle: t("export.subtitle", { harmony: harmonyLabel(store.state.harmony), model: COLOUR_MODEL_LABELS[store.state.model] }),
      credit: t("export.credit", { name: paletteName(), app: t("app.name") }),
      localise,
    }),
    appFormat: () => format,
    copyText: (text, success) => copyText(text, success),
    notify: (message) => notifier.show(message),
    onExported: (f) => analytics.track({ name: "Export", props: { format: f } }),
  });

  // --- Drop an image anywhere, or paste an image or colour codes ---
  let dragDepth = 0;
  const hasImage = (e: DragEvent): boolean => Array.from(e.dataTransfer?.items ?? []).some((i) => i.kind === "file" && i.type.startsWith("image/"));
  window.addEventListener("dragenter", (e) => {
    if (!hasImage(e)) return;
    dragDepth++;
    els.dropOverlay.hidden = false;
  });
  window.addEventListener("dragleave", () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) els.dropOverlay.hidden = true;
  });
  window.addEventListener("dragover", (e) => {
    if (hasImage(e)) e.preventDefault();
  });
  window.addEventListener("drop", (e) => {
    dragDepth = 0;
    els.dropOverlay.hidden = true;
    const file = Array.from(e.dataTransfer?.files ?? []).find((f) => f.type.startsWith("image/"));
    if (!file) return;
    e.preventDefault();
    importer.openWithFile(file);
  });
  document.addEventListener("paste", (e) => {
    if (isTextEntry(e.target) || anyDialogOpen()) return;
    const file = Array.from(e.clipboardData?.files ?? []).find((f) => f.type.startsWith("image/"));
    if (file) {
      e.preventDefault();
      importer.openWithFile(file);
      return;
    }
    const text = e.clipboardData?.getData("text") ?? "";
    if (parseColourList(text).length > 0) {
      e.preventDefault();
      importer.openWithText(text);
    }
  });

  const anyDialogOpen = (): boolean => document.querySelector(".modal-overlay:not([hidden])") !== null;

  // --- Spelling / language ---
  const localeSelect = document.getElementById("localeSelect") as HTMLSelectElement | null;
  if (localeSelect) {
    localeSelect.replaceChildren(...LOCALES.map((l) => h("option", { textContent: LOCALE_LABELS[l] }, { value: l })));
    localeSelect.value = getLocale();
    localeSelect.addEventListener("change", () => {
      // The palette lives in the URL, so a reload loses nothing and re-renders every string.
      saveLocale(localeSelect.value as Locale);
      location.reload();
    });
  }

  // --- Actions ---
  function setFormat(f: ColourFormat): void {
    format = f;
    saveFormat(f);
    formatSelector.setValue(f);
    renderDerived();
  }

  function setVision(v: VisionType): void {
    vision = v;
    if (v !== "normal") analytics.track({ name: "Vision", props: { type: v } });
    els.visionSelect.value = v;
    renderDerived();
  }

  async function copyText(text: string, success: string): Promise<boolean> {
    const ok = await copyToClipboard(text);
    notifier.show(ok ? success : t("toast.copyFailed"));
    return ok;
  }

  async function copyColour(colour: PaletteColour): Promise<void> {
    const text = formatColour(colour.rgb, format);
    if (await copyText(text, t("toast.copied", { role: colour.role, value: text }))) view.flashCopied(colour.role);
  }

  const copyAll = (): Promise<boolean> => copyText(formatPalette(palette, format), t("toast.copiedAll", { format: FORMAT_LABELS[format] }));

  function toggleLock(role: ColourRole): void {
    const locks = { ...store.state.locks };
    if (role in locks) {
      delete locks[role];
      notifier.show(t("toast.unlocked", { role }));
    } else {
      // Lock exactly what's on screen (including any contrast adjustment).
      const colour = palette.find((c) => c.role === role);
      if (!colour) return;
      locks[role] = colour.rgb;
      notifier.show(role === "Primary" ? t("toast.lockedPrimary") : t("toast.locked", { role }));
    }
    store.commit({ locks });
  }

  function randomise(): void {
    if ("Primary" in store.state.locks) {
      const others = HARMONY_TYPE_IDS.filter((id) => id !== store.state.harmony);
      const harmony = others[Math.floor(Math.random() * others.length)]!;
      store.commit({ harmony });
      notifier.show(t("toast.primaryRandom", { harmony: harmonyLabel(harmony) }));
    } else {
      store.commit({ base: randomRgb() });
    }
  }

  function setSheetOpen(open: boolean): void {
    els.controlPanel.classList.toggle("is-open", open);
    els.sheetToggle.setAttribute("aria-expanded", String(open));
    els.sheetToggle.setAttribute("aria-label", t(open ? "panel.hideControls" : "panel.showControls"));
  }

  // --- Wiring ---
  els.randomBtn.addEventListener("click", randomise);
  els.undoBtn.addEventListener("click", () => store.undo());
  els.redoBtn.addEventListener("click", () => store.redo());
  els.copyAllBtn.addEventListener("click", () => void copyAll());
  els.shortcutsBtn.addEventListener("click", () => shortcutsModal.open());
  els.importBtn.addEventListener("click", () => importer.open());
  els.libraryBtn.addEventListener("click", () => library?.openDrawer());
  els.saveBtn.addEventListener("click", () => library?.openSave());
  els.exportBtn.addEventListener("click", () => exporter.open());
  els.themeBtn.addEventListener("click", () => setTheme(cycle(THEME_PREFERENCES, themePref)));
  els.fixContrast.addEventListener("change", () => store.commit({ fixContrast: els.fixContrast.checked }));
  els.visionSelect.addEventListener("change", () => setVision(els.visionSelect.value as VisionType));
  els.scalesPanel.addEventListener("toggle", () => renderDerived());
  els.copyScalesBtn.addEventListener("click", () =>
    void copyText(scalesToCss(buildScales(palette), format), t("toast.cssCopied", { format: FORMAT_LABELS[format] })),
  );
  els.sheetToggle.addEventListener("click", () => setSheetOpen(!els.controlPanel.classList.contains("is-open")));

  // "Explain" toggles reveal the inline explanations within their section.
  document.querySelectorAll<HTMLButtonElement>(".explain-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const pressed = btn.getAttribute("aria-pressed") !== "true";
      btn.setAttribute("aria-pressed", String(pressed));
      btn.textContent = t(pressed ? "panel.hide" : "panel.explain");
      btn.closest(".panel-section")?.classList.toggle("show-explanations", pressed);
    });
  });

  document.addEventListener("keydown", (e) => {
    if (anyDialogOpen() || e.defaultPrevented) return;
    if (e.key === "Escape" && els.controlPanel.classList.contains("is-open")) {
      setSheetOpen(false);
      els.sheetToggle.focus();
      return;
    }
    // The wheel uses arrow keys itself; other shortcuts still apply while it's focused.
    const action = getShortcut(e);
    if (!action) return;
    e.preventDefault();
    switch (action.type) {
      case "random":
        randomise();
        break;
      case "harmony": {
        const harmony = HARMONY_TYPE_IDS[action.index];
        if (harmony) {
          store.commit({ harmony });
          analytics.track({ name: "Harmony", props: { type: harmony } });
        }
        break;
      }
      case "copyAll":
        void copyAll();
        break;
      case "cycleFormat": {
        const next = cycle(COLOUR_FORMATS, format);
        setFormat(next);
        notifier.show(t("toast.format", { format: FORMAT_LABELS[next] }));
        break;
      }
      case "toggleModel": {
        const model = cycle(COLOUR_MODELS, store.state.model);
        store.commit({ model });
        analytics.track({ name: "Model", props: { model } });
        notifier.show(t("toast.model", { model: COLOUR_MODEL_LABELS[model] }));
        break;
      }
      case "toggleContrastFix": {
        const fixContrast = !store.state.fixContrast;
        store.commit({ fixContrast });
        notifier.show(t(fixContrast ? "toast.fixOn" : "toast.fixOff"));
        break;
      }
      case "cycleVision": {
        const next = cycle(VISION_TYPES, vision);
        setVision(next);
        notifier.show(visionLabel(next));
        break;
      }
      case "undo":
        store.undo();
        break;
      case "redo":
        store.redo();
        break;
      case "help":
        shortcutsModal.open();
        break;
      case "save":
        library?.openSave();
        break;
      case "export":
        exporter.open();
        break;
      case "import":
        importer.open();
        break;
      case "library":
        library?.openDrawer();
        break;
    }
  });

  // --- Offline support and install ---
  setUpPwa(notifier, document.getElementById("installBtn") as HTMLButtonElement | null, () => analytics.track({ name: "Install" }));

  // --- First paint ---
  formatSelector.setValue(format);
  render(store.state, "init");
  setTheme(themePref);
  document.documentElement.classList.add("is-ready");
  // The strip's reveal plays once, on load.
  els.palette.addEventListener("animationend", () => els.palette.classList.remove("is-intro"), { once: true });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
