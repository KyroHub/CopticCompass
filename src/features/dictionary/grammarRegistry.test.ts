import { describe, expect, it } from "vitest";

import {
  DICTIONARY_GRAMMAR_SUMMARY_LEAD_INS,
  getGrammarAbbreviationTooltips,
  getPartOfSpeechDisplayCode,
  getPartOfSpeechLabelKey,
  INLINE_GRAMMAR_ABBREVIATION_PATTERNS,
  LEADING_GRAMMAR_LABEL_PATTERNS,
  normalizePartOfSpeechCode,
} from "./grammarRegistry";

describe("dictionary grammar registry", () => {
  it("normalizes supported part-of-speech codes", () => {
    expect(normalizePartOfSpeechCode("V")).toBe("V");
    expect(normalizePartOfSpeechCode("intj")).toBe("INTJ");
    expect(normalizePartOfSpeechCode("not-a-pos")).toBe("UNKNOWN");
  });

  it("returns compact display codes from the current dictionary registry", () => {
    expect(getPartOfSpeechDisplayCode("V")).toBe("v");
    expect(getPartOfSpeechDisplayCode("INTJ")).toBe("intj");
    expect(getPartOfSpeechDisplayCode("UNKNOWN")).toBe("");
  });

  it("keeps labels and grammar abbreviation tooltips in one map", () => {
    const translate = (key: string) => `translated:${key}`;
    const tooltips = getGrammarAbbreviationTooltips(translate);

    expect(getPartOfSpeechLabelKey("V")).toBe("dict.verb");
    expect(tooltips.tr).toBe("translated:entry.abbreviation.tr");
    expect(tooltips.sta).toBe("translated:entry.abbreviation.sta");
    expect(tooltips["ethic dat"]).toBe(
      "translated:entry.abbreviation.ethicDat",
    );
    expect(tooltips["impers v"]).toBe(
      "translated:entry.abbreviation.impersVerb",
    );
  });

  it("exports regex fragments and summary lead-ins for meaning highlighting", () => {
    expect(LEADING_GRAMMAR_LABEL_PATTERNS).toEqual(
      expect.arrayContaining([
        "STA",
        "IMPERS\\s+V",
        "IMPERS\\.V",
        "ethic\\s+DAT",
      ]),
    );
    expect(INLINE_GRAMMAR_ABBREVIATION_PATTERNS).toContain("\\bINTR\\b");
    expect(DICTIONARY_GRAMMAR_SUMMARY_LEAD_INS).toEqual(
      expect.arrayContaining(["sta", "ethic dat"]),
    );
  });
});
