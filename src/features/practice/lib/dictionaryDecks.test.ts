import { describe, expect, it } from "vitest";

import type { EntryFavoriteWithEntry } from "@/features/dictionary/lib/entryActions";
import type { LexicalEntry } from "@/features/dictionary/types";
import { buildGeneratedDictionaryFlashcardSources } from "@/features/practice/lib/dictionaryDecks";
import { buildSavedEntriesPracticeReadModel } from "@/features/practice/lib/savedEntriesDeck";
import type { DictionaryFlashcardRow } from "@/features/practice/types";

function createEntry(overrides: Partial<LexicalEntry> = {}): LexicalEntry {
  return {
    dialects: {
      S: {
        absolute: "ⲣⲱⲙⲉ",
      },
    },
    etym: "Egy",
    headword: "ⲣⲱⲙⲉ",
    id: 10,
    senses: [
      {
        grammar: { gender: "M", pos: "N" },
        meanings: {
          en: ["man"],
          nl: ["man"],
        },
      },
    ],
    ...overrides,
  };
}

function createFavorite(
  entry: LexicalEntry | null,
  createdAt = "2026-05-26T10:00:00.000Z",
): EntryFavoriteWithEntry {
  return {
    entry,
    favorite: {
      created_at: createdAt,
      entry_id: entry ? String(entry.id) : "missing",
      user_id: "user-123",
    },
  };
}

function createFlashcardRow(
  overrides: Partial<DictionaryFlashcardRow> = {},
): DictionaryFlashcardRow {
  return {
    created_at: "2026-05-26T10:00:00.000Z",
    display_dialect: "B",
    due_at: "2026-05-26T09:00:00.000Z",
    id: "flashcard-10",
    locale: "en",
    scheduler_card: {},
    source_id: "10",
    source_type: "dictionary",
    suspended_at: null,
    template: "coptic_to_meaning",
    updated_at: "2026-05-26T10:00:00.000Z",
    user_id: "user-123",
    variant_key: "B",
    ...overrides,
  };
}

describe("dictionary flashcard decks", () => {
  it("builds generated deck sources from dictionary predicates", () => {
    const bohairicNoun = createEntry({
      dialects: { B: { absolute: "ⲣⲱⲙⲓ" } },
      id: 10,
    });
    const sahidicVerb = createEntry({
      id: 11,
      senses: [
        {
          grammar: { pos: "V" },
          meanings: {
            en: ["hear"],
            nl: ["horen"],
          },
        },
      ],
    });
    const mixedPrimaryNounWithVerb = createEntry({
      id: 13,
      senses: [
        {
          grammar: { gender: "M", pos: "N" },
          meanings: {
            en: ["fight"],
            nl: ["strijd"],
          },
        },
        {
          grammar: { pos: "V" },
          meanings: {
            en: ["fight"],
            nl: ["strijden"],
          },
        },
      ],
    });
    const greekLoanword = createEntry({
      etym: "Gr",
      id: 12,
      headword: "ⲁⲅⲅⲉⲗⲟⲥ",
    });

    const bohairicSources = buildGeneratedDictionaryFlashcardSources({
      deckId: "bohairic-nouns",
      dictionary: [bohairicNoun, sahidicVerb, greekLoanword],
      language: "en",
    });
    const sahidicSources = buildGeneratedDictionaryFlashcardSources({
      deckId: "sahidic-verbs",
      dictionary: [
        bohairicNoun,
        sahidicVerb,
        greekLoanword,
        mixedPrimaryNounWithVerb,
      ],
      language: "en",
    });
    const greekSources = buildGeneratedDictionaryFlashcardSources({
      deckId: "greek-loanwords",
      dictionary: [bohairicNoun, sahidicVerb, greekLoanword],
      language: "en",
    });

    expect(bohairicSources.map(({ candidate }) => candidate.entryId)).toEqual([
      10, 10, 10,
    ]);
    expect(bohairicSources.map(({ candidate }) => candidate.template)).toEqual([
      "coptic_to_meaning",
      "meaning_to_coptic",
      "coptic_to_part_of_speech",
    ]);
    expect(bohairicSources[0]?.candidate.selectedDialect).toBe("B");
    expect(sahidicSources.map(({ candidate }) => candidate.entryId)).toEqual([
      11, 11, 11,
    ]);
    expect(
      sahidicSources.every(
        ({ candidate }) => candidate.metadata.partOfSpeech === "V",
      ),
    ).toBe(true);
    expect(sahidicSources[0]?.candidate.selectedDialect).toBe("S");
    expect(greekSources.map(({ candidate }) => candidate.entryId)).toEqual([
      12, 12, 12,
    ]);
  });

  it("queues due saved-entry cards before new cards", () => {
    const dueEntry = createEntry({ id: 10, headword: "ⲣⲱⲙⲉ" });
    const newEntry = createEntry({ id: 11, headword: "ϣⲏⲣⲓ" });
    const scheduledEntry = createEntry({ id: 12, headword: "ⲏⲓ" });
    const deck = buildSavedEntriesPracticeReadModel({
      existingFlashcards: [
        createFlashcardRow({
          due_at: "2026-05-26T09:00:00.000Z",
          id: "due-card",
          source_id: "10",
        }),
        createFlashcardRow({
          due_at: "2026-05-27T09:00:00.000Z",
          id: "scheduled-card",
          source_id: "12",
        }),
      ],
      favorites: [
        createFavorite(newEntry, "2026-05-26T10:00:00.000Z"),
        createFavorite(scheduledEntry, "2026-05-26T10:01:00.000Z"),
        createFavorite(dueEntry, "2026-05-26T10:02:00.000Z"),
      ],
      language: "en",
      now: new Date("2026-05-26T12:00:00.000Z"),
      preferredDialect: "B",
      queueLimit: 2,
    });

    expect(deck.queue.map((item) => item.flashcardId)).toEqual([
      "due-card",
      null,
    ]);
    expect(deck.queue.map((item) => item.status)).toEqual(["due", "new"]);
    expect(deck.nextDueAt).toBe("2026-05-27T09:00:00.000Z");
    expect(deck.stats).toMatchObject({
      availableCards: 9,
      dueCards: 1,
      newCards: 7,
      scheduledCards: 1,
      totalSourceEntries: 3,
    });
  });

  it("counts missing and unusable saved entries", () => {
    const unusableEntry = createEntry({
      id: 20,
      senses: [{ grammar: { pos: "UNKNOWN" } }],
    });
    const deck = buildSavedEntriesPracticeReadModel({
      existingFlashcards: [],
      favorites: [createFavorite(null), createFavorite(unusableEntry)],
      language: "en",
      now: new Date("2026-05-26T12:00:00.000Z"),
      preferredDialect: "B",
    });

    expect(deck.items).toEqual([]);
    expect(deck.queue).toEqual([]);
    expect(deck.stats).toMatchObject({
      availableCards: 0,
      missingEntries: 2,
      totalSourceEntries: 2,
    });
  });
});
