import {
  buildPublicationSearchText,
  getPublicationKind,
  sortPublicationsForCatalog,
  type LanguageBadge,
  type Publication,
  type PublicationKind,
  type PublicationSortOrder,
  type PublicationStatus,
} from "@/features/publications/lib/publications";
import type { Language } from "@/types/i18n";

export type PublicationKindFilter = "ALL" | PublicationKind;
export type PublicationLanguageFilter = "ALL" | LanguageBadge;
export type PublicationStatusFilter = "ALL" | PublicationStatus;

export interface PublicationsCatalogFilterState {
  query: string;
  selectedKind: PublicationKindFilter;
  selectedLanguage: PublicationLanguageFilter;
  selectedSort: PublicationSortOrder;
  selectedStatus: PublicationStatusFilter;
}

export const DEFAULT_PUBLICATIONS_CATALOG_STATE: PublicationsCatalogFilterState =
  {
    query: "",
    selectedKind: "ALL",
    selectedLanguage: "ALL",
    selectedSort: "popular",
    selectedStatus: "ALL",
  };

const VALID_KINDS = new Set<PublicationKindFilter>([
  "ALL",
  "book",
  "teaching-resource",
]);
const VALID_LANGUAGES = new Set<PublicationLanguageFilter>([
  "ALL",
  "COP",
  "NL",
  "EN",
]);
const VALID_STATUSES = new Set<PublicationStatusFilter>([
  "ALL",
  "published",
  "forthcoming",
]);
const VALID_SORTS = new Set<PublicationSortOrder>(["popular", "title"]);

function isPublicationKindFilter(
  value: string | null,
): value is PublicationKindFilter {
  return value !== null && VALID_KINDS.has(value as PublicationKindFilter);
}

function isPublicationLanguageFilter(
  value: string | null,
): value is PublicationLanguageFilter {
  return (
    value !== null && VALID_LANGUAGES.has(value as PublicationLanguageFilter)
  );
}

function isPublicationStatusFilter(
  value: string | null,
): value is PublicationStatusFilter {
  return value !== null && VALID_STATUSES.has(value as PublicationStatusFilter);
}

function isPublicationSortOrder(
  value: string | null,
): value is PublicationSortOrder {
  return value !== null && VALID_SORTS.has(value as PublicationSortOrder);
}

/**
 * Parses URL search parameters into a validated catalog filter state while
 * falling back cleanly to default values.
 */
export function parsePublicationsUrlSearchParams(
  search: string | URLSearchParams,
): PublicationsCatalogFilterState {
  const params =
    typeof search === "string" ? new URLSearchParams(search) : search;
  const query = params.get("q") ?? "";
  const rawKind = params.get("type");
  const rawLanguage = params.get("lang");
  const rawStatus = params.get("status");
  const rawSort = params.get("sort");

  return {
    query,
    selectedKind: isPublicationKindFilter(rawKind) ? rawKind : "ALL",
    selectedLanguage: isPublicationLanguageFilter(rawLanguage)
      ? rawLanguage
      : "ALL",
    selectedSort: isPublicationSortOrder(rawSort) ? rawSort : "popular",
    selectedStatus: isPublicationStatusFilter(rawStatus) ? rawStatus : "ALL",
  };
}

/**
 * Serializes catalog filter state into a query string, omitting default values
 * so canonical catalog URLs stay clean.
 */
export function serializePublicationsUrlSearchParams(
  currentSearch: string,
  state: PublicationsCatalogFilterState,
): string {
  const params = new URLSearchParams(currentSearch);
  const trimmedQuery = state.query.trim();

  if (trimmedQuery.length > 0) {
    params.set("q", trimmedQuery);
  } else {
    params.delete("q");
  }

  if (state.selectedKind !== "ALL") {
    params.set("type", state.selectedKind);
  } else {
    params.delete("type");
  }

  if (state.selectedLanguage !== "ALL") {
    params.set("lang", state.selectedLanguage);
  } else {
    params.delete("lang");
  }

  if (state.selectedStatus !== "ALL") {
    params.set("status", state.selectedStatus);
  } else {
    params.delete("status");
  }

  if (state.selectedSort !== "popular") {
    params.set("sort", state.selectedSort);
  } else {
    params.delete("sort");
  }

  return params.toString();
}

function matchesPublicationQuery(
  publication: Publication,
  normalizedQuery: string,
  locale: Language,
) {
  if (normalizedQuery.length === 0) {
    return true;
  }

  return buildPublicationSearchText(publication, locale).includes(
    normalizedQuery,
  );
}

/**
 * Filters and sorts publications according to the active catalog state.
 */
export function filterAndSortPublications(
  catalog: readonly Publication[],
  state: Omit<PublicationsCatalogFilterState, "selectedKind"> & {
    selectedKind?: PublicationKindFilter;
  },
  locale: Language,
): Publication[] {
  const normalizedQuery = state.query.trim().toLocaleLowerCase(locale);
  const selectedKind = state.selectedKind ?? "ALL";

  return sortPublicationsForCatalog(
    catalog.filter((publication) => {
      if (
        selectedKind !== "ALL" &&
        getPublicationKind(publication) !== selectedKind
      ) {
        return false;
      }

      if (
        state.selectedLanguage !== "ALL" &&
        publication.lang !== state.selectedLanguage
      ) {
        return false;
      }

      if (
        state.selectedStatus !== "ALL" &&
        publication.status !== state.selectedStatus
      ) {
        return false;
      }

      return matchesPublicationQuery(publication, normalizedQuery, locale);
    }),
    locale,
    state.selectedSort,
  );
}

/**
 * Computes live facet counts for type, status, and language controls against
 * the current search query and complementary filter dimensions.
 */
export function computePublicationsFacetCounts(
  catalog: readonly Publication[],
  state: Pick<
    PublicationsCatalogFilterState,
    "query" | "selectedLanguage" | "selectedStatus"
  > & {
    selectedKind?: PublicationKindFilter;
  },
  locale: Language,
) {
  const normalizedQuery = state.query.trim().toLocaleLowerCase(locale);
  const selectedKind = state.selectedKind ?? "ALL";
  const queryMatches = catalog.filter((publication) =>
    matchesPublicationQuery(publication, normalizedQuery, locale),
  );

  const kindPool = queryMatches.filter(
    (publication) =>
      (state.selectedLanguage === "ALL" ||
        publication.lang === state.selectedLanguage) &&
      (state.selectedStatus === "ALL" ||
        publication.status === state.selectedStatus),
  );
  const statusPool = queryMatches.filter(
    (publication) =>
      (selectedKind === "ALL" ||
        getPublicationKind(publication) === selectedKind) &&
      (state.selectedLanguage === "ALL" ||
        publication.lang === state.selectedLanguage),
  );
  const languagePool = queryMatches.filter(
    (publication) =>
      (selectedKind === "ALL" ||
        getPublicationKind(publication) === selectedKind) &&
      (state.selectedStatus === "ALL" ||
        publication.status === state.selectedStatus),
  );

  const kindCounts: Record<PublicationKindFilter, number> = {
    ALL: kindPool.length,
    book: 0,
    "teaching-resource": 0,
  };
  for (const publication of kindPool) {
    kindCounts[getPublicationKind(publication)] += 1;
  }

  const statusCounts: Record<PublicationStatusFilter, number> = {
    ALL: statusPool.length,
    forthcoming: 0,
    published: 0,
  };
  for (const publication of statusPool) {
    statusCounts[publication.status] += 1;
  }

  const languageCounts: Record<PublicationLanguageFilter, number> = {
    ALL: languagePool.length,
    COP: 0,
    EN: 0,
    NL: 0,
  };
  for (const publication of languagePool) {
    languageCounts[publication.lang] += 1;
  }

  return {
    kindCounts,
    languageCounts,
    statusCounts,
  };
}
