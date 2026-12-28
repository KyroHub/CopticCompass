"use client";

import {
  ArrowRight,
  BookOpen,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { AppPageIntro } from "@/components/AppPageIntro";
import { Badge } from "@/components/Badge";
import {
  Button,
  buttonClassName,
  iconButtonClassName,
} from "@/components/Button";
import { EmptyState } from "@/components/EmptyState";
import { useLanguage } from "@/components/LanguageProvider";
import { PageShell, pageShellAccents } from "@/components/PageShell";
import { SegmentedControl } from "@/components/SegmentedControl";
import { surfacePanelClassName } from "@/components/SurfacePanel";
import { PublicationDualScriptText } from "@/features/publications/components/PublicationDualScriptText";
import {
  getLocalizedPublicationText,
  getPublicationBindingLabel,
  getPublicationBindings,
  getPublicationImage,
  getPublicationKind,
  getPublicationKindLabel,
  getPublicationPath,
  getPublicationPrimaryAttribution,
  getPublicationVolumeLabel,
  getPublicationYear,
  publications,
  type Publication,
  type PublicationSortOrder,
} from "@/features/publications/lib/publications";
import {
  computePublicationsFacetCounts,
  DEFAULT_PUBLICATIONS_CATALOG_STATE,
  filterAndSortPublications,
  parsePublicationsUrlSearchParams,
  serializePublicationsUrlSearchParams,
  type PublicationKindFilter,
  type PublicationLanguageFilter,
  type PublicationsCatalogFilterState,
  type PublicationStatusFilter,
} from "@/features/publications/lib/publicationsCatalogState";
import { cx } from "@/lib/classes";
import { appendSearchAndHash, getLocalizedHomePath } from "@/lib/locale";
import type { Language } from "@/types/i18n";

const kindFilterOptions: PublicationKindFilter[] = [
  "ALL",
  "book",
  "teaching-resource",
];
const languageFilterOptions: PublicationLanguageFilter[] = [
  "ALL",
  "COP",
  "NL",
  "EN",
];
const statusFilterOptions: PublicationStatusFilter[] = [
  "ALL",
  "published",
  "forthcoming",
];
const sortOrderOptions: PublicationSortOrder[] = ["popular", "title"];

function PublicationsSearchBar({
  clearLabel,
  onQueryChange,
  placeholder,
  query,
  trailingControls,
}: {
  clearLabel: string;
  onQueryChange: (value: string) => void;
  placeholder: string;
  query: string;
  trailingControls?: ReactNode;
}) {
  return (
    <div
      className={surfacePanelClassName({
        className: "group relative z-30 backdrop-blur-xl",
      })}
    >
      <div className="relative flex items-center">
        <div className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-muted transition-colors group-focus-within:text-accent-strong sm:left-5 dark:group-focus-within:text-accent">
          <Search className="h-5 w-5" aria-hidden="true" />
        </div>

        <input
          type="search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          enterKeyHint="search"
          className={cx(
            "w-full rounded-lg bg-transparent p-4 pl-12 text-base text-ink transition-all placeholder:text-sm placeholder:text-muted/65 focus:outline-none focus:ring-2 focus:ring-accent/30 sm:p-5 sm:pl-14 sm:text-lg sm:placeholder:text-lg",
            query ? "pr-24 sm:pr-28" : "pr-14 sm:pr-16",
          )}
        />

        <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1 sm:right-3">
          {query ? (
            <button
              type="button"
              aria-label={clearLabel}
              onClick={() => onQueryChange("")}
              className={iconButtonClassName({
                className:
                  "h-9 w-9 border-transparent text-muted hover:text-ink sm:h-10 sm:w-10",
              })}
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          ) : null}
          {trailingControls}
        </div>
      </div>
    </div>
  );
}

type TileCoverBadge = {
  className: string;
  label: string;
  tone: "coptic" | "danger" | "neutral";
};

function TileInner({
  pub,
  contributorLabel,
  contributorName,
  coverBadge,
  language,
  metadataLine,
  placeholderLabel,
  priority = false,
  viewDetailsLabel,
}: {
  pub: Publication;
  contributorLabel?: string;
  contributorName?: string;
  coverBadge?: TileCoverBadge;
  language: Language;
  metadataLine?: string;
  placeholderLabel: string;
  priority?: boolean;
  viewDetailsLabel: string;
}) {
  const coverImage = getPublicationImage(pub, "front-cover");

  return (
    <>
      <div className="relative mb-4 aspect-[3/4.2] w-full overflow-hidden rounded-lg border border-line/80 bg-paper shadow-sm">
        {coverBadge ? (
          <div className="pointer-events-none absolute left-2.5 top-2.5 z-20">
            <Badge
              tone={coverBadge.tone}
              size="xs"
              className={coverBadge.className}
            >
              {coverBadge.label}
            </Badge>
          </div>
        ) : null}

        {coverImage ? (
          <Image
            src={coverImage.src}
            alt={getLocalizedPublicationText(
              coverImage.alt,
              language,
              pub.lang,
            )}
            fill
            priority={priority}
            sizes="(min-width: 1024px) 268px, (min-width: 640px) calc((100vw - 6rem) / 2), calc(100vw - 3rem)"
            className="object-contain object-center p-2.5 transition-transform duration-300 group-hover:scale-[1.015]"
          />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-elevated p-6 text-center">
            <BookOpen className="h-7 w-7 text-muted/55" aria-hidden="true" />
            <p className="max-w-44 text-xs font-semibold leading-5 text-muted">
              {placeholderLabel}
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col">
        <div className="space-y-1.5">
          <h2 className="z-10 line-clamp-3 text-lg font-bold leading-snug text-ink transition-colors group-hover:text-accent-strong dark:group-hover:text-accent">
            <PublicationDualScriptText text={pub.title} />
          </h2>

          {pub.subtitle ? (
            <p className="z-10 line-clamp-2 text-xs font-medium leading-relaxed text-muted sm:text-[13px]">
              <PublicationDualScriptText text={pub.subtitle} />
            </p>
          ) : null}
        </div>

        {contributorName ? (
          <p className="z-10 mt-2.5 line-clamp-2 text-sm font-medium leading-5 text-ink">
            {contributorLabel ? (
              <span className="text-muted">{contributorLabel} · </span>
            ) : null}
            {contributorName}
          </p>
        ) : null}

        {metadataLine ? (
          <p className="z-10 mt-1.5 text-xs font-medium uppercase leading-4 tracking-[0.08em] text-muted">
            {metadataLine}
          </p>
        ) : null}

        <p className="z-10 mt-auto flex items-center pt-5 text-sm font-semibold text-accent-strong dark:text-accent">
          {viewDetailsLabel}
          <ArrowRight className="ml-1 h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5" />
        </p>
      </div>
    </>
  );
}

function PublicationTile({
  pub,
  priority = false,
  viewDetailsLabel,
}: {
  pub: Publication;
  priority?: boolean;
  viewDetailsLabel: string;
}) {
  const { language, t } = useLanguage();
  const baseClass = surfacePanelClassName({
    rounded: "lg",
    interactive: true,
    className:
      "group relative flex flex-col justify-between overflow-hidden p-5 md:p-6",
  });
  let coverBadge: TileCoverBadge | undefined;
  if (pub.status === "forthcoming") {
    coverBadge = {
      className: "bg-surface/90 shadow-xs backdrop-blur-sm",
      label: t("publications.status.forthcoming"),
      tone: "neutral",
    };
  } else if (pub.availabilityNotice?.tag === "blocked") {
    coverBadge = {
      className: "border-danger/30 bg-surface/95 shadow-xs backdrop-blur-sm",
      label: t("publications.status.blocked"),
      tone: "danger",
    };
  } else if (pub.openAccess) {
    coverBadge = {
      className: "border-coptic/30 bg-surface/95 shadow-xs backdrop-blur-sm",
      label: t("publications.tag.openAccess"),
      tone: "coptic",
    };
  }
  const primaryAttribution = getPublicationPrimaryAttribution(pub, language);
  const kind = getPublicationKind(pub);
  const nonBookKindLabel =
    kind !== "book" ? getPublicationKindLabel(kind, language) : null;
  const volumeLabel = getPublicationVolumeLabel(pub, language);
  const publicationYear = getPublicationYear(pub);
  const bindingLabels = getPublicationBindings(pub).map((binding) =>
    getPublicationBindingLabel(binding, language),
  );
  const metadataLine = [
    nonBookKindLabel,
    volumeLabel,
    publicationYear,
    ...bindingLabels,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Link
      href={getPublicationPath(pub.id, language)}
      prefetch={false}
      id={pub.id}
      className={`${baseClass} app-anchor-section scroll-mt-28 cursor-pointer`}
    >
      <TileInner
        pub={pub}
        contributorLabel={primaryAttribution?.label}
        contributorName={primaryAttribution?.names}
        coverBadge={coverBadge}
        language={language}
        metadataLine={metadataLine || undefined}
        placeholderLabel={t("publications.coverPlaceholder")}
        priority={priority}
        viewDetailsLabel={viewDetailsLabel}
      />
    </Link>
  );
}

export default function PublicationsPageClient() {
  const { language, t } = useLanguage();
  const controlsPanelId = useId();
  const [catalogState, setCatalogState] =
    useState<PublicationsCatalogFilterState>(
      DEFAULT_PUBLICATIONS_CATALOG_STATE,
    );
  const [isControlsOpen, setIsControlsOpen] = useState(false);
  const isHydratedRef = useRef(false);

  useEffect(() => {
    const syncFromLocation = () => {
      setCatalogState(parsePublicationsUrlSearchParams(window.location.search));
    };

    syncFromLocation();
    isHydratedRef.current = true;

    window.addEventListener("popstate", syncFromLocation);
    return () => {
      window.removeEventListener("popstate", syncFromLocation);
    };
  }, []);

  useEffect(() => {
    if (!isHydratedRef.current) {
      return;
    }

    const nextSearch = serializePublicationsUrlSearchParams(
      window.location.search,
      catalogState,
    );
    const currentSearch = window.location.search.replace(/^\?/, "");
    if (nextSearch === currentSearch) {
      return;
    }

    const nextUrl = appendSearchAndHash(
      window.location.pathname,
      nextSearch,
      window.location.hash,
    );
    window.history.replaceState(window.history.state, "", nextUrl);
  }, [catalogState]);

  const {
    query,
    selectedKind,
    selectedLanguage,
    selectedSort,
    selectedStatus,
  } = catalogState;
  const deferredQuery = useDeferredValue(query);

  const setQuery = useCallback((value: string) => {
    setCatalogState((current) => ({ ...current, query: value }));
  }, []);
  const setSelectedSort = useCallback((value: PublicationSortOrder) => {
    setCatalogState((current) => ({ ...current, selectedSort: value }));
  }, []);
  const setSelectedKind = useCallback((value: PublicationKindFilter) => {
    setCatalogState((current) => ({ ...current, selectedKind: value }));
  }, []);
  const setSelectedLanguage = useCallback(
    (value: PublicationLanguageFilter) => {
      setCatalogState((current) => ({ ...current, selectedLanguage: value }));
    },
    [],
  );
  const setSelectedStatus = useCallback((value: PublicationStatusFilter) => {
    setCatalogState((current) => ({ ...current, selectedStatus: value }));
  }, []);
  const resetFiltersOnly = useCallback(() => {
    setCatalogState((current) => ({
      ...current,
      selectedKind: "ALL",
      selectedLanguage: "ALL",
      selectedSort: "popular",
      selectedStatus: "ALL",
    }));
  }, []);
  const resetAllControls = useCallback(() => {
    setCatalogState(DEFAULT_PUBLICATIONS_CATALOG_STATE);
  }, []);

  const narrowingFilterCount = [
    selectedKind !== "ALL",
    selectedLanguage !== "ALL",
    selectedStatus !== "ALL",
  ].filter(Boolean).length;
  const hasNonDefaultSort = selectedSort !== "popular";
  const hasQuery = query.trim().length > 0;
  const hasAnyActiveRefinement =
    narrowingFilterCount > 0 || hasNonDefaultSort || hasQuery;

  const { kindCounts, languageCounts, statusCounts } = useMemo(
    () =>
      computePublicationsFacetCounts(
        publications,
        {
          query: deferredQuery,
          selectedKind,
          selectedLanguage,
          selectedStatus,
        },
        language,
      ),
    [deferredQuery, language, selectedKind, selectedLanguage, selectedStatus],
  );

  const sortOptions = sortOrderOptions.map((sortOption) => ({
    label: t(`publications.sort.${sortOption}`),
    value: sortOption,
  }));
  const kindOptions = kindFilterOptions.map((kindOption) => ({
    count: kindCounts[kindOption],
    label:
      kindOption === "ALL"
        ? t("publications.type.all")
        : t(`publications.type.${kindOption}`),
    value: kindOption,
  }));
  const statusOptions = statusFilterOptions.map((status) => ({
    count: statusCounts[status],
    label:
      status === "ALL"
        ? t("publications.status.all")
        : t(`publications.status.${status}`),
    value: status,
  }));
  const languageOptions = languageFilterOptions.map((languageOption) => ({
    count: languageCounts[languageOption],
    label:
      languageOption === "ALL"
        ? t("publications.language.all")
        : t(`publications.language.${languageOption}`),
    shortLabel: languageOption === "ALL" ? undefined : languageOption,
    value: languageOption,
  }));

  const filteredPublications = useMemo(
    () =>
      filterAndSortPublications(
        publications,
        {
          query: deferredQuery,
          selectedKind,
          selectedLanguage,
          selectedSort,
          selectedStatus,
        },
        language,
      ),
    [
      deferredQuery,
      language,
      selectedKind,
      selectedLanguage,
      selectedSort,
      selectedStatus,
    ],
  );

  const activeChips: Array<{
    key: string;
    label: string;
    onRemove: () => void;
  }> = [];
  if (selectedKind !== "ALL") {
    activeChips.push({
      key: `type-${selectedKind}`,
      label: `${t("publications.type")}: ${t(`publications.type.${selectedKind}`)}`,
      onRemove: () => setSelectedKind("ALL"),
    });
  }
  if (selectedStatus !== "ALL") {
    activeChips.push({
      key: `status-${selectedStatus}`,
      label: `${t("publications.status")}: ${t(`publications.status.${selectedStatus}`)}`,
      onRemove: () => setSelectedStatus("ALL"),
    });
  }
  if (selectedLanguage !== "ALL") {
    activeChips.push({
      key: `lang-${selectedLanguage}`,
      label: `${t("publications.language")}: ${t(`publications.language.${selectedLanguage}`)}`,
      onRemove: () => setSelectedLanguage("ALL"),
    });
  }
  if (hasNonDefaultSort) {
    activeChips.push({
      key: `sort-${selectedSort}`,
      label: `${t("publications.sort")}: ${t(`publications.sort.${selectedSort}`)}`,
      onRemove: () => setSelectedSort("popular"),
    });
  }

  return (
    <PageShell
      className="app-page-shell"
      contentClassName="app-page-content"
      width="standard"
      accents={[
        pageShellAccents.heroGoldBand,
        pageShellAccents.topRightCopticWashInset,
      ]}
    >
      <AppPageIntro
        spacing="compact"
        breadcrumbs={[
          { label: t("nav.home"), href: getLocalizedHomePath(language) },
          { label: t("nav.publications") },
        ]}
        title={t("nav.publications")}
      />

      <div className="space-y-6 md:space-y-8">
        <div className="app-sticky-panel relative isolate flex flex-col gap-3">
          <PublicationsSearchBar
            clearLabel={t("publications.clearSearch")}
            onQueryChange={setQuery}
            placeholder={t("publications.searchPlaceholder")}
            query={query}
            trailingControls={
              <button
                type="button"
                onClick={() => setIsControlsOpen((current) => !current)}
                aria-controls={controlsPanelId}
                aria-expanded={isControlsOpen}
                aria-label={t("publications.filterToggle")}
                title={t("publications.filterToggle")}
                className={iconButtonClassName({
                  className: cx(
                    "relative h-9 w-9 border-transparent sm:h-10 sm:w-10",
                    isControlsOpen &&
                      "border-accent/40 bg-accent-soft text-accent-strong shadow-sm ring-2 ring-accent/20 hover:border-accent/50 hover:bg-accent-soft hover:text-accent-strong dark:text-accent",
                  ),
                })}
              >
                <SlidersHorizontal className="h-5 w-5" />
                {narrowingFilterCount > 0 ? (
                  <span className="absolute -right-1 -top-1 inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-ink px-1 text-[10px] font-bold leading-none text-paper ring-2 ring-surface dark:bg-elevated dark:text-ink dark:ring-surface">
                    {narrowingFilterCount}
                  </span>
                ) : null}
              </button>
            }
          />

          {isControlsOpen ? (
            <section
              id={controlsPanelId}
              className={surfacePanelClassName({
                variant: "elevated",
                shadow: "panel",
                className: "z-20 p-3 sm:p-4",
              })}
            >
              <div className="grid gap-4">
                <div className="flex min-w-0 items-center justify-between gap-3">
                  <p className="text-xs font-semibold uppercase tracking-widest text-muted">
                    {t("publications.filterToggle")}
                  </p>
                  {narrowingFilterCount > 0 || hasNonDefaultSort ? (
                    <button
                      type="button"
                      onClick={resetFiltersOnly}
                      className={buttonClassName({
                        className: "h-8 shrink-0 px-2.5 text-xs",
                        size: "sm",
                        variant: "ghost",
                      })}
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      {t("publications.clearFilters")}
                    </button>
                  ) : null}
                </div>

                <div className="flex flex-col gap-0">
                  <div className="grid gap-3 py-3.5 md:grid-cols-[8rem_minmax(0,1fr)] md:items-center">
                    <span className="flex items-center text-xs font-semibold uppercase tracking-widest text-muted md:h-11">
                      {t("publications.sort")}
                    </span>
                    <SegmentedControl
                      className="w-full min-w-0"
                      controlClassName="mt-0"
                      label={t("publications.sort")}
                      labelClassName="sr-only"
                      layout="wrap"
                      onChange={(value) =>
                        setSelectedSort(value as PublicationSortOrder)
                      }
                      options={sortOptions}
                      tone="brand"
                      value={selectedSort}
                      variant="flush"
                    />
                  </div>
                  <div className="grid gap-3 border-t border-line py-3.5 md:grid-cols-[8rem_minmax(0,1fr)] md:items-center">
                    <span className="flex items-center text-xs font-semibold uppercase tracking-widest text-muted md:h-11">
                      {t("publications.type")}
                    </span>
                    <SegmentedControl
                      className="w-full min-w-0"
                      controlClassName="mt-0"
                      label={t("publications.type")}
                      labelClassName="sr-only"
                      layout="wrap"
                      onChange={(value) =>
                        setSelectedKind(value as PublicationKindFilter)
                      }
                      options={kindOptions}
                      tone="brand"
                      value={selectedKind}
                      variant="flush"
                    />
                  </div>
                  <div className="grid gap-3 border-t border-line py-3.5 md:grid-cols-[8rem_minmax(0,1fr)] md:items-center">
                    <span className="flex items-center text-xs font-semibold uppercase tracking-widest text-muted md:h-11">
                      {t("publications.status")}
                    </span>
                    <SegmentedControl
                      className="w-full min-w-0"
                      controlClassName="mt-0"
                      label={t("publications.status")}
                      labelClassName="sr-only"
                      layout="wrap"
                      onChange={(value) =>
                        setSelectedStatus(value as PublicationStatusFilter)
                      }
                      options={statusOptions}
                      tone="brand"
                      value={selectedStatus}
                      variant="flush"
                    />
                  </div>
                  <div className="grid gap-3 border-t border-line py-3.5 md:grid-cols-[8rem_minmax(0,1fr)] md:items-center">
                    <span className="flex items-center text-xs font-semibold uppercase tracking-widest text-muted md:h-11">
                      {t("publications.language")}
                    </span>
                    <SegmentedControl
                      className="w-full min-w-0"
                      controlClassName="mt-0"
                      label={t("publications.language")}
                      labelClassName="sr-only"
                      layout="wrap"
                      onChange={(value) =>
                        setSelectedLanguage(value as PublicationLanguageFilter)
                      }
                      options={languageOptions}
                      tone="brand"
                      value={selectedLanguage}
                      variant="flush"
                    />
                  </div>
                </div>
              </div>
            </section>
          ) : null}
        </div>

        {hasAnyActiveRefinement ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <p
                aria-live="polite"
                className="text-xs font-semibold uppercase tracking-wider text-muted"
              >
                {t("publications.resultsShowing")}{" "}
                <span className="text-ink">{filteredPublications.length}</span>{" "}
                {t("publications.resultsOf")} {publications.length}{" "}
                {t("publications.resultsItems")}
              </p>

              {activeChips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={chip.onRemove}
                  className="inline-flex items-center gap-1.5 rounded-md border border-accent/25 bg-accent-soft/75 px-2.5 py-1 text-xs font-semibold text-accent-strong transition-colors hover:border-accent/45 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 dark:text-accent"
                >
                  <span>{chip.label}</span>
                  <X className="h-3 w-3 shrink-0" aria-hidden="true" />
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={resetAllControls}
              className={buttonClassName({
                className: "h-8 px-2.5 text-xs",
                size: "sm",
                variant: "ghost",
              })}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              {t("publications.resetAll")}
            </button>
          </div>
        ) : null}

        {filteredPublications.length > 0 ? (
          <div className="mx-auto grid w-full max-w-5xl grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredPublications.map((pub, i) => (
              <PublicationTile
                key={pub.id}
                pub={pub}
                priority={i === 0}
                viewDetailsLabel={t("publications.viewDetails")}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            title={t("publications.noResults")}
            description={t("publications.noResultsDesc")}
          >
            <Button
              type="button"
              variant="secondary"
              onClick={resetAllControls}
            >
              <X className="h-4 w-4" aria-hidden="true" />
              {t("publications.resetAll")}
            </Button>
          </EmptyState>
        )}
      </div>
    </PageShell>
  );
}
