import {
  DEFAULT_DICTIONARY_DIALECT_FILTER,
  DEFAULT_DICTIONARY_ETYMOLOGY_FILTER,
  DEFAULT_PART_OF_SPEECH_FILTER,
  isDialectFilter,
  isDictionaryEtymologyFilter,
  isDictionaryPartOfSpeechFilter,
  type DialectFilter,
  type DictionaryEtymologyFilter,
  type DictionaryPartOfSpeechFilter,
} from "@/features/dictionary/config";
import type { DictionaryClientEntry } from "@/features/dictionary/types";

type DialectFilterSource = "default" | "url" | "profile" | "user";

type DictionarySearchFilterState = {
  dialectSource: DialectFilterSource;
  exactMatch: boolean;
  hasGreek: boolean;
  hasInflections: boolean;
  hasRelatedEntries: boolean;
  hydrated: boolean;
  profileDialect: DialectFilter | null;
  query: string;
  selectedDialect: DialectFilter;
  selectedEtymology: DictionaryEtymologyFilter;
  selectedPartOfSpeech: DictionaryPartOfSpeechFilter;
};

type DictionarySearchFilterEvent =
  | { search: string; type: "URL_HYDRATED" }
  | { preferredDialect: DialectFilter | null; type: "PROFILE_DIALECT_LOADED" }
  | { query: string; type: "QUERY_CHANGED" }
  | { dialect: DialectFilter; type: "DIALECT_SELECTED" }
  | {
      partOfSpeech: DictionaryPartOfSpeechFilter;
      type: "PART_OF_SPEECH_CHANGED";
    }
  | { etymology: DictionaryEtymologyFilter; type: "ETYMOLOGY_CHANGED" }
  | { exactMatch: boolean; type: "EXACT_MATCH_CHANGED" }
  | { hasGreek: boolean; type: "HAS_GREEK_CHANGED" }
  | { hasInflections: boolean; type: "HAS_INFLECTIONS_CHANGED" }
  | { hasRelatedEntries: boolean; type: "HAS_RELATED_ENTRIES_CHANGED" }
  | { type: "FILTERS_CLEARED" };

function lockDefaultDialectSource(
  source: DialectFilterSource,
): DialectFilterSource {
  return source === "default" ? "user" : source;
}

export function createInitialDictionarySearchFilterState(): DictionarySearchFilterState {
  return {
    dialectSource: "default",
    exactMatch: false,
    hasGreek: false,
    hasInflections: false,
    hasRelatedEntries: false,
    hydrated: false,
    profileDialect: null,
    query: "",
    selectedDialect: DEFAULT_DICTIONARY_DIALECT_FILTER,
    selectedEtymology: DEFAULT_DICTIONARY_ETYMOLOGY_FILTER,
    selectedPartOfSpeech: DEFAULT_PART_OF_SPEECH_FILTER,
  };
}

export function parseDictionaryUrlSearchParams(
  search: string | URLSearchParams,
) {
  const searchParams =
    typeof search === "string" ? new URLSearchParams(search) : search;
  const query = searchParams.get("q")?.trim() ?? "";
  const rawDialect = searchParams.get("dialect");
  const rawEtymology = searchParams.get("etymology");
  const rawPartOfSpeech = searchParams.get("partOfSpeech");
  const exactMatch = searchParams.get("exact") === "true";
  const hasGreek = searchParams.get("hasGreek") === "true";
  const hasInflections = searchParams.get("hasInflections") === "true";
  const hasRelatedEntries = searchParams.get("hasRelatedEntries") === "true";

  const validatedDialect =
    rawDialect && isDialectFilter(rawDialect) ? rawDialect : null;
  const validatedEtymology =
    rawEtymology && isDictionaryEtymologyFilter(rawEtymology)
      ? rawEtymology
      : null;
  const validatedPartOfSpeech =
    rawPartOfSpeech && isDictionaryPartOfSpeechFilter(rawPartOfSpeech)
      ? rawPartOfSpeech
      : null;

  const hasUrlSearchState =
    query.length > 0 ||
    validatedDialect !== null ||
    validatedEtymology !== null ||
    validatedPartOfSpeech !== null ||
    exactMatch ||
    hasGreek ||
    hasInflections ||
    hasRelatedEntries;

  return {
    exactMatch,
    hasGreek,
    hasInflections,
    hasRelatedEntries,
    hasUrlSearchState,
    query,
    selectedDialect: validatedDialect,
    selectedEtymology:
      validatedEtymology ?? DEFAULT_DICTIONARY_ETYMOLOGY_FILTER,
    selectedPartOfSpeech:
      validatedPartOfSpeech ?? DEFAULT_PART_OF_SPEECH_FILTER,
  };
}

export function serializeDictionaryUrlSearchParams(
  currentSearch: string,
  state: Pick<
    DictionarySearchFilterState,
    | "exactMatch"
    | "hasGreek"
    | "hasInflections"
    | "hasRelatedEntries"
    | "selectedDialect"
    | "selectedEtymology"
    | "selectedPartOfSpeech"
  > & { query: string },
): string {
  const params = new URLSearchParams(currentSearch);
  const trimmedQuery = state.query.trim();

  if (trimmedQuery.length > 0) {
    params.set("q", trimmedQuery);
  } else {
    params.delete("q");
  }

  if (
    state.selectedDialect !== DEFAULT_DICTIONARY_DIALECT_FILTER ||
    trimmedQuery.length > 0
  ) {
    params.set("dialect", state.selectedDialect);
  } else {
    params.delete("dialect");
  }

  if (state.selectedPartOfSpeech !== DEFAULT_PART_OF_SPEECH_FILTER) {
    params.set("partOfSpeech", state.selectedPartOfSpeech);
  } else {
    params.delete("partOfSpeech");
  }

  if (state.selectedEtymology !== DEFAULT_DICTIONARY_ETYMOLOGY_FILTER) {
    params.set("etymology", state.selectedEtymology);
  } else {
    params.delete("etymology");
  }

  if (state.exactMatch) {
    params.set("exact", "true");
  } else {
    params.delete("exact");
  }

  if (state.hasGreek) {
    params.set("hasGreek", "true");
  } else {
    params.delete("hasGreek");
  }

  if (state.hasInflections) {
    params.set("hasInflections", "true");
  } else {
    params.delete("hasInflections");
  }

  if (state.hasRelatedEntries) {
    params.set("hasRelatedEntries", "true");
  } else {
    params.delete("hasRelatedEntries");
  }

  return params.toString();
}

export function reduceDictionarySearchFilterState(
  state: DictionarySearchFilterState,
  event: DictionarySearchFilterEvent,
): DictionarySearchFilterState {
  switch (event.type) {
    case "URL_HYDRATED": {
      const parsed = parseDictionaryUrlSearchParams(event.search);

      if (!parsed.hasUrlSearchState) {
        return {
          ...state,
          dialectSource: state.profileDialect ? "profile" : "default",
          exactMatch: false,
          hasGreek: false,
          hasInflections: false,
          hasRelatedEntries: false,
          hydrated: true,
          query: "",
          selectedDialect:
            state.profileDialect ?? DEFAULT_DICTIONARY_DIALECT_FILTER,
          selectedEtymology: DEFAULT_DICTIONARY_ETYMOLOGY_FILTER,
          selectedPartOfSpeech: DEFAULT_PART_OF_SPEECH_FILTER,
        };
      }

      return {
        ...state,
        dialectSource: "url",
        exactMatch: parsed.exactMatch,
        hasGreek: parsed.hasGreek,
        hasInflections: parsed.hasInflections,
        hasRelatedEntries: parsed.hasRelatedEntries,
        hydrated: true,
        query: parsed.query,
        selectedDialect:
          parsed.selectedDialect ??
          (parsed.query.length > 0 ? "ALL" : DEFAULT_DICTIONARY_DIALECT_FILTER),
        selectedEtymology: parsed.selectedEtymology,
        selectedPartOfSpeech: parsed.selectedPartOfSpeech,
      };
    }

    case "PROFILE_DIALECT_LOADED": {
      if (!event.preferredDialect || state.dialectSource !== "default") {
        return {
          ...state,
          profileDialect: event.preferredDialect,
        };
      }

      return {
        ...state,
        dialectSource: "profile",
        profileDialect: event.preferredDialect,
        selectedDialect: event.preferredDialect,
      };
    }

    case "QUERY_CHANGED":
      return {
        ...state,
        dialectSource: lockDefaultDialectSource(state.dialectSource),
        query: event.query,
      };

    case "DIALECT_SELECTED":
      return {
        ...state,
        dialectSource: "user",
        selectedDialect: event.dialect,
      };

    case "PART_OF_SPEECH_CHANGED":
      return {
        ...state,
        dialectSource: lockDefaultDialectSource(state.dialectSource),
        selectedPartOfSpeech: event.partOfSpeech,
      };

    case "ETYMOLOGY_CHANGED":
      return {
        ...state,
        dialectSource: lockDefaultDialectSource(state.dialectSource),
        selectedEtymology: event.etymology,
      };

    case "EXACT_MATCH_CHANGED":
      return {
        ...state,
        dialectSource: lockDefaultDialectSource(state.dialectSource),
        exactMatch: event.exactMatch,
      };

    case "HAS_GREEK_CHANGED":
      return {
        ...state,
        dialectSource: lockDefaultDialectSource(state.dialectSource),
        hasGreek: event.hasGreek,
      };

    case "HAS_INFLECTIONS_CHANGED":
      return {
        ...state,
        dialectSource: lockDefaultDialectSource(state.dialectSource),
        hasInflections: event.hasInflections,
      };

    case "HAS_RELATED_ENTRIES_CHANGED":
      return {
        ...state,
        dialectSource: lockDefaultDialectSource(state.dialectSource),
        hasRelatedEntries: event.hasRelatedEntries,
      };

    case "FILTERS_CLEARED":
      return {
        ...state,
        dialectSource: "user",
        exactMatch: false,
        hasGreek: false,
        hasInflections: false,
        hasRelatedEntries: false,
        selectedDialect: "ALL",
        selectedEtymology: DEFAULT_DICTIONARY_ETYMOLOGY_FILTER,
        selectedPartOfSpeech: DEFAULT_PART_OF_SPEECH_FILTER,
      };
  }
}

export function shouldLoadDictionaryProfileDialect(
  previousLoadedUserId: string | null,
  nextUserId: string | null,
): boolean {
  return Boolean(nextUserId && nextUserId !== previousLoadedUserId);
}

export function appendUniqueDictionaryEntries(
  existing: readonly DictionaryClientEntry[],
  incoming: readonly DictionaryClientEntry[],
): DictionaryClientEntry[] {
  if (incoming.length === 0) {
    return [...existing];
  }

  const seenIds = new Set(existing.map((entry) => String(entry.id)));
  const merged = [...existing];

  for (const entry of incoming) {
    const key = String(entry.id);
    if (!seenIds.has(key)) {
      seenIds.add(key);
      merged.push(entry);
    }
  }

  return merged;
}
