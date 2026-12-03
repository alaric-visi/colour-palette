import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { generatePalette } from "../colour/harmony";
import { openLibrary } from "./db";
import { filterPalettes, parseTags, suggestName, type SavedPalette } from "./model";

const item = (over: Partial<SavedPalette>): SavedPalette => ({
  id: "x",
  name: "Untitled",
  tags: [],
  favourite: false,
  search: "?c=ff6936&h=triadic",
  key: "?c=ff6936&h=triadic&m=oklch&fc=1&l=",
  colours: ["#ff6936"],
  harmony: "triadic",
  createdAt: 0,
  updatedAt: 0,
  ...over,
});

describe("library model", () => {
  it("parses tags", () => {
    expect(parseTags(" Brand, web ,brand\nAutumn  Range ")).toEqual(["brand", "web", "autumn range"]);
    expect(parseTags("")).toEqual([]);
  });

  it("suggests a name from colour names", () => {
    const palette = generatePalette([255, 99, 71], "complementary");
    expect(suggestName(palette)).toMatch(/^Tomato and /);
  });

  it("filters by name, tag, hex and harmony; favourites first", () => {
    const list = [
      item({ id: "a", name: "Autumn", tags: ["brand"], updatedAt: 3 }),
      item({ id: "b", name: "Sea", colours: ["#0b9ccd"], harmony: "analogous", favourite: true, updatedAt: 1 }),
      item({ id: "c", name: "Night", tags: ["dark", "brand"], updatedAt: 2 }),
    ];
    expect(filterPalettes(list, "", false).map((p) => p.id)).toEqual(["b", "a", "c"]);
    expect(filterPalettes(list, "brand", false).map((p) => p.id)).toEqual(["a", "c"]);
    expect(filterPalettes(list, "#0B9C", false).map((p) => p.id)).toEqual(["b"]);
    expect(filterPalettes(list, "analogous", false).map((p) => p.id)).toEqual(["b"]);
    expect(filterPalettes(list, "brand dark", false).map((p) => p.id)).toEqual(["c"]);
    expect(filterPalettes(list, "", true).map((p) => p.id)).toEqual(["b"]);
  });
});

describe("library storage", () => {
  it("persists to IndexedDB across connections", async () => {
    const factory = new IDBFactory();
    const lib = await openLibrary(factory);
    expect(lib.kind).toBe("indexeddb");
    await lib.put(item({ id: "1", name: "One" }));
    await lib.put(item({ id: "2", name: "Two" }));
    await lib.put(item({ id: "1", name: "One renamed" }));
    await lib.remove("2");
    const again = await openLibrary(factory);
    expect((await again.list()).map((p) => p.name)).toEqual(["One renamed"]);
  });

  it("falls back to memory when IndexedDB is unavailable", async () => {
    const lib = await openLibrary(null);
    expect(lib.kind).toBe("memory");
    await lib.put(item({ id: "1" }));
    expect(await lib.list()).toHaveLength(1);
  });
});
