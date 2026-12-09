import { describe, expect, it } from "vitest";

import {
  buildCopticSearchRegex,
  normalizeCopticSearchText,
} from "./copticSearch";

describe("coptic search helpers", () => {
  it("normalizes khei variants to the same canonical search form", () => {
    expect(normalizeCopticSearchText("ⳳⲉⲛ")).toBe("ⳳⲉⲛ");
    expect(normalizeCopticSearchText("  ⳲⲈⲚ  ")).toBe("ⳳⲉⲛ");
    expect(normalizeCopticSearchText("\u03e7ⲉⲛ")).toBe("ⳳⲉⲛ");
    expect(normalizeCopticSearchText("  \u03e6ⲈⲚ  ")).toBe("ⳳⲉⲛ");
  });

  it("builds a regex that matches rendered khei variants", () => {
    const regex = buildCopticSearchRegex("ⳲⲈⲚ");

    expect(regex?.test("ⳲⲈⲚ")).toBe(true);
    expect(regex?.test("ⳳⲉⲛ")).toBe(true);
    expect(regex?.test("\u03e6ⲈⲚ")).toBe(true);
    expect(regex?.test("\u03e7ⲉⲛ")).toBe(true);
  });

  it("ignores jinkim while matching Bohairic spellings", () => {
    expect(normalizeCopticSearchText("ⲙ̀ⲙⲟ=")).toBe("ⲙⲙⲟ=");
    expect(normalizeCopticSearchText("ⲙⲙⲟ=")).toBe("ⲙⲙⲟ=");

    const regex = buildCopticSearchRegex("ⲙ̀ⲙⲟ=");

    expect(regex?.test("ⲙ̀ⲙⲟ=")).toBe(true);
    expect(regex?.test("ⲙⲙⲟ=")).toBe(true);
  });

  it("strips Coptic-block combining marks U+2CEF..U+2CF1 and folds Greek final sigma", () => {
    expect(normalizeCopticSearchText("ⲡ\u2cefⲛ\u2cf0ⲟ\u2cf1ⲩⲧⲉ")).toBe(
      "ⲡⲛⲟⲩⲧⲉ",
    );

    const copticRegex = buildCopticSearchRegex("ⲡⲛⲟⲩⲧⲉ");
    expect(copticRegex?.test("ⲡ\u2cefⲛ\u2cf0ⲟ\u2cf1ⲩⲧⲉ")).toBe(true);

    const greekRegex = buildCopticSearchRegex("λογος");
    expect(greekRegex?.test("λο\u0301γοσ")).toBe(true);
    expect(greekRegex?.test("λο\u0301γος")).toBe(true);
  });
});
