import { describe, expect, it } from "vitest";

import type { LexicalEntry } from "@/features/dictionary/types";
import {
  getPublishedGrammarLessonBundleBySlug,
  listPublishedGrammarLessons,
} from "@/features/grammar/lib/grammarDataset";
import {
  MIXED_FLASHCARD_DECK_ID,
  buildFlashcardDeckOptions,
  buildGeneratedFlashcardSourcesByDeckId,
  isFlashcardDeckId,
} from "@/features/practice/lib/deckRegistry";
import { buildGrammarFlashcardCandidateByIdentity } from "@/features/practice/lib/grammarFlashcards";

const BOHAIRIC_NOUN_ENTRY: LexicalEntry = {
  dialects: {
    B: {
      absolute: "ⲣⲱⲙⲓ",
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
        nl: ["mens"],
      },
    },
  ],
};

function listPublishedGrammarLessonBundles() {
  return listPublishedGrammarLessons()
    .map((lesson) => getPublishedGrammarLessonBundleBySlug(lesson.slug))
    .filter((lesson) => lesson !== null);
}

describe("flashcard deck registry", () => {
  it("recognizes dictionary, grammar, and mixed deck ids", () => {
    expect(isFlashcardDeckId("saved-entries")).toBe(true);
    expect(isFlashcardDeckId("bohairic-nouns")).toBe(true);
    expect(isFlashcardDeckId("greek-loanwords")).toBe(true);
    expect(isFlashcardDeckId("grammar-lesson-1")).toBe(true);
    expect(isFlashcardDeckId(MIXED_FLASHCARD_DECK_ID)).toBe(true);
    expect(isFlashcardDeckId("unknown-deck")).toBe(false);
  });

  it("builds grammar and mixed decks from dictionary and grammar sources", () => {
    const sourcesByDeckId = buildGeneratedFlashcardSourcesByDeckId({
      context: {
        dictionary: {
          entries: [BOHAIRIC_NOUN_ENTRY],
        },
        grammar: {
          lessons: listPublishedGrammarLessonBundles(),
        },
      },
      language: "en",
    });
    const grammarSources = sourcesByDeckId.get("grammar-lesson-1") ?? [];
    const mixedSources = sourcesByDeckId.get(MIXED_FLASHCARD_DECK_ID) ?? [];

    expect(grammarSources.length).toBeGreaterThan(0);
    expect(grammarSources[0]?.candidate).toMatchObject({
      language: "en",
      sourceType: "grammar",
      template: "grammar_concept_to_definition",
      variantKey: "default",
    });
    expect(grammarSources[0]?.candidate.links?.[0]).toMatchObject({
      href: "/en/grammar/lesson-1",
      labelKey: "practice.saved.openLesson",
    });
    expect(
      new Set(mixedSources.map((source) => source.candidate.sourceType)),
    ).toEqual(new Set(["dictionary", "grammar"]));
  });

  it("resolves a persisted grammar identity back to its candidate", () => {
    const candidate = buildGrammarFlashcardCandidateByIdentity({
      language: "en",
      sourceId: "grammar.flashcard.lesson01.nominal-sentence.they-are-men",
      template: "grammar_translation_to_coptic",
      variantKey: "default",
    });

    expect(candidate).toMatchObject({
      back: {
        kind: "coptic",
        text: "Ϩⲁⲛⲣⲱⲙⲓ ⲛⲉ.",
      },
      front: {
        kind: "meaning",
        text: "They are men.",
      },
      sourceType: "grammar",
    });
  });

  it("places the mixed deck in the deck picker with a source count", () => {
    const options = buildFlashcardDeckOptions({
      getSourceCount: (deckId) => (deckId === MIXED_FLASHCARD_DECK_ID ? 88 : 1),
    });

    expect(options.map((option) => option.id).slice(0, 2)).toEqual([
      "saved-entries",
      MIXED_FLASHCARD_DECK_ID,
    ]);
    expect(
      options.find((option) => option.id === MIXED_FLASHCARD_DECK_ID),
    ).toMatchObject({
      kind: "mixed",
      sourceCount: 88,
    });
  });
});
