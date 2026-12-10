import type {
  AppFlashcardDeckItem,
  PracticeReviewOutcome,
} from "@/features/practice/lib/practiceSessionTypes";
import {
  getFlashcardStudyModeCounts,
  getFlashcardStudyModeItems,
  getInitialFlashcardStudyMode,
  isWeakFlashcardRating,
  type FlashcardStudyMode,
} from "@/features/practice/lib/studyFlow";
import {
  compareTypedFlashcardAnswer,
  type TypedFlashcardAnswerResult,
} from "@/features/practice/lib/typedAnswer";
import type { FlashcardReviewRating } from "@/features/practice/types";

type PracticeCardPhase =
  | "prompting"
  | "revealed"
  | "submitting_review"
  | "completed";

export type PracticeSessionState = {
  activeMode: FlashcardStudyMode;
  cardPhase: PracticeCardPhase;
  currentIndex: number;
  errorMessage: string | null;
  isHintVisible: boolean;
  pendingRating: FlashcardReviewRating | null;
  reviews: PracticeReviewOutcome[];
  sessionEpoch: number;
  sessionItems: AppFlashcardDeckItem[];
  shouldShake: boolean;
  typedAnswer: string;
  typedAnswerStatus: TypedFlashcardAnswerResult | null;
};

export type PracticeSessionEvent =
  | {
      type: "START_STUDY_MODE";
      filteredItems: readonly AppFlashcardDeckItem[];
      forcedItems?: readonly AppFlashcardDeckItem[];
      mode: FlashcardStudyMode;
    }
  | {
      type: "RESET_FOR_FILTERED_ITEMS";
      filteredItems: readonly AppFlashcardDeckItem[];
    }
  | { type: "TOGGLE_HINT" }
  | { type: "REVEAL_CARD" }
  | { type: "TYPED_ANSWER_UPDATED"; value: string }
  | { type: "TYPED_ANSWER_CHECKED" }
  | { type: "CLEAR_SHAKE" }
  | {
      type: "CARD_FLASHCARD_MATERIALIZED";
      candidateId: string;
      flashcardId: string;
    }
  | {
      type: "RATE_CARD_STARTED";
      rating: FlashcardReviewRating;
    }
  | {
      type: "RATE_CARD_SUCCEEDED";
      candidateId: string;
      cardId: string;
      dueAt: string | null;
      rating: FlashcardReviewRating;
      reviewedAt: string;
      sessionEpoch: number;
    }
  | {
      type: "RATE_CARD_FAILED";
      candidateId: string;
      errorMessage: string;
      sessionEpoch: number;
    };

export type CompletedPracticeCatalogReview = {
  candidateId: string;
  dueAt: string | null;
  flashcardId: string | null;
  nowMs?: number;
  rating: FlashcardReviewRating;
  reviewedAt: string;
};

function createCardResetFields(nextSessionItemsCount: number, nextIndex = 0) {
  const isCompleted =
    nextSessionItemsCount === 0 || nextIndex >= nextSessionItemsCount;

  return {
    cardPhase: (isCompleted ? "completed" : "prompting") as PracticeCardPhase,
    currentIndex: nextIndex,
    errorMessage: null,
    isHintVisible: false,
    pendingRating: null,
    shouldShake: false,
    typedAnswer: "",
    typedAnswerStatus: null,
  };
}

export function createInitialPracticeSessionState(options: {
  filteredItems: readonly AppFlashcardDeckItem[];
  initialStudyMode: FlashcardStudyMode;
}): PracticeSessionState {
  const sessionItems = getFlashcardStudyModeItems({
    items: options.filteredItems,
    mode: options.initialStudyMode,
  });

  return {
    activeMode: options.initialStudyMode,
    ...createCardResetFields(sessionItems.length, 0),
    reviews: [],
    sessionEpoch: 0,
    sessionItems,
  };
}

export function applyCompletedReviewToCatalogItems(
  items: readonly AppFlashcardDeckItem[],
  review: CompletedPracticeCatalogReview,
): AppFlashcardDeckItem[] {
  const nowMs = review.nowMs ?? Date.now();
  const dueMs = review.dueAt ? Date.parse(review.dueAt) : Number.NaN;
  let nextStatus: AppFlashcardDeckItem["status"];

  if (Number.isFinite(dueMs)) {
    nextStatus = dueMs <= nowMs ? "due" : "scheduled";
  } else {
    nextStatus = isWeakFlashcardRating(review.rating) ? "due" : "scheduled";
  }

  return items.map((item) => {
    if (item.candidate.id !== review.candidateId) {
      return item;
    }

    return {
      ...item,
      dueAt: review.dueAt ?? item.dueAt,
      flashcardId: review.flashcardId ?? item.flashcardId,
      lastReviewRating: review.rating,
      lastReviewedAt: review.reviewedAt,
      recentReviewRatings: [review.rating, ...item.recentReviewRatings].slice(
        0,
        5,
      ),
      status: nextStatus,
    };
  });
}

export function applyMaterializedFlashcardIdToCatalogItems(
  items: readonly AppFlashcardDeckItem[],
  candidateId: string,
  flashcardId: string,
): AppFlashcardDeckItem[] {
  return items.map((item) =>
    item.candidate.id === candidateId && item.flashcardId !== flashcardId
      ? { ...item, flashcardId }
      : item,
  );
}

export function reducePracticeSessionState(
  state: PracticeSessionState,
  event: PracticeSessionEvent,
): PracticeSessionState {
  switch (event.type) {
    case "START_STUDY_MODE": {
      const nextSessionItems = event.forcedItems
        ? [...event.forcedItems]
        : getFlashcardStudyModeItems({
            items: event.filteredItems,
            mode: event.mode,
          });

      return {
        activeMode: event.mode,
        ...createCardResetFields(nextSessionItems.length, 0),
        reviews: [],
        sessionEpoch: state.sessionEpoch + 1,
        sessionItems: nextSessionItems,
      };
    }

    case "RESET_FOR_FILTERED_ITEMS": {
      const nextCounts = getFlashcardStudyModeCounts(event.filteredItems);
      const nextMode = getInitialFlashcardStudyMode({
        counts: nextCounts,
        requestedMode: state.activeMode,
      });
      const nextSessionItems = getFlashcardStudyModeItems({
        items: event.filteredItems,
        mode: nextMode,
      });

      return {
        activeMode: nextMode,
        ...createCardResetFields(nextSessionItems.length, 0),
        reviews: [],
        sessionEpoch: state.sessionEpoch + 1,
        sessionItems: nextSessionItems,
      };
    }

    case "TOGGLE_HINT": {
      if (state.cardPhase !== "prompting") {
        return state;
      }

      return {
        ...state,
        isHintVisible: !state.isHintVisible,
      };
    }

    case "REVEAL_CARD": {
      if (
        state.cardPhase !== "prompting" ||
        state.currentIndex >= state.sessionItems.length
      ) {
        return state;
      }

      return {
        ...state,
        cardPhase: "revealed",
        errorMessage: null,
        shouldShake: false,
      };
    }

    case "TYPED_ANSWER_UPDATED": {
      if (state.cardPhase !== "prompting") {
        return state;
      }

      return {
        ...state,
        typedAnswer: event.value,
        typedAnswerStatus: null,
      };
    }

    case "TYPED_ANSWER_CHECKED": {
      if (state.cardPhase !== "prompting") {
        return state;
      }

      const currentItem = state.sessionItems[state.currentIndex];
      if (!currentItem || currentItem.candidate.back.kind !== "coptic") {
        return state;
      }

      const status = compareTypedFlashcardAnswer({
        expected: currentItem.candidate.back.text,
        input: state.typedAnswer,
      });

      if (status === "correct") {
        return {
          ...state,
          cardPhase: "revealed",
          errorMessage: null,
          shouldShake: false,
          typedAnswerStatus: "correct",
        };
      }

      if (status === "incorrect") {
        return {
          ...state,
          shouldShake: true,
          typedAnswerStatus: "incorrect",
        };
      }

      return {
        ...state,
        typedAnswerStatus: status,
      };
    }

    case "CLEAR_SHAKE": {
      if (!state.shouldShake) {
        return state;
      }

      return {
        ...state,
        shouldShake: false,
      };
    }

    case "CARD_FLASHCARD_MATERIALIZED": {
      return {
        ...state,
        sessionItems: applyMaterializedFlashcardIdToCatalogItems(
          state.sessionItems,
          event.candidateId,
          event.flashcardId,
        ),
      };
    }

    case "RATE_CARD_STARTED": {
      if (
        state.cardPhase !== "revealed" ||
        state.currentIndex >= state.sessionItems.length
      ) {
        return state;
      }

      return {
        ...state,
        cardPhase: "submitting_review",
        errorMessage: null,
        pendingRating: event.rating,
      };
    }

    case "RATE_CARD_SUCCEEDED": {
      const currentItem = state.sessionItems[state.currentIndex];
      if (
        state.cardPhase !== "submitting_review" ||
        event.sessionEpoch !== state.sessionEpoch ||
        !currentItem ||
        currentItem.candidate.id !== event.candidateId
      ) {
        return state;
      }

      const nextIndex = state.currentIndex + 1;
      const updatedSessionItems = applyCompletedReviewToCatalogItems(
        state.sessionItems,
        {
          candidateId: event.candidateId,
          dueAt: event.dueAt,
          flashcardId:
            event.cardId !== event.candidateId
              ? event.cardId
              : currentItem.flashcardId,
          rating: event.rating,
          reviewedAt: event.reviewedAt,
        },
      );

      return {
        ...state,
        ...createCardResetFields(updatedSessionItems.length, nextIndex),
        reviews: [
          ...state.reviews,
          {
            candidateId: event.candidateId,
            cardId: event.cardId,
            dueAt: event.dueAt,
            rating: event.rating,
          },
        ],
        sessionItems: updatedSessionItems,
      };
    }

    case "RATE_CARD_FAILED": {
      const currentItem = state.sessionItems[state.currentIndex];
      if (
        state.cardPhase !== "submitting_review" ||
        event.sessionEpoch !== state.sessionEpoch ||
        !currentItem ||
        currentItem.candidate.id !== event.candidateId
      ) {
        return state;
      }

      return {
        ...state,
        cardPhase: "revealed",
        errorMessage: event.errorMessage,
        pendingRating: null,
      };
    }
  }
}
