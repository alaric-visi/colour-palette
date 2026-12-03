import { describe, expect, it, vi } from "vitest";
import { UndoHistory } from "./history";
import { createStore } from "./store";
import type { PaletteState } from "../types";

const RED: PaletteState = { base: [255, 0, 0], harmony: "complementary", model: "oklch", fixContrast: true, locks: {} };

describe("UndoHistory", () => {
  const make = (limit = 100) => new UndoHistory<number>(0, (a, b) => a === b, limit);

  it("undoes and redoes", () => {
    const h = make();
    h.push(1);
    h.push(2);
    expect(h.undo()).toBe(1);
    expect(h.undo()).toBe(0);
    expect(h.undo()).toBeNull();
    expect(h.redo()).toBe(1);
    expect(h.current).toBe(1);
  });

  it("ignores pushes equal to the present", () => {
    const h = make();
    expect(h.push(0)).toBe(false);
    expect(h.canUndo).toBe(false);
  });

  it("clears redo on a new push", () => {
    const h = make();
    h.push(1);
    h.undo();
    h.push(5);
    expect(h.canRedo).toBe(false);
  });

  it("respects the limit", () => {
    const h = make(3);
    for (let i = 1; i <= 10; i++) h.push(i);
    let steps = 0;
    while (h.undo() !== null) steps++;
    expect(steps).toBe(3);
    expect(h.current).toBe(7);
  });
});

describe("createStore", () => {
  it("previews without recording history, then commits once", () => {
    const store = createStore(RED);
    const listener = vi.fn();
    store.subscribe(listener);

    store.preview({ base: [250, 0, 0] });
    store.preview({ base: [240, 0, 0] });
    expect(store.canUndo).toBe(false);
    store.commit();
    expect(store.canUndo).toBe(true);
    expect(listener.mock.calls.map((c) => c[1])).toEqual(["preview", "preview", "commit"]);

    store.undo();
    expect(store.state).toEqual(RED);
  });

  it("cancelPreview restores the committed state", () => {
    const store = createStore(RED);
    store.preview({ harmony: "triadic" });
    store.cancelPreview();
    expect(store.state).toEqual(RED);
  });

  it("undo during a preview discards the preview first", () => {
    const store = createStore(RED);
    store.commit({ harmony: "triadic" });
    store.preview({ base: [0, 0, 255] });
    store.undo();
    expect(store.state).toEqual({ ...RED, harmony: "triadic" });
    store.undo();
    expect(store.state).toEqual(RED);
  });

  it("restore records history with its own source", () => {
    const store = createStore(RED);
    const listener = vi.fn();
    store.subscribe(listener);
    store.restore({ ...RED, base: [0, 255, 0], harmony: "analogous" });
    expect(listener).toHaveBeenLastCalledWith({ ...RED, base: [0, 255, 0], harmony: "analogous" }, "restore");
    expect(store.canUndo).toBe(true);
  });

  it("treats states with equal content as equal (no duplicate history entries)", () => {
    const store = createStore(RED);
    store.commit({ base: [255, 0, 0], locks: {} });
    expect(store.canUndo).toBe(false);
    store.commit({ locks: { Text: [1, 2, 3] } });
    expect(store.canUndo).toBe(true);
  });

  it("unsubscribes", () => {
    const store = createStore(RED);
    const listener = vi.fn();
    const off = store.subscribe(listener);
    off();
    store.commit({ harmony: "triadic" });
    expect(listener).not.toHaveBeenCalled();
  });
});
