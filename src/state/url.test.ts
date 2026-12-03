import { describe, expect, it } from "vitest";
import { readStateFromSearch, stateToSearch } from "./url";
import type { PaletteState } from "../types";

const STATE: PaletteState = { base: [255, 105, 54], harmony: "triadic", model: "oklch", fixContrast: true, locks: {} };

describe("URL state", () => {
  it("writes compact params, omitting defaults", () => {
    expect(stateToSearch(STATE)).toBe("?c=ff6936&h=triadic");
  });

  it("writes non-default model, contrast and locks", () => {
    const s = stateToSearch({
      ...STATE,
      model: "hsl",
      fixContrast: false,
      locks: { Primary: STATE.base, Secondary: [11, 156, 205], Text: [40, 26, 22] },
    });
    expect(s).toBe("?c=ff6936&h=triadic&m=hsl&fc=0&l=p,s0b9ccd,t281a16");
  });

  it("round-trips a full state", () => {
    const state: PaletteState = {
      base: [1, 2, 3],
      harmony: "split-complementary",
      model: "hsl",
      fixContrast: false,
      locks: { Primary: [1, 2, 3], Accent: [9, 8, 7] },
    };
    expect(readStateFromSearch(stateToSearch(state))).toEqual(state);
  });

  it("canonical form includes defaults (used for equality)", () => {
    expect(stateToSearch(STATE, { canonical: true })).toBe("?c=ff6936&h=triadic&m=oklch&fc=1&l=");
  });

  it("accepts 3-digit hex and any case", () => {
    expect(readStateFromSearch("?c=F60&h=Analogous&m=HSL")).toEqual({ base: [255, 102, 0], harmony: "analogous", model: "hsl" });
  });

  it("drops invalid values individually", () => {
    expect(readStateFromSearch("?c=zzz&h=triadic")).toEqual({ harmony: "triadic" });
    expect(readStateFromSearch("?c=00ff00&h=bogus&m=cmyk&fc=maybe")).toEqual({ base: [0, 255, 0] });
    expect(readStateFromSearch("?c=00ff00&l=x123456,szz,a00ff00")).toEqual({ base: [0, 255, 0], locks: { Accent: [0, 255, 0] } });
    expect(readStateFromSearch("")).toEqual({});
  });
});
