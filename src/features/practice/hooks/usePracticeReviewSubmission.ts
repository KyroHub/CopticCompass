"use client";

import { useCallback, useTransition } from "react";

import { submitPracticeReview } from "@/actions/practice";
import type {
  CompletePracticeCardReviewOptions,
  FailPracticeCardReviewOptions,
  StartedPracticeCardReview,
} from "@/features/practice/hooks/usePracticeSession";
import { isDictionaryFlashcardCandidate } from "@/features/practice/lib/practicePageHelpers";
import type { CompletedPracticeCatalogReview } from "@/features/practice/lib/practiceSessionReducer";
import type { FlashcardReviewRating } from "@/features/practice/types";
import type { Language } from "@/types/i18n";

type UsePracticeReviewSubmissionOptions = {
  beginCardReview: (
    rating: FlashcardReviewRating,
  ) => StartedPracticeCardReview | null;
  isPersistenceEnabled: boolean;
  isSubmittingReview: boolean;
  language: Language;
  onCardFlashcardMaterialized: (
    candidateId: string,
    flashcardId: string,
  ) => void;
  onCatalogReviewCompleted: (review: CompletedPracticeCatalogReview) => void;
  onReviewCompleted: (review: CompletePracticeCardReviewOptions) => void;
  onReviewFailed: (failure: FailPracticeCardReviewOptions) => void;
  reviewFailedMessage: string;
};

export function usePracticeReviewSubmission({
  beginCardReview,
  isPersistenceEnabled,
  isSubmittingReview,
  language,
  onCardFlashcardMaterialized,
  onCatalogReviewCompleted,
  onReviewCompleted,
  onReviewFailed,
  reviewFailedMessage,
}: UsePracticeReviewSubmissionOptions) {
  const [isTransitionPending, startTransition] = useTransition();

  const reviewCurrentCard = useCallback(
    (rating: FlashcardReviewRating) => {
      const started = beginCardReview(rating);
      if (!started) {
        return;
      }

      const { item, sessionEpoch } = started;

      if (!isPersistenceEnabled) {
        const reviewedAt = new Date().toISOString();
        onCatalogReviewCompleted({
          candidateId: item.candidate.id,
          dueAt: null,
          flashcardId: item.flashcardId,
          rating,
          reviewedAt,
        });
        onReviewCompleted({
          candidateId: item.candidate.id,
          cardId: item.candidate.id,
          dueAt: null,
          rating,
          reviewedAt,
          sessionEpoch,
        });
        return;
      }

      startTransition(async () => {
        const reviewFormData = new FormData();
        reviewFormData.set("language", language);
        reviewFormData.set("rating", rating);
        reviewFormData.set(
          "expectedLastReviewedAt",
          item.lastReviewedAt ?? "__none__",
        );

        if (item.flashcardId) {
          reviewFormData.set("practiceItemId", item.flashcardId);
        } else {
          reviewFormData.set("sourceType", item.candidate.sourceType);
          reviewFormData.set("sourceId", item.candidate.sourceId);
          reviewFormData.set("variantKey", item.candidate.variantKey);
          reviewFormData.set("template", item.candidate.template);

          if (isDictionaryFlashcardCandidate(item.candidate)) {
            reviewFormData.set("entryId", String(item.candidate.entryId));
            reviewFormData.set(
              "selectedDialect",
              item.candidate.selectedDialect,
            );
          }
        }

        try {
          const reviewResult = await submitPracticeReview(null, reviewFormData);

          if (!reviewResult?.success) {
            if (reviewResult?.practiceItemId) {
              onCardFlashcardMaterialized(
                item.candidate.id,
                reviewResult.practiceItemId,
              );
            }
            onReviewFailed({
              candidateId: item.candidate.id,
              errorMessage: reviewResult?.error ?? reviewFailedMessage,
              sessionEpoch,
            });
            return;
          }

          const persistedId =
            reviewResult.practiceItemId ??
            item.flashcardId ??
            item.candidate.id;
          const reviewedAt =
            reviewResult.reviewedAt ?? new Date().toISOString();
          const dueAt = reviewResult.dueAt ?? null;

          onCatalogReviewCompleted({
            candidateId: item.candidate.id,
            dueAt,
            flashcardId: reviewResult.practiceItemId ?? item.flashcardId,
            rating,
            reviewedAt,
          });
          onReviewCompleted({
            candidateId: item.candidate.id,
            cardId: persistedId,
            dueAt,
            rating,
            reviewedAt,
            sessionEpoch,
          });
        } catch {
          onReviewFailed({
            candidateId: item.candidate.id,
            errorMessage: reviewFailedMessage,
            sessionEpoch,
          });
        }
      });
    },
    [
      beginCardReview,
      isPersistenceEnabled,
      language,
      onCardFlashcardMaterialized,
      onCatalogReviewCompleted,
      onReviewCompleted,
      onReviewFailed,
      reviewFailedMessage,
    ],
  );

  return {
    isPending: isSubmittingReview || isTransitionPending,
    reviewCurrentCard,
  };
}
