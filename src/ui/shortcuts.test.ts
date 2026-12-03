import { describe, expect, it } from "vitest";
import { getShortcut, type KeyInput } from "./shortcuts";

const key = (k: string, extra: Partial<KeyInput> = {}): KeyInput => ({
  key: k,
  shiftKey: false,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  target: document.body,
  ...extra,
});

describe("getShortcut", () => {
  it("maps single keys", () => {
    expect(getShortcut(key(" "))).toEqual({ type: "random" });
    expect(getShortcut(key("3"))).toEqual({ type: "harmony", index: 2 });
    expect(getShortcut(key("c"))).toEqual({ type: "copyAll" });
    expect(getShortcut(key("f"))).toEqual({ type: "cycleFormat" });
    expect(getShortcut(key("8"))).toEqual({ type: "harmony", index: 7 });
    expect(getShortcut(key("9"))).toBeNull();
    expect(getShortcut(key("m"))).toEqual({ type: "toggleModel" });
    expect(getShortcut(key("a"))).toEqual({ type: "toggleContrastFix" });
    expect(getShortcut(key("v"))).toEqual({ type: "cycleVision" });
    expect(getShortcut(key("s"))).toEqual({ type: "save" });
    expect(getShortcut(key("e"))).toEqual({ type: "export" });
    expect(getShortcut(key("i"))).toEqual({ type: "import" });
    expect(getShortcut(key("l"))).toEqual({ type: "library" });
    expect(getShortcut(key("s", { metaKey: true }))).toBeNull();
    expect(getShortcut(key("?", { shiftKey: true }))).toEqual({ type: "help" });
  });

  it("handles undo/redo in all common forms", () => {
    expect(getShortcut(key("z"))).toEqual({ type: "undo" });
    expect(getShortcut(key("Z", { shiftKey: true }))).toEqual({ type: "redo" });
    expect(getShortcut(key("z", { metaKey: true }))).toEqual({ type: "undo" });
    expect(getShortcut(key("z", { metaKey: true, shiftKey: true }))).toEqual({ type: "redo" });
    expect(getShortcut(key("y", { ctrlKey: true }))).toEqual({ type: "redo" });
  });

  it("never hijacks other modifier shortcuts", () => {
    expect(getShortcut(key("c", { metaKey: true }))).toBeNull();
    expect(getShortcut(key("c", { ctrlKey: true }))).toBeNull();
    expect(getShortcut(key("1", { altKey: true }))).toBeNull();
  });

  it("ignores keys typed into text fields", () => {
    const input = document.createElement("input");
    input.type = "text";
    expect(getShortcut(key("c", { target: input }))).toBeNull();
    expect(getShortcut(key("z", { target: input, metaKey: true }))).toBeNull();
    expect(getShortcut(key(" ", { target: document.createElement("textarea") }))).toBeNull();
  });

  it("leaves Space to focused buttons but still allows other keys there", () => {
    const button = document.createElement("button");
    expect(getShortcut(key(" ", { target: button }))).toBeNull();
    expect(getShortcut(key("c", { target: button }))).toEqual({ type: "copyAll" });
  });

  it("ignores unknown keys", () => {
    expect(getShortcut(key("q"))).toBeNull();
    expect(getShortcut(key("Enter"))).toBeNull();
  });
});
