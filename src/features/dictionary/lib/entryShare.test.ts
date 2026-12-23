import { describe, expect, it } from "vitest";

import type { LexicalEntry } from "@/features/dictionary/types";

import { buildEntrySharePayload } from "./entryShare";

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

describe("entry share helpers", () => {
  it("builds an English share payload with a short gloss", () => {
    const entry = createEntry({
      id: 173,
      headword: "ⲥⲁϫⲓ",
      dialects: {
        B: {
          absolute: "ϭⲁϫⲓ",
          nominal: "ϭⲁϫ",
        },
      },
      senses: [{ grammar: { pos: "N" }, meanings: { en: ["N son"] } }],
    });
    const payload = buildEntrySharePayload({
      entry,
      language: "en",
      url: "https://www.copticcompass.com/en/entry/173",
    });

    expect(payload.title).toBe("ϭⲁϫⲓ ϭⲁϫ | Coptic Dictionary");
    expect(payload.text).toContain("Coptic dictionary entry: ϭⲁϫⲓ ϭⲁϫ");
    expect(payload.text).toContain("son.");
    expect(payload.copyText).toContain(
      "https://www.copticcompass.com/en/entry/173",
    );
  });

  it("builds a Dutch share payload with Dutch labels", () => {
    const entry = createEntry({
      id: 200,
      headword: "ⲣⲱⲙⲉ",
      senses: [
        {
          grammar: { pos: "N" },
          meanings: { en: ["man"], nl: ["mens"] },
        },
      ],
    });
    const payload = buildEntrySharePayload({
      entry,
      language: "nl",
      url: "https://www.copticcompass.com/nl/entry/200",
    });

    expect(payload.title).toBe("ⲣⲱⲙⲉ | Koptisch woordenboek");
    expect(payload.text).toContain("Koptisch woordenboeklemma: ⲣⲱⲙⲉ");
    expect(payload.text).toContain("mens.");
    expect(payload.copyText).toContain(
      "https://www.copticcompass.com/nl/entry/200",
    );
  });
});
