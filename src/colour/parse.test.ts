import { describe, expect, it, vi } from "vitest";
import { parseColour } from "./parse";

describe("parseColour", () => {
  it.each([
    ["#ff6936", [255, 105, 54]],
    ["FF6936", [255, 105, 54]],
    ["  #f60  ", [255, 102, 0]],
    ["rgb(255, 105, 54)", [255, 105, 54]],
    ["rgba(255,105,54,0.5)", [255, 105, 54]],
    ["rgb(255 105 54 / 50%)", [255, 105, 54]],
    ["rgb(100%, 0%, 50%)", [255, 0, 128]],
    ["RGB(300, -5, 10)", [255, 0, 10]],
    ["hsl(0, 100%, 50%)", [255, 0, 0]],
    ["hsl(120deg 100% 50%)", [0, 255, 0]],
    ["hsla(0.5turn, 100%, 50%, 0.3)", [0, 255, 255]],
    ["hsl(240 100 50)", [0, 0, 255]],
    ["oklch(62.8% 0.2577 29.23)", [255, 0, 0]],
    ["oklch(1 0 none)", [255, 255, 255]],
  ] as const)("parses %s", (input, expected) => {
    expect(parseColour(input)).toEqual(expected);
  });

  it.each(["", "   ", "#12", "rgb(1,2)", "rgb(a, b, c)", "hsl(10%, 50%, 50%)", "notacolour", "rgb(1,2,3"])(
    "rejects %j",
    (input) => {
      expect(parseColour(input)).toBeNull();
    },
  );

  it("falls back to the resolver for names and returns its parsed result", () => {
    const resolve = vi.fn((s: string) => (s === "rebeccapurple" ? "#663399" : null));
    expect(parseColour("rebeccapurple", resolve)).toEqual([102, 51, 153]);
    expect(parseColour("nope", resolve)).toBeNull();
    expect(resolve).toHaveBeenCalledTimes(2);
  });

  it("doesn't call the resolver for syntaxes it handles itself", () => {
    const resolve = vi.fn(() => "#000000");
    parseColour("#abc", resolve);
    parseColour("rgb(1, 2, 3)", resolve);
    expect(resolve).not.toHaveBeenCalled();
  });
});
