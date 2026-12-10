import { describe, expect, it } from "vitest";

import {
  buildDictionaryFlashcardCandidate,
  type DictionaryFlashcardTemplate,
} from "@/features/practice/lib/dictionaryFlashcards";
import {
  applyCompletedReviewToCatalogItems,
  applyMaterializedFlashcardIdToCatalogItems,
  createInitialPracticeSessionState,
  reducePracticeSessionState,
} from "@/features/practice/lib/practiceSessionReducer";
import type { AppFlashcardDeckItem } from "@/features/practice/lib/practiceSessionTypes";

function createDeckItem(
  id: string,
  overrides: Partial<AppFlashcardDeckItem> = {},
  template: DictionaryFlashcardTemplate = "coptic_to_meaning",
): AppFlashcardDeckItem {
  const numericId = Number.parseInt(id, 10) || 1;
  const candidate = buildDictionaryFlashcardCandidate({
    entry: {
      dialects: {
        B: {
          absolute: "ⳳⲉⲛ",
        },
      },
      etym: "Egy",
      headword: "ⳳⲉⲛ",
      id: numericId,
      senses: [
        {
          grammar: { pos: "PREP" },
          meanings: {
            en: ["in"],
            nl: ["in"],
          },
        },
      ],
    },
    language: "en",
    selectedDialect: "B",
    template,
  });

  if (!candidate) {
    throw new Error("Expected fixture candidate to build");
  }

  return {
    candidate: {
      ...candidate,
      id: `dict:${id}`,
      sourceId: id,
    },
    dueAt: null,
    flashcardId: null,
    lastReviewRating: null,
    lastReviewedAt: null,
    recentReviewRatings: [],
    sourceCreatedAt: null,
    status: "new",
    ...overrides,
  };
}

describe("practiceSessionReducer", () => {
  it("prevents rating a card before reveal and blocks double-submit while submitting_review", () => {
    const items = [createDeckItem("1"), createDeckItem("2")];
    const initial = createInitialPracticeSessionState({
      filteredItems: items,
      initialStudyMode: "learn",
    });

    expect(initial.cardPhase).toBe("prompting");

    // Rating before reveal is ignored
    const ignoredBeforeReveal = reducePracticeSessionState(initial, {
      rating: "good",
      type: "RATE_CARD_STARTED",
    });
    expect(ignoredBeforeReveal).toBe(initial);

    // Reveal transitions prompting -> revealed
    const revealed = reducePracticeSessionState(initial, {
      type: "REVEAL_CARD",
    });
    expect(revealed.cardPhase).toBe("revealed");

    // First rating transitions revealed -> submitting_review
    const submitting = reducePracticeSessionState(revealed, {
      rating: "good",
      type: "RATE_CARD_STARTED",
    });
    expect(submitting.cardPhase).toBe("submitting_review");
    expect(submitting.pendingRating).toBe("good");

    // Rapid second rating before completion is ignored (cannot skip index + 1)
    const duplicateAttempt = reducePracticeSessionState(submitting, {
      rating: "easy",
      type: "RATE_CARD_STARTED",
    });
    expect(duplicateAttempt).toBe(submitting);

    // Completion advances exactly once to index 1
    const advanced = reducePracticeSessionState(submitting, {
      candidateId: "dict:1",
      cardId: "00000000-0000-4000-8000-000000000001",
      dueAt: "2026-06-01T10:00:00.000Z",
      rating: "good",
      reviewedAt: "2026-05-26T10:00:00.000Z",
      sessionEpoch: submitting.sessionEpoch,
      type: "RATE_CARD_SUCCEEDED",
    });
    expect(advanced.currentIndex).toBe(1);
    expect(advanced.cardPhase).toBe("prompting");
    expect(advanced.reviews).toHaveLength(1);
  });

  it("returns to revealed on the same card when review persistence fails and clears errors on session reset", () => {
    const items = [createDeckItem("1"), createDeckItem("2")];
    let state = createInitialPracticeSessionState({
      filteredItems: items,
      initialStudyMode: "learn",
    });

    state = reducePracticeSessionState(state, { type: "REVEAL_CARD" });
    state = reducePracticeSessionState(state, {
      candidateId: "dict:1",
      flashcardId: "00000000-0000-4000-8000-000000000099",
      type: "CARD_FLASHCARD_MATERIALIZED",
    });
    state = reducePracticeSessionState(state, {
      rating: "hard",
      type: "RATE_CARD_STARTED",
    });

    const failed = reducePracticeSessionState(state, {
      candidateId: "dict:1",
      errorMessage: "Network timeout",
      sessionEpoch: state.sessionEpoch,
      type: "RATE_CARD_FAILED",
    });

    expect(failed.cardPhase).toBe("revealed");
    expect(failed.currentIndex).toBe(0);
    expect(failed.errorMessage).toBe("Network timeout");
    expect(failed.pendingRating).toBeNull();
    // Preserves materialized flashcardId for retry without re-materializing
    expect(failed.sessionItems[0]?.flashcardId).toBe(
      "00000000-0000-4000-8000-000000000099",
    );

    const reset = reducePracticeSessionState(failed, {
      filteredItems: items,
      type: "RESET_FOR_FILTERED_ITEMS",
    });
    expect(reset.errorMessage).toBeNull();
    expect(reset.cardPhase).toBe("prompting");
    expect(reset.sessionEpoch).toBe(failed.sessionEpoch + 1);
  });

  it("ignores late async completions from a previous sessionEpoch after mode switch", () => {
    const items = [createDeckItem("1"), createDeckItem("2", { status: "due" })];
    let state = createInitialPracticeSessionState({
      filteredItems: items,
      initialStudyMode: "learn",
    });

    state = reducePracticeSessionState(state, { type: "REVEAL_CARD" });
    state = reducePracticeSessionState(state, {
      rating: "good",
      type: "RATE_CARD_STARTED",
    });
    const staleEpoch = state.sessionEpoch;

    const switched = reducePracticeSessionState(state, {
      filteredItems: items,
      mode: "review",
      type: "START_STUDY_MODE",
    });

    const afterLateResponse = reducePracticeSessionState(switched, {
      candidateId: "dict:1",
      cardId: "00000000-0000-4000-8000-000000000001",
      dueAt: "2026-06-01T10:00:00.000Z",
      rating: "good",
      reviewedAt: "2026-05-26T10:00:00.000Z",
      sessionEpoch: staleEpoch,
      type: "RATE_CARD_SUCCEEDED",
    });

    expect(afterLateResponse).toBe(switched);
    expect(afterLateResponse.reviews).toHaveLength(0);
  });

  it("reveals typing cards automatically on correct Coptic answers and shakes on incorrect ones", () => {
    const typingItem = createDeckItem("1", {}, "meaning_to_coptic");
    let state = createInitialPracticeSessionState({
      filteredItems: [typingItem],
      initialStudyMode: "learn",
    });

    state = reducePracticeSessionState(state, {
      type: "TYPED_ANSWER_UPDATED",
      value: "wrong",
    });
    state = reducePracticeSessionState(state, {
      type: "TYPED_ANSWER_CHECKED",
    });
    expect(state.cardPhase).toBe("prompting");
    expect(state.typedAnswerStatus).toBe("incorrect");
    expect(state.shouldShake).toBe(true);

    state = reducePracticeSessionState(state, { type: "CLEAR_SHAKE" });
    expect(state.shouldShake).toBe(false);

    state = reducePracticeSessionState(state, {
      type: "TYPED_ANSWER_UPDATED",
      value: "ⳳⲉⲛ",
    });
    state = reducePracticeSessionState(state, {
      type: "TYPED_ANSWER_CHECKED",
    });
    expect(state.cardPhase).toBe("revealed");
    expect(state.typedAnswerStatus).toBe("correct");
  });

  it("updates live catalog items with materialized flashcardId, status, and recent rating history", () => {
    const items = [createDeckItem("1"), createDeckItem("2")];
    const withId = applyMaterializedFlashcardIdToCatalogItems(
      items,
      "dict:1",
      "00000000-0000-4000-8000-000000000055",
    );
    expect(withId[0]?.flashcardId).toBe("00000000-0000-4000-8000-000000000055");

    const updated = applyCompletedReviewToCatalogItems(withId, {
      candidateId: "dict:1",
      dueAt: "2026-06-10T10:00:00.000Z",
      flashcardId: "00000000-0000-4000-8000-000000000055",
      nowMs: Date.parse("2026-05-26T10:00:00.000Z"),
      rating: "good",
      reviewedAt: "2026-05-26T10:00:00.000Z",
    });

    expect(updated[0]).toMatchObject({
      dueAt: "2026-06-10T10:00:00.000Z",
      flashcardId: "00000000-0000-4000-8000-000000000055",
      lastReviewRating: "good",
      lastReviewedAt: "2026-05-26T10:00:00.000Z",
      recentReviewRatings: ["good"],
      status: "scheduled",
    });
  });
});
