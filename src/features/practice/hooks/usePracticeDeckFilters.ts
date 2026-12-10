"use client";

import { useCallback, useMemo, useRef, useState } from "react";

import {
  DEFAULT_DICTIONARY_FLASHCARD_DECK_FILTERS,
  filterDictionaryFlashcardDeckItems,
  getDictionaryFlashcardDeckFilterOptions,
  hasActiveDictionaryFlashcardDeckFilters,
  type DictionaryFlashcardDeckFilters,
} from "@/features/practice/lib/deckFilters";
import {
  applyCompletedReviewToCatalogItems,
  applyMaterializedFlashcardIdToCatalogItems,
  type CompletedPracticeCatalogReview,
} from "@/features/practice/lib/practiceSessionReducer";
import type { AppFlashcardDeckItem } from "@/features/practice/lib/practiceSessionTypes";
import {
  getFlashcardStudyModeCounts,
  getInitialFlashcardStudyMode,
  type FlashcardStudyMode,
} from "@/features/practice/lib/studyFlow";

type UsePracticeDeckFiltersOptions = {
  initialStudyMode: FlashcardStudyMode | null;
  items: readonly AppFlashcardDeckItem[];
};

export function usePracticeDeckFilters({
  initialStudyMode,
  items,
}: UsePracticeDeckFiltersOptions) {
  const [catalogItems, setCatalogItems] = useState<AppFlashcardDeckItem[]>(
    () => [...items],
  );
  const latestCatalogRef = useRef<AppFlashcardDeckItem[]>([...items]);
  const [deckFilters, setDeckFilters] =
    useState<DictionaryFlashcardDeckFilters>(
      DEFAULT_DICTIONARY_FLASHCARD_DECK_FILTERS,
    );

  const recordCatalogFlashcardMaterialized = useCallback(
    (candidateId: string, flashcardId: string) => {
      const nextCatalog = applyMaterializedFlashcardIdToCatalogItems(
        latestCatalogRef.current,
        candidateId,
        flashcardId,
      );
      latestCatalogRef.current = nextCatalog;
      setCatalogItems(nextCatalog);
    },
    [],
  );

  const recordCatalogReviewCompleted = useCallback(
    (review: CompletedPracticeCatalogReview) => {
      const nextCatalog = applyCompletedReviewToCatalogItems(
        latestCatalogRef.current,
        review,
      );
      latestCatalogRef.current = nextCatalog;
      setCatalogItems(nextCatalog);
    },
    [],
  );

  const getItemsForFilters = useCallback(
    (filters: DictionaryFlashcardDeckFilters) =>
      filterDictionaryFlashcardDeckItems({
        filters,
        items: latestCatalogRef.current,
      }),
    [],
  );

  const filteredItems = useMemo(
    () =>
      filterDictionaryFlashcardDeckItems({
        filters: deckFilters,
        items: catalogItems,
      }),
    [catalogItems, deckFilters],
  );

  const filterOptions = useMemo(
    () => getDictionaryFlashcardDeckFilterOptions(catalogItems),
    [catalogItems],
  );

  const studyModeCounts = useMemo(
    () => getFlashcardStudyModeCounts(filteredItems),
    [filteredItems],
  );

  const resolvedInitialStudyMode = useMemo(
    () =>
      getInitialFlashcardStudyMode({
        counts: studyModeCounts,
        requestedMode: initialStudyMode,
      }),
    [initialStudyMode, studyModeCounts],
  );

  const hasActiveDeckFilters =
    hasActiveDictionaryFlashcardDeckFilters(deckFilters);

  const resetDeckFilters = useCallback(() => {
    setDeckFilters(DEFAULT_DICTIONARY_FLASHCARD_DECK_FILTERS);
  }, []);

  return {
    catalogItems,
    deckFilters,
    filteredItems,
    filterOptions,
    getItemsForFilters,
    hasActiveDeckFilters,
    recordCatalogFlashcardMaterialized,
    recordCatalogReviewCompleted,
    resetDeckFilters,
    resolvedInitialStudyMode,
    setDeckFilters,
    studyModeCounts,
  };
}
