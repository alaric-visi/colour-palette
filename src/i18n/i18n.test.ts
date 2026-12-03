import { afterEach, describe, expect, it } from "vitest";
import { detectLocale, localise, setLocale, t, tCount, translateDocument } from "./index";
import { enGB, type MessageKey } from "./messages";
import { toUsSpelling } from "./spelling";

afterEach(() => {
  setLocale("en-GB");
  localStorage.clear();
});

describe("toUsSpelling", () => {
  it.each([
    ["Colour palette", "Color palette"],
    ["colours, colourful, coloured", "colors, colorful, colored"],
    ["COLOUR", "COLOR"],
    ["Favourites", "Favorites"],
    ["Dark Slate Grey and greyish", "Dark Slate Gray and grayish"],
    ["a neighbouring hue", "a neighboring hue"],
    ["Couldn't analyse the image", "Couldn't analyze the image"],
  ])("%s → %s", (gb, us) => {
    expect(toUsSpelling(gb)).toBe(us);
  });

  it("leaves product names, hex codes and unrelated words alone", () => {
    expect(toUsSpelling("Paste a Coolors link or #c0ffee")).toBe("Paste a Coolors link or #c0ffee");
    expect(toUsSpelling("greyhound")).toBe("greyhound");
  });

  it("removes every British spelling from the catalogue", () => {
    const british = /\b(colour|favourite|neighbour|behaviour|grey|analyse)/i;
    for (const text of Object.values(enGB)) expect(toUsSpelling(text)).not.toMatch(british);
  });
});

describe("t", () => {
  it("fills placeholders and switches spelling by locale", () => {
    expect(t("toast.copied", { role: "Primary", value: "#ff6936" })).toBe("Primary copied: #ff6936");
    expect(t("app.name")).toBe("Colour Palette Generator");
    setLocale("en-US");
    expect(t("app.name")).toBe("Color Palette Generator");
    expect(t("library.favourites")).toBe("Favorites");
  });

  it("leaves unknown placeholders visible rather than blank", () => {
    expect(t("toast.copied", { role: "Primary" })).toBe("Primary copied: {value}");
  });

  it("handles singular and plural", () => {
    expect(tCount("import.codes.found", 1)).toBe("1 colour found");
    expect(tCount("import.codes.found", 3)).toBe("3 colours found");
  });

  it("localises generated text", () => {
    expect(localise("Dark Slate Grey")).toBe("Dark Slate Grey");
    setLocale("en-US");
    expect(localise("Dark Slate Grey")).toBe("Dark Slate Gray");
  });

  it("has no empty messages", () => {
    for (const key of Object.keys(enGB) as MessageKey[]) expect(enGB[key].trim()).not.toBe("");
  });
});

describe("detectLocale", () => {
  it("uses US spelling only for en-US", () => {
    expect(detectLocale(["en-US", "en"])).toBe("en-US");
    expect(detectLocale(["en-GB"])).toBe("en-GB");
    expect(detectLocale(["fr-FR", "en-US"])).toBe("en-US");
    expect(detectLocale(["en-AU"])).toBe("en-GB");
    expect(detectLocale(["de-DE"])).toBe("en-GB");
  });

  it("prefers a saved choice", () => {
    localStorage.setItem("colour-palette:locale", "en-US");
    expect(detectLocale(["en-GB"])).toBe("en-US");
  });
});

describe("translateDocument", () => {
  it("fills text, HTML and attributes from the catalogue", () => {
    document.body.innerHTML = `
      <h1 data-i18n="app.name"></h1>
      <p data-i18n-html="footer.text"></p>
      <button data-i18n-attr="title:panel.random.title;aria-label:panel.random"></button>`;
    setLocale("en-US");
    translateDocument();
    expect(document.querySelector("h1")!.textContent).toBe("Color Palette Generator");
    expect(document.querySelector("p kbd")!.textContent).toBe("?");
    expect(document.querySelector("button")!.getAttribute("title")).toBe("Random color (Space)");
    expect(document.querySelector("button")!.getAttribute("aria-label")).toBe("Random");
    expect(document.documentElement.lang).toBe("en-US");
    expect(document.title).toBe("Color Palette Generator");
  });
});
