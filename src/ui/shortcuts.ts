import type { MessageKey } from "../i18n";
export type ShortcutAction =
  | { readonly type: "random" }
  | { readonly type: "harmony"; readonly index: number }
  | { readonly type: "copyAll" }
  | { readonly type: "cycleFormat" }
  | { readonly type: "toggleModel" }
  | { readonly type: "toggleContrastFix" }
  | { readonly type: "cycleVision" }
  | { readonly type: "undo" }
  | { readonly type: "redo" }
  | { readonly type: "help" }
  | { readonly type: "save" }
  | { readonly type: "export" }
  | { readonly type: "import" }
  | { readonly type: "library" };

/** The parts of a KeyboardEvent we look at — a plain object in tests. */
export interface KeyInput {
  readonly key: string;
  readonly shiftKey: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  readonly target: EventTarget | null;
}

/** Shown in the shortcuts dialog. Keep in sync with getShortcut(). Text is in the message catalogue. */
export const SHORTCUT_HELP: readonly { readonly keys: readonly (string | MessageKey)[]; readonly description: MessageKey }[] = [
  { keys: ["shortcuts.key.space"], description: "shortcuts.random" },
  { keys: ["1–8"], description: "shortcuts.harmony" },
  { keys: ["C"], description: "shortcuts.copyAll" },
  { keys: ["F"], description: "shortcuts.format" },
  { keys: ["M"], description: "shortcuts.model" },
  { keys: ["A"], description: "shortcuts.fix" },
  { keys: ["V"], description: "shortcuts.vision" },
  { keys: ["Z"], description: "shortcuts.undo" },
  { keys: ["shortcuts.key.shift", "Z"], description: "shortcuts.redo" },
  { keys: ["S"], description: "shortcuts.save" },
  { keys: ["L"], description: "shortcuts.library" },
  { keys: ["E"], description: "shortcuts.export" },
  { keys: ["I"], description: "shortcuts.import" },
  { keys: ["?"], description: "shortcuts.help" },
  { keys: ["shortcuts.key.esc"], description: "shortcuts.escape" },
];

const NON_TEXT_INPUT_TYPES = new Set(["button", "checkbox", "color", "radio", "range", "reset", "submit"]);

/** True for elements where keystrokes are text entry and must not be hijacked. */
export function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  return target instanceof HTMLInputElement && !NON_TEXT_INPUT_TYPES.has(target.type);
}

/** Elements that already act on Space — leave Space to them. */
function activatesOnSpace(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLButtonElement ||
    target instanceof HTMLAnchorElement ||
    target instanceof HTMLInputElement ||
    (target instanceof HTMLElement && target.getAttribute("role") === "button")
  );
}

export function getShortcut(e: KeyInput): ShortcutAction | null {
  if (e.altKey || isTextEntry(e.target)) return null;
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;

  if (e.ctrlKey || e.metaKey) {
    if (key === "z") return e.shiftKey ? { type: "redo" } : { type: "undo" };
    if (key === "y" && e.ctrlKey) return { type: "redo" };
    return null; // never hijack other browser/OS shortcuts such as ⌘C
  }

  switch (key) {
    case " ":
      return activatesOnSpace(e.target) ? null : { type: "random" };
    case "1":
    case "2":
    case "3":
    case "4":
    case "5":
    case "6":
    case "7":
    case "8":
      return { type: "harmony", index: Number(key) - 1 };
    case "m":
      return e.shiftKey ? null : { type: "toggleModel" };
    case "a":
      return e.shiftKey ? null : { type: "toggleContrastFix" };
    case "v":
      return e.shiftKey ? null : { type: "cycleVision" };
    case "c":
      return e.shiftKey ? null : { type: "copyAll" };
    case "f":
      return e.shiftKey ? null : { type: "cycleFormat" };
    case "z":
      return e.shiftKey ? { type: "redo" } : { type: "undo" };
    case "?":
      return { type: "help" };
    case "s":
      return e.shiftKey ? null : { type: "save" };
    case "e":
      return e.shiftKey ? null : { type: "export" };
    case "i":
      return e.shiftKey ? null : { type: "import" };
    case "l":
      return e.shiftKey ? null : { type: "library" };
    default:
      return null;
  }
}
