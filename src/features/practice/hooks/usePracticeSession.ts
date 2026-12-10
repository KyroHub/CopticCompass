"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  createInitialPracticeSessionState,
  reducePracticeSessionState,
  type PracticeSessionEvent,
  type PracticeSessionState,
} from "@/features/practice/lib/practiceSessionReducer";
import type { AppFlashcardDeckItem } from "@/features/practice/lib/practiceSessionTypes";
import {
  FLASHCARD_STUDY_MODES,
  isWeakFlashcardRating,
  type FlashcardStudyMode,
  type FlashcardStudyModeCounts,
} from "@/features/practice/lib/studyFlow";
import type { FlashcardReviewRating } from "@/features/practice/types";

export type StartedPracticeCardReview = {
  item: AppFlashcardDeckItem;
  sessionEpoch: number;
};

export type CompletePracticeCardReviewOptions = {
  candidateId: string;
  cardId: string;
  dueAt: string | null;
  rating: FlashcardReviewRating;
  reviewedAt: string;
  sessionEpoch: number;
};

export type FailPracticeCardReviewOptions = {
  candidateId: string;
  errorMessage: string;
  sessionEpoch: number;
};

type UsePracticeSessionOptions = {
  filteredItems: readonly AppFlashcardDeckItem[];
  initialStudyMode: FlashcardStudyMode;
  studyModeCounts: FlashcardStudyModeCounts;
};

export function usePracticeSession({
  filteredItems,
  initialStudyMode,
  studyModeCounts,
}: UsePracticeSessionOptions) {
  const [state, setState] = useState<PracticeSessionState>(() =>
    createInitialPracticeSessionState({
      filteredItems,
      initialStudyMode,
    }),
  );
  const latestStateRef = useRef<PracticeSessionState>(state);

  const dispatch = useCallback((event: PracticeSessionEvent) => {
    const nextState = reducePracticeSessionState(latestStateRef.current, event);
    latestStateRef.current = nextState;
    setState(nextState);
    return nextState;
  }, []);

  useEffect(() => {
    if (!state.shouldShake) {
      return;
    }

    const timer = window.setTimeout(() => {
      dispatch({ type: "CLEAR_SHAKE" });
    }, 500);

    return () => {
      window.clearTimeout(timer);
    };
  }, [dispatch, state.shouldShake]);

  const totalCards = state.sessionItems.length;
  const isComplete =
    totalCards > 0 &&
    (state.cardPhase === "completed" || state.currentIndex >= totalCards);
  const currentItem =
    state.cardPhase === "completed"
      ? null
      : (state.sessionItems[state.currentIndex] ?? null);
  const currentPosition = isComplete
    ? totalCards
    : Math.min(state.currentIndex + 1, totalCards);
  const isRevealed =
    state.cardPhase === "revealed" || state.cardPhase === "submitting_review";
  const isSubmittingReview = state.cardPhase === "submitting_review";

  const startStudyMode = useCallback(
    (
      mode: FlashcardStudyMode,
      forcedItems?: readonly AppFlashcardDeckItem[],
    ) => {
      dispatch({
        filteredItems,
        forcedItems,
        mode,
        type: "START_STUDY_MODE",
      });
    },
    [dispatch, filteredItems],
  );

  const resetSessionForFilteredItems = useCallback(
    (nextItems: readonly AppFlashcardDeckItem[]) => {
      dispatch({
        filteredItems: nextItems,
        type: "RESET_FOR_FILTERED_ITEMS",
      });
    },
    [dispatch],
  );

  const revealCurrentCard = useCallback(() => {
    dispatch({ type: "REVEAL_CARD" });
  }, [dispatch]);

  const toggleHint = useCallback(() => {
    dispatch({ type: "TOGGLE_HINT" });
  }, [dispatch]);

  const updateTypedAnswer = useCallback(
    (value: string) => {
      dispatch({ type: "TYPED_ANSWER_UPDATED", value });
    },
    [dispatch],
  );

  const checkTypedAnswer = useCallback(() => {
    dispatch({ type: "TYPED_ANSWER_CHECKED" });
  }, [dispatch]);

  const beginCardReview = useCallback(
    (rating: FlashcardReviewRating): StartedPracticeCardReview | null => {
      const previousState = latestStateRef.current;
      const activeItem = previousState.sessionItems[previousState.currentIndex];
      if (previousState.cardPhase !== "revealed" || !activeItem) {
        return null;
      }

      const nextState = dispatch({
        rating,
        type: "RATE_CARD_STARTED",
      });
      if (nextState.cardPhase !== "submitting_review") {
        return null;
      }

      return {
        item: activeItem,
        sessionEpoch: nextState.sessionEpoch,
      };
    },
    [dispatch],
  );

  const materializeCardFlashcardId = useCallback(
    (candidateId: string, flashcardId: string) => {
      dispatch({
        candidateId,
        flashcardId,
        type: "CARD_FLASHCARD_MATERIALIZED",
      });
    },
    [dispatch],
  );

  const completeCardReview = useCallback(
    (options: CompletePracticeCardReviewOptions) => {
      dispatch({
        ...options,
        type: "RATE_CARD_SUCCEEDED",
      });
    },
    [dispatch],
  );

  const failCardReview = useCallback(
    (options: FailPracticeCardReviewOptions) => {
      dispatch({
        ...options,
        type: "RATE_CARD_FAILED",
      });
    },
    [dispatch],
  );

  const weakReviewCount = state.reviews.filter((review) =>
    isWeakFlashcardRating(review.rating),
  ).length;

  const weakReviewItems = useMemo(() => {
    const weakCandidateIds = new Set(
      state.reviews
        .filter((review) => isWeakFlashcardRating(review.rating))
        .map((review) => review.candidateId),
    );

    return state.sessionItems.filter((item) =>
      weakCandidateIds.has(item.candidate.id),
    );
  }, [state.reviews, state.sessionItems]);

  const visibleStudyModeCounts = useMemo(
    () =>
      ({
        ...studyModeCounts,
        weak: Math.max(
          studyModeCounts.weak,
          state.activeMode === "weak" ? totalCards : weakReviewItems.length,
        ),
      }) satisfies FlashcardStudyModeCounts,
    [state.activeMode, studyModeCounts, totalCards, weakReviewItems.length],
  );

  const hasAnyModeCards = useMemo(
    () =>
      FLASHCARD_STUDY_MODES.some(
        (mode) => visibleStudyModeCounts[mode] > 0 || studyModeCounts[mode] > 0,
      ),
    [studyModeCounts, visibleStudyModeCounts],
  );

  return {
    activeMode: state.activeMode,
    beginCardReview,
    cardPhase: state.cardPhase,
    checkTypedAnswer,
    completeCardReview,
    currentItem,
    currentPosition,
    errorMessage: state.errorMessage,
    failCardReview,
    hasAnyModeCards,
    isComplete,
    isHintVisible: state.isHintVisible,
    isRevealed,
    isSubmittingReview,
    materializeCardFlashcardId,
    resetSessionForFilteredItems,
    revealCurrentCard,
    reviews: state.reviews,
    shouldShake: state.shouldShake,
    startStudyMode,
    toggleHint,
    totalCards,
    typedAnswer: state.typedAnswer,
    typedAnswerStatus: state.typedAnswerStatus,
    updateTypedAnswer,
    visibleStudyModeCounts,
    weakReviewCount,
    weakReviewItems,
  };
}
