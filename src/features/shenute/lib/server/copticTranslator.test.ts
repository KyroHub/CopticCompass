import { describe, expect, it } from "vitest";

import { parseTranslationConfidence } from "./copticTranslator";

describe("parseTranslationConfidence", () => {
  it("parses confidence percentages into decimals", () => {
    expect(parseTranslationConfidence("99.35%")).toBeCloseTo(0.9935);
  });

  it("returns null when confidence is absent", () => {
    expect(parseTranslationConfidence(null)).toBeNull();
    expect(parseTranslationConfidence("confidence unavailable")).toBeNull();
  });
});
