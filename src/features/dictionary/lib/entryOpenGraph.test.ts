import { describe, expect, it } from "vitest";

import type { LexicalEntry } from "@/features/dictionary/types";

import {
  buildEntryOpenGraphImageUrl,
  buildEntryOpenGraphPreview,
} from "./entryOpenGraph";

function createEntry(
  overrides: Partial<LexicalEntry> & Pick<LexicalEntry, "id" | "headword">,
): LexicalEntry {
  return {
    dialects: {},
    etym: "Egy",
    senses: [{ grammar: { pos: "N" } }],
    ...overrides,
  };
}

describe("entry Open Graph helpers", () => {
  it("builds a stable entry-specific Open Graph image URL", () => {
    expect(buildEntryOpenGraphImageUrl(173, "nl", "https://example.com")).toBe(
      "https://example.com/api/og?type=entry&locale=nl&id=173",
    );
  });

  it("builds localized previews with gloss and empty-gloss fallback", () => {
    const entry = createEntry({
      id: 173,
      headword: "ⲥⲁϫⲓ",
      dialects: { B: { absolute: "ϭⲁϫⲓ", nominal: "ϭⲁϫ" } },
      senses: [{ grammar: { pos: "N" }, meanings: { en: ["N son"] } }],
    });
    const preview = buildEntryOpenGraphPreview({ entry, language: "en" });

    expect(preview.heading).toBe("ϭⲁϫⲓ ϭⲁϫ");
    expect(preview.gloss).toBe("son");
    expect(preview.strapline).toBe("Coptic Dictionary");

    const dutchFallback = buildEntryOpenGraphPreview({
      entry: createEntry({ id: 200, headword: "ⲣⲱⲙⲉ" }),
      language: "nl",
    });
    expect(dutchFallback.gloss).toBe("Koptisch woordenboeklemma");
    expect(dutchFallback.strapline).toBe("Koptisch woordenboek");
  });
});
