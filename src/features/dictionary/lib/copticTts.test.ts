import { describe, expect, it } from "vitest";

import { copticToIPA, Pronunciation } from "./copticTts";

describe("copticToIPA", () => {
  it.each([
    ["Shenutean", "ⲫⲛⲟⲩϯ", Pronunciation.Shenutean],
    ["Cyrillic", "ⲫⲛⲟⲩϯ", Pronunciation.Cyrillic],
    ["jinkim-marked input", "ⲙ̀ⲫ̀ⲙⲉⲩⲓ", Pronunciation.Cyrillic],
  ])("converts %s to clean IPA", (_label, input, pronunciation) => {
    const result = copticToIPA(input, pronunciation);
    expect(result).toBeTruthy();
    expect(result).not.toContain("↓");
  });

  it("handles spacers and multiple words", () => {
    const result = copticToIPA("ⲡⲛⲟⲩⲧⲉ : ⲡⲛⲟⲩⲧⲉ", Pronunciation.Shenutean);
    expect(result).toContain(":");
    expect(result.split(":")).toHaveLength(2);
  });

  it("maps canonical Bohairic khei (Ⳳ/ⳳ) and strips non-jinkim combining marks without splitting words", () => {
    expect(copticToIPA("ⳳⲉⲛ", Pronunciation.Shenutean)).toBe(
      copticToIPA("\u03e7ⲉⲛ", Pronunciation.Shenutean),
    );
    expect(copticToIPA("ⳲⲈⲚ", Pronunciation.Cyrillic)).toBe(
      copticToIPA("\u03e6ⲈⲚ", Pronunciation.Cyrillic),
    );
    expect(copticToIPA("ⳳⲉⲛ", Pronunciation.Shenutean)).toContain("x");
    expect(copticToIPA("ⲁ̄ⲅⲁⲡⲏ", Pronunciation.Shenutean)).toBe(
      copticToIPA("ⲁⲅⲁⲡⲏ", Pronunciation.Shenutean),
    );
    expect(copticToIPA("ⲧⲁⲓ̈", Pronunciation.Cyrillic)).toBe(
      copticToIPA("ⲧⲁⲓ", Pronunciation.Cyrillic),
    );
  });
});
