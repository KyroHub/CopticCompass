"use client";

import { ArrowRight, Search, SlidersHorizontal, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";

import { AppPageIntro } from "@/components/AppPageIntro";
import { Badge } from "@/components/Badge";
import { buttonClassName, iconButtonClassName } from "@/components/Button";
import { EmptyState } from "@/components/EmptyState";
import { useLanguage } from "@/components/LanguageProvider";
import { PageShell, pageShellAccents } from "@/components/PageShell";
import { SegmentedControl } from "@/components/SegmentedControl";
import { surfacePanelClassName } from "@/components/SurfacePanel";
import {
  buildPublicationSearchText,
  getLocalizedPublicationText,
  getPublicationBindingLabel,
  getPublicationBindings,
  getPublicationContributorRoleLabel,
  getPublicationImage,
  getPublicationPath,
  getPublicationPrimaryContributor,
  getPublicationPrimaryContributorNames,
  getPublicationVolumeLabel,
  getPublicationYear,
  publications,
  sortPublicationsForCatalog,
} from "@/features/publications/lib/publications";
import type {
  LanguageBadge,
  Publication,
  PublicationSortOrder,
  PublicationStatus,
} from "@/features/publications/lib/publications";
import { cx } from "@/lib/classes";
import { getLocalizedHomePath } from "@/lib/locale";
import type { Language } from "@/types/i18n";

type PublicationLanguageFilter = "ALL" | LanguageBadge;
type PublicationStatusFilter = "ALL" | PublicationStatus;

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
        <div className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-muted transition-colors group-focus-within:text-coptic sm:left-5">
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
  priority = false,
  viewDetailsLabel,
}: {
  pub: Publication;
  contributorLabel?: string;
  contributorName?: string;
  coverBadge?: TileCoverBadge;
  language: Language;
  metadataLine?: string;
  priority?: boolean;
  viewDetailsLabel: string;
}) {
  const coverImage = getPublicationImage(pub, "front-cover");

  return (
    <>
      <div
        className={cx(
          "relative mb-4 w-full overflow-hidden rounded-lg border border-line/80 bg-paper shadow-sm",
          coverImage ? "aspect-[3/4.2]" : "aspect-[16/10] sm:aspect-[3/4.2]",
        )}
      >
        {coverBadge ? (
          <div className="pointer-events-none absolute left-2.5 top-2.5 z-10">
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
            className="object-contain object-center p-2.5"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center bg-elevated p-6">
            <p className="max-w-48 text-center text-sm font-semibold leading-6 text-muted">
              {pub.title}
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col">
        <div className="sm:min-h-[4.75rem]">
          <h2 className="z-10 line-clamp-3 text-lg font-bold leading-snug text-ink">
            {pub.title}
          </h2>
        </div>

        <div className="mt-2 sm:mt-0 sm:min-h-8">
          {contributorName ? (
            <p className="z-10 line-clamp-2 text-sm font-medium leading-4 text-ink">
              {contributorLabel ? (
                <span className="text-muted">{contributorLabel} · </span>
              ) : null}
              {contributorName}
            </p>
          ) : null}
        </div>

        <div className="mt-1.5 sm:mt-0 sm:min-h-4">
          {metadataLine ? (
            <p className="z-10 text-xs font-medium uppercase leading-4 tracking-[0.08em] text-muted">
              {metadataLine}
            </p>
          ) : null}
        </div>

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
  } else if (pub.freeEbook) {
    coverBadge = {
      className: "border-coptic/30 bg-surface/95 shadow-xs backdrop-blur-sm",
      label: t("publications.tag.freeEbook"),
      tone: "coptic",
    };
  }
  const primaryContributor = getPublicationPrimaryContributor(pub);
  const primaryContributorNames = getPublicationPrimaryContributorNames(pub);
  const volumeLabel = getPublicationVolumeLabel(pub, language);
  const publicationYear = getPublicationYear(pub);
  const bindingLabels = getPublicationBindings(pub).map((binding) =>
    getPublicationBindingLabel(binding, language),
  );
  const metadataLine = [volumeLabel, publicationYear, ...bindingLabels]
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
        contributorLabel={
          primaryContributor
            ? getPublicationContributorRoleLabel(
                primaryContributor.role,
                language,
              )
            : undefined
        }
        contributorName={primaryContributorNames ?? undefined}
        coverBadge={coverBadge}
        language={language}
        metadataLine={metadataLine || undefined}
        priority={priority}
        viewDetailsLabel={viewDetailsLabel}
      />
    </Link>
  );
}

export default function PublicationsPageClient() {
  const { language, t } = useLanguage();
  const [query, setQuery] = useState("");
  const [selectedSort, setSelectedSort] =
    useState<PublicationSortOrder>("popular");
  const [selectedLanguage, setSelectedLanguage] =
    useState<PublicationLanguageFilter>("ALL");
  const [selectedStatus, setSelectedStatus] =
    useState<PublicationStatusFilter>("ALL");
  const [isControlsOpen, setIsControlsOpen] = useState(false);
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const activeFilterCount = [
    selectedSort !== "popular",
    selectedLanguage !== "ALL",
    selectedStatus !== "ALL",
  ].filter(Boolean).length;
  const sortOptions = sortOrderOptions.map((sortOption) => ({
    label: t(`publications.sort.${sortOption}`),
    value: sortOption,
  }));
  const statusOptions = statusFilterOptions.map((status) => ({
    label:
      status === "ALL"
        ? t("publications.status.all")
        : t(`publications.status.${status}`),
    value: status,
  }));
  const languageOptions = languageFilterOptions.map((languageOption) => ({
    label:
      languageOption === "ALL"
        ? t("publications.language.all")
        : languageOption,
    value: languageOption,
  }));
  const filteredPublications = useMemo(
    () =>
      sortPublicationsForCatalog(
        publications.filter((publication) => {
          if (
            selectedLanguage !== "ALL" &&
            publication.lang !== selectedLanguage
          ) {
            return false;
          }

          if (
            selectedStatus !== "ALL" &&
            publication.status !== selectedStatus
          ) {
            return false;
          }

          if (normalizedQuery.length === 0) {
            return true;
          }

          const searchableText = buildPublicationSearchText(
            publication,
            language,
          );

          return searchableText.includes(normalizedQuery);
        }),
        language,
        selectedSort,
      ),
    [language, normalizedQuery, selectedLanguage, selectedSort, selectedStatus],
  );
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
        breadcrumbs={[
          { label: t("nav.home"), href: getLocalizedHomePath(language) },
          { label: t("nav.publications") },
        ]}
        title={t("nav.publications")}
      />

      <div className="space-y-8 md:space-y-9">
        <div className="app-sticky-panel relative isolate flex flex-col gap-3 md:gap-4">
          <PublicationsSearchBar
            clearLabel={t("publications.clearSearch")}
            onQueryChange={setQuery}
            placeholder={t("publications.searchPlaceholder")}
            query={query}
            trailingControls={
              <button
                type="button"
                onClick={() => setIsControlsOpen((current) => !current)}
                aria-expanded={isControlsOpen}
                aria-label={t("publications.filterToggle")}
                title={t("publications.filterToggle")}
                className={iconButtonClassName({
                  active: isControlsOpen,
                  className:
                    "relative h-9 w-9 border-transparent sm:h-10 sm:w-10",
                })}
              >
                <SlidersHorizontal className="h-5 w-5" />
                {activeFilterCount > 0 ? (
                  <span className="absolute -right-1 -top-1 inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-ink px-1 text-[10px] font-bold leading-none text-paper ring-2 ring-surface dark:bg-elevated dark:text-ink dark:ring-surface">
                    {activeFilterCount}
                  </span>
                ) : null}
              </button>
            }
          />

          {isControlsOpen ? (
            <section
              className={surfacePanelClassName({
                variant: "elevated",
                shadow: "panel",
                className: "p-3 sm:p-4 z-20",
              })}
            >
              <div className="grid gap-4">
                <div className="flex min-w-0 items-center justify-between gap-3">
                  <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
                    {t("publications.filterToggle")}
                  </h2>
                  {activeFilterCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSort("popular");
                        setSelectedLanguage("ALL");
                        setSelectedStatus("ALL");
                      }}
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
                  <div className="grid gap-3 py-4 md:grid-cols-[8rem_minmax(0,1fr)] md:items-center">
                    <h3 className="flex h-11 items-center text-xs font-semibold uppercase tracking-widest text-muted">
                      {t("publications.sort")}
                    </h3>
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
                      tone="neutral"
                      value={selectedSort}
                      variant="flush"
                    />
                  </div>
                  <div className="grid gap-3 border-t border-line py-4 md:grid-cols-[8rem_minmax(0,1fr)] md:items-center">
                    <h3 className="flex h-11 items-center text-xs font-semibold uppercase tracking-widest text-muted">
                      {t("publications.status")}
                    </h3>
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
                      tone="neutral"
                      value={selectedStatus}
                      variant="flush"
                    />
                  </div>
                  <div className="grid gap-3 border-t border-line py-4 md:grid-cols-[8rem_minmax(0,1fr)] md:items-center">
                    <h3 className="flex h-11 items-center text-xs font-semibold uppercase tracking-widest text-muted">
                      {t("publications.language")}
                    </h3>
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
                      tone="neutral"
                      value={selectedLanguage}
                      variant="flush"
                    />
                  </div>
                </div>
              </div>
            </section>
          ) : null}
        </div>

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

        {filteredPublications.length === 0 ? (
          <EmptyState
            title={t("publications.noResults")}
            description={t("publications.noResultsDesc")}
          />
        ) : null}
      </div>
    </PageShell>
  );
}
