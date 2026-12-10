"use client";

import {
  useCallback,
  useDeferredValue,
  useEffect,
  useReducer,
  useRef,
  useState,
} from "react";

import {
  isDialectFilter,
  type DialectFilter,
  type DictionaryEtymologyFilter,
  type DictionaryPartOfSpeechFilter,
} from "@/features/dictionary/config";
import {
  createInitialCopticInputCompositionState,
  createVirtualKeyCompositionEvent,
  reduceCopticInputComposition,
  type CopticInputCompositionEvent,
} from "@/features/dictionary/lib/copticInputComposition";
import {
  appendUniqueDictionaryEntries,
  createInitialDictionarySearchFilterState,
  parseDictionaryUrlSearchParams,
  reduceDictionarySearchFilterState,
  serializeDictionaryUrlSearchParams,
  shouldLoadDictionaryProfileDialect,
} from "@/features/dictionary/lib/dictionarySearchState";
import {
  DEFAULT_DICTIONARY_SEARCH_PAGE_SIZE,
  type DictionarySearchPage,
} from "@/features/dictionary/search";
import type { DictionaryClientEntry } from "@/features/dictionary/types";
import { createClient } from "@/lib/supabase/client";
import { loadBrowserUser } from "@/lib/supabase/clientAuth";

type UseDictionarySearchOptions = {
  searchPath: string;
};

type DictionarySearchRequestOptions = {
  exactMatch: boolean;
  hasGreek: boolean;
  hasInflections: boolean;
  hasRelatedEntries: boolean;
  limit: number;
  offset: number;
  query: string;
  selectedDialect: DialectFilter;
  selectedEtymology: DictionaryEtymologyFilter;
  selectedPartOfSpeech: DictionaryPartOfSpeechFilter;
};

type DictionarySearchFetchError = "initial" | "more" | null;

/**
 * Builds the public dictionary search URL for the current query, filters, and
 * page boundary without leaking default values into the request string.
 */
function buildDictionarySearchUrl(
  searchPath: string,
  {
    exactMatch,
    hasGreek,
    hasInflections,
    hasRelatedEntries,
    limit,
    offset,
    query,
    selectedDialect,
    selectedEtymology,
    selectedPartOfSpeech,
  }: DictionarySearchRequestOptions,
) {
  const params = new URLSearchParams();
  const trimmedQuery = query.trim();

  if (trimmedQuery.length > 0) {
    params.set("q", trimmedQuery);
  }

  if (selectedDialect !== "ALL") {
    params.set("dialect", selectedDialect);
  }

  if (selectedPartOfSpeech !== "ALL") {
    params.set("partOfSpeech", selectedPartOfSpeech);
  }

  if (selectedEtymology !== "ALL") {
    params.set("etymology", selectedEtymology);
  }

  if (exactMatch) {
    params.set("exact", "true");
  }

  if (hasGreek) {
    params.set("hasGreek", "true");
  }

  if (hasInflections) {
    params.set("hasInflections", "true");
  }

  if (hasRelatedEntries) {
    params.set("hasRelatedEntries", "true");
  }

  params.set("limit", String(limit));

  if (offset > 0) {
    params.set("offset", String(offset));
  }

  return `${searchPath}?${params.toString()}`;
}

/**
 * Loads dictionary search results page by page, applies saved user dialect
 * preferences without clobbering URL deep links or active user searches, and
 * exposes the state used by the interactive dictionary UI.
 */
export function useDictionarySearch({
  searchPath,
}: UseDictionarySearchOptions) {
  const [filterState, dispatchFilter] = useReducer(
    reduceDictionarySearchFilterState,
    undefined,
    createInitialDictionarySearchFilterState,
  );
  const [dictionaryLength, setDictionaryLength] = useState(0);
  const [filteredResults, setFilteredResults] = useState<
    DictionaryClientEntry[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMoreResults, setHasMoreResults] = useState(false);
  const [isKeyboardOpen, setKeyboardOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const compositionRef = useRef(createInitialCopticInputCompositionState());
  const pendingVirtualCursorRef = useRef<number | null>(null);
  const [preferenceUserId, setPreferenceUserId] = useState<string | null>(null);
  const lastLoadedPreferenceUserIdRef = useRef<string | null>(null);
  const [totalMatches, setTotalMatches] = useState(0);
  const [fetchError, setFetchError] =
    useState<DictionarySearchFetchError>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const {
    exactMatch,
    hasGreek,
    hasInflections,
    hasRelatedEntries,
    hydrated: initialSearchStateReady,
    query,
    selectedDialect,
    selectedEtymology,
    selectedPartOfSpeech,
  } = filterState;

  const deferredQuery = useDeferredValue(query);
  const activeSearchKeyRef = useRef("");
  const inFlightLoadMoreKeyRef = useRef<string | null>(null);
  const loadMoreAbortRef = useRef<AbortController | null>(null);

  const hydrateFromLocationSearch = useCallback((search: string) => {
    const parsed = parseDictionaryUrlSearchParams(search);
    compositionRef.current = reduceCopticInputComposition(
      compositionRef.current,
      { text: parsed.query, type: "HYDRATED" },
    );
    dispatchFilter({ search, type: "URL_HYDRATED" });
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    hydrateFromLocationSearch(window.location.search);

    function handlePopState() {
      hydrateFromLocationSearch(window.location.search);
    }

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, [hydrateFromLocationSearch]);

  useEffect(() => {
    const supabaseClient = createClient();
    if (!supabaseClient) {
      return;
    }
    const supabase = supabaseClient;

    let isMounted = true;

    async function applyUserPreference(nextUserId: string | null) {
      if (!isMounted) {
        return;
      }

      setPreferenceUserId(nextUserId);

      if (!nextUserId) {
        lastLoadedPreferenceUserIdRef.current = null;
        return;
      }

      if (
        !shouldLoadDictionaryProfileDialect(
          lastLoadedPreferenceUserIdRef.current,
          nextUserId,
        )
      ) {
        return;
      }
      lastLoadedPreferenceUserIdRef.current = nextUserId;

      const { data, error } = await supabase
        .from("profiles")
        .select("preferred_dictionary_dialect")
        .eq("id", nextUserId)
        .maybeSingle();

      if (!isMounted || error) {
        return;
      }

      const rawDialect = data?.preferred_dictionary_dialect;
      const preferredDialect =
        rawDialect && isDialectFilter(rawDialect) ? rawDialect : null;
      dispatchFilter({
        preferredDialect,
        type: "PROFILE_DIALECT_LOADED",
      });
    }

    void loadBrowserUser(supabase)
      .then((nextUser) => applyUserPreference(nextUser?.id ?? null))
      .catch(() => applyUserPreference(null));

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      void applyUserPreference(session?.user?.id ?? null);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const applyCompositionEvent = useCallback(
    (event: CopticInputCompositionEvent) => {
      const nextComposition = reduceCopticInputComposition(
        compositionRef.current,
        event,
      );
      compositionRef.current = nextComposition;
      return nextComposition;
    },
    [],
  );

  const setQuery = useCallback(
    (
      nextQuery: string,
      selectionStart?: number | null,
      selectionEnd?: number | null,
    ) => {
      const nextComposition = applyCompositionEvent(
        nextQuery.length === 0 &&
          selectionStart === undefined &&
          selectionEnd === undefined
          ? { type: "CLEARED" }
          : {
              selectionEnd,
              selectionStart,
              text: nextQuery,
              type: "DOM_INPUT_CHANGED",
            },
      );
      dispatchFilter({
        query: nextComposition.text,
        type: "QUERY_CHANGED",
      });
    },
    [applyCompositionEvent],
  );

  const handleSelectionChange = useCallback(
    (start: number | null, end: number | null) => {
      if (pendingVirtualCursorRef.current !== null) {
        return;
      }

      applyCompositionEvent({
        selectionEnd: end,
        selectionStart: start,
        type: "DOM_SELECTION_CHANGED",
      });
    },
    [applyCompositionEvent],
  );

  const restoreInputSelection = useCallback((cursorPosition: number) => {
    pendingVirtualCursorRef.current = cursorPosition;
    requestAnimationFrame(() => {
      const targetCursor = pendingVirtualCursorRef.current ?? cursorPosition;
      pendingVirtualCursorRef.current = null;
      const input = searchInputRef.current;
      if (!input) {
        return;
      }

      if (document.activeElement !== input) {
        input.focus();
      }
      input.setSelectionRange(targetCursor, targetCursor);
    });
  }, []);

  /**
   * Force the paginated results list to reset when the effective search state
   * changes so page boundaries do not leak across different filter sets.
   */
  const resultsKey = `${deferredQuery}\u0000${selectedPartOfSpeech}\u0000${selectedDialect}\u0000${selectedEtymology}\u0000${exactMatch}\u0000${hasGreek}\u0000${hasInflections}\u0000${hasRelatedEntries}`;

  useEffect(() => {
    if (!initialSearchStateReady || typeof window === "undefined") {
      return;
    }

    const nextSearch = serializeDictionaryUrlSearchParams(
      window.location.search,
      {
        exactMatch,
        hasGreek,
        hasInflections,
        hasRelatedEntries,
        query: deferredQuery,
        selectedDialect,
        selectedEtymology,
        selectedPartOfSpeech,
      },
    );
    const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;

    if (nextUrl !== currentUrl) {
      window.history.replaceState(null, "", nextUrl);
    }
  }, [
    deferredQuery,
    exactMatch,
    hasGreek,
    hasInflections,
    hasRelatedEntries,
    initialSearchStateReady,
    selectedDialect,
    selectedEtymology,
    selectedPartOfSpeech,
  ]);

  useEffect(() => {
    if (!initialSearchStateReady) {
      return;
    }

    loadMoreAbortRef.current?.abort();
    loadMoreAbortRef.current = null;
    inFlightLoadMoreKeyRef.current = null;

    const controller = new AbortController();
    const requestKey = resultsKey;
    activeSearchKeyRef.current = requestKey;
    queueMicrotask(() => {
      setFetchError(null);
      setLoading(true);
      setLoadingMore(false);
    });

    async function loadFirstPage() {
      try {
        const response = await fetch(
          buildDictionarySearchUrl(searchPath, {
            exactMatch,
            hasGreek,
            hasInflections,
            hasRelatedEntries,
            limit: DEFAULT_DICTIONARY_SEARCH_PAGE_SIZE,
            offset: 0,
            query: deferredQuery,
            selectedDialect,
            selectedEtymology,
            selectedPartOfSpeech,
          }),
          { signal: controller.signal },
        );

        if (!response.ok) {
          throw new Error("Dictionary search is unavailable");
        }

        const page = (await response.json()) as DictionarySearchPage;
        if (
          controller.signal.aborted ||
          activeSearchKeyRef.current !== requestKey
        ) {
          return;
        }

        queueMicrotask(() => {
          setDictionaryLength(page.totalEntries);
          setFetchError(null);
          setFilteredResults(page.entries);
          setHasMoreResults(page.hasMore);
          setTotalMatches(page.totalMatches);
        });
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }

        console.warn("Dictionary search results are unavailable.", error);
        if (activeSearchKeyRef.current !== requestKey) {
          return;
        }

        queueMicrotask(() => {
          setDictionaryLength(0);
          setFetchError("initial");
          setFilteredResults([]);
          setHasMoreResults(false);
          setTotalMatches(0);
        });
      } finally {
        if (
          controller.signal.aborted ||
          activeSearchKeyRef.current !== requestKey
        ) {
          return;
        }

        queueMicrotask(() => {
          setLoading(false);
        });
      }
    }

    void loadFirstPage();

    return () => {
      controller.abort();
      loadMoreAbortRef.current?.abort();
      loadMoreAbortRef.current = null;
      inFlightLoadMoreKeyRef.current = null;
    };
  }, [
    deferredQuery,
    exactMatch,
    hasGreek,
    hasInflections,
    hasRelatedEntries,
    initialSearchStateReady,
    resultsKey,
    retryNonce,
    searchPath,
    selectedDialect,
    selectedEtymology,
    selectedPartOfSpeech,
  ]);

  const loadMoreResults = useCallback(() => {
    if (
      !initialSearchStateReady ||
      loading ||
      loadingMore ||
      !hasMoreResults ||
      inFlightLoadMoreKeyRef.current !== null
    ) {
      return;
    }

    const requestKey = resultsKey;
    const offset = filteredResults.length;
    const pageLockKey = `${requestKey}\u0000${offset}`;
    const controller = new AbortController();
    inFlightLoadMoreKeyRef.current = pageLockKey;
    loadMoreAbortRef.current = controller;
    setFetchError(null);
    setLoadingMore(true);

    async function loadNextPage() {
      try {
        const response = await fetch(
          buildDictionarySearchUrl(searchPath, {
            exactMatch,
            hasGreek,
            hasInflections,
            hasRelatedEntries,
            limit: DEFAULT_DICTIONARY_SEARCH_PAGE_SIZE,
            offset,
            query: deferredQuery,
            selectedDialect,
            selectedEtymology,
            selectedPartOfSpeech,
          }),
          { signal: controller.signal },
        );

        if (!response.ok) {
          throw new Error("Dictionary search page is unavailable");
        }

        const page = (await response.json()) as DictionarySearchPage;
        if (
          controller.signal.aborted ||
          activeSearchKeyRef.current !== requestKey ||
          inFlightLoadMoreKeyRef.current !== pageLockKey
        ) {
          return;
        }

        setDictionaryLength(page.totalEntries);
        setFetchError(null);
        setFilteredResults((previousResults) =>
          activeSearchKeyRef.current === requestKey
            ? appendUniqueDictionaryEntries(previousResults, page.entries)
            : previousResults,
        );
        setHasMoreResults(page.hasMore);
        setTotalMatches(page.totalMatches);
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }

        console.warn("Dictionary results could not be extended.", error);
        if (activeSearchKeyRef.current === requestKey) {
          setFetchError("more");
        }
      } finally {
        if (inFlightLoadMoreKeyRef.current === pageLockKey) {
          inFlightLoadMoreKeyRef.current = null;
          loadMoreAbortRef.current = null;
          if (activeSearchKeyRef.current === requestKey) {
            setLoadingMore(false);
          }
        }
      }
    }

    void loadNextPage();
  }, [
    deferredQuery,
    exactMatch,
    filteredResults.length,
    hasGreek,
    hasInflections,
    hasMoreResults,
    hasRelatedEntries,
    initialSearchStateReady,
    loading,
    loadingMore,
    resultsKey,
    searchPath,
    selectedDialect,
    selectedEtymology,
    selectedPartOfSpeech,
  ]);

  const retrySearch = useCallback(() => {
    setFetchError(null);
    setRetryNonce((current) => current + 1);
  }, []);

  const handleKeyboardAppend = useCallback(
    (char: string) => {
      const nextComposition = applyCompositionEvent(
        createVirtualKeyCompositionEvent(char),
      );
      dispatchFilter({
        query: nextComposition.text,
        type: "QUERY_CHANGED",
      });
      restoreInputSelection(nextComposition.selection.end);
    },
    [applyCompositionEvent, restoreInputSelection],
  );

  const handleKeyboardBackspace = useCallback(() => {
    const nextComposition = applyCompositionEvent({
      type: "VIRTUAL_BACKSPACE",
    });
    dispatchFilter({
      query: nextComposition.text,
      type: "QUERY_CHANGED",
    });
    restoreInputSelection(nextComposition.selection.start);
  }, [applyCompositionEvent, restoreInputSelection]);

  const setSelectedDialect = useCallback(
    (value: DialectFilter) => {
      dispatchFilter({ dialect: value, type: "DIALECT_SELECTED" });

      if (!preferenceUserId) {
        return;
      }

      const supabase = createClient();
      if (!supabase) {
        return;
      }

      void supabase
        .from("profiles")
        .update({ preferred_dictionary_dialect: value })
        .eq("id", preferenceUserId);
    },
    [preferenceUserId],
  );

  const setSelectedPartOfSpeech = useCallback(
    (partOfSpeech: DictionaryPartOfSpeechFilter) => {
      dispatchFilter({ partOfSpeech, type: "PART_OF_SPEECH_CHANGED" });
    },
    [],
  );

  const setSelectedEtymology = useCallback(
    (etymology: DictionaryEtymologyFilter) => {
      dispatchFilter({ etymology, type: "ETYMOLOGY_CHANGED" });
    },
    [],
  );

  const setExactMatch = useCallback((nextExactMatch: boolean) => {
    dispatchFilter({ exactMatch: nextExactMatch, type: "EXACT_MATCH_CHANGED" });
  }, []);

  const setHasGreek = useCallback((nextHasGreek: boolean) => {
    dispatchFilter({ hasGreek: nextHasGreek, type: "HAS_GREEK_CHANGED" });
  }, []);

  const setHasInflections = useCallback((nextHasInflections: boolean) => {
    dispatchFilter({
      hasInflections: nextHasInflections,
      type: "HAS_INFLECTIONS_CHANGED",
    });
  }, []);

  const setHasRelatedEntries = useCallback((nextHasRelatedEntries: boolean) => {
    dispatchFilter({
      hasRelatedEntries: nextHasRelatedEntries,
      type: "HAS_RELATED_ENTRIES_CHANGED",
    });
  }, []);

  const clearFilters = useCallback(() => {
    dispatchFilter({ type: "FILTERS_CLEARED" });
  }, []);

  return {
    clearFilters,
    dictionaryLength,
    exactMatch,
    fetchError,
    filteredResults,
    handleKeyboardAppend,
    handleKeyboardBackspace,
    handleSelectionChange,
    hasGreek,
    hasInflections,
    hasMoreResults,
    hasRelatedEntries,
    isKeyboardOpen,
    loadMoreResults,
    loading,
    loadingMore,
    query,
    resultsKey,
    retrySearch,
    searchInputRef,
    selectedDialect,
    selectedEtymology,
    selectedPartOfSpeech,
    setExactMatch,
    setHasGreek,
    setHasInflections,
    setHasRelatedEntries,
    setKeyboardOpen,
    setQuery,
    setSelectedDialect,
    setSelectedEtymology,
    setSelectedPartOfSpeech,
    totalMatches,
    visibleQuery: deferredQuery,
  };
}
