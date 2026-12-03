import type { PaletteState } from "../types";
import { UndoHistory } from "./history";
import { stateToSearch } from "./url";

/**
 * Why the state changed, so subscribers can decide what to do:
 * - `preview`: transient (e.g. dragging the picker) — re-render, but don't record history or URL.
 * - `cancel`: a preview was abandoned and the committed state is shown again.
 * - `commit` / `undo` / `redo`: a deliberate change — record in the URL.
 * - `restore`: came from the URL (back/forward) — record in undo history but not the URL again.
 */
export type ChangeSource = "preview" | "cancel" | "commit" | "undo" | "redo" | "restore";

export type Listener = (state: PaletteState, source: ChangeSource) => void;

export interface PaletteStore {
  /** What is on screen now (may be an uncommitted preview). */
  readonly state: PaletteState;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  preview(patch: Partial<PaletteState>): void;
  cancelPreview(): void;
  commit(patch?: Partial<PaletteState>): void;
  restore(state: PaletteState): void;
  undo(): void;
  redo(): void;
  subscribe(listener: Listener): () => void;
}

/** Two states are equal when they would produce the same shareable link. */
export function statesEqual(a: PaletteState, b: PaletteState): boolean {
  return a === b || stateToSearch(a, { canonical: true }) === stateToSearch(b, { canonical: true });
}

export function createStore(initial: PaletteState, historyLimit = 100): PaletteStore {
  const history = new UndoHistory<PaletteState>(initial, statesEqual, historyLimit);
  let displayed = initial;
  const listeners = new Set<Listener>();

  const emit = (source: ChangeSource): void => {
    for (const l of listeners) l(displayed, source);
  };

  const record = (next: PaletteState, source: ChangeSource): void => {
    history.push(next);
    displayed = history.current;
    emit(source);
  };

  return {
    get state() {
      return displayed;
    },
    get canUndo() {
      return history.canUndo;
    },
    get canRedo() {
      return history.canRedo;
    },
    preview(patch) {
      displayed = { ...displayed, ...patch };
      emit("preview");
    },
    cancelPreview() {
      if (statesEqual(displayed, history.current)) return;
      displayed = history.current;
      emit("cancel");
    },
    commit(patch = {}) {
      record({ ...displayed, ...patch }, "commit");
    },
    restore(state) {
      record(state, "restore");
    },
    undo() {
      // Undo while previewing just abandons the preview, which is what users expect.
      if (!statesEqual(displayed, history.current)) {
        displayed = history.current;
        emit("cancel");
        return;
      }
      if (history.undo()) {
        displayed = history.current;
        emit("undo");
      }
    },
    redo() {
      if (history.redo()) {
        displayed = history.current;
        emit("redo");
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
