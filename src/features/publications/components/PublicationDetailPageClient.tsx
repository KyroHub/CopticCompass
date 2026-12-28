"use client";

import { ArrowUpRight, Bell, BookOpen } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { SiAcademia, SiResearchgate } from "react-icons/si";

import { Badge } from "@/components/Badge";
import { BreadcrumbTrail } from "@/components/BreadcrumbTrail";
import { buttonClassName } from "@/components/Button";
import { useLanguage } from "@/components/LanguageProvider";
import { PageShell, pageShellAccents } from "@/components/PageShell";
import { SurfacePanel } from "@/components/SurfacePanel";
import { RelatedGrammarLessonsPanel } from "@/features/grammar/components/RelatedGrammarLessonsPanel";
import type { GrammarLessonReference } from "@/features/grammar/lib/grammarContentGraph";
import { PublicationCiteShareBar } from "@/features/publications/components/PublicationCiteShareBar";
import { PublicationDualScriptText } from "@/features/publications/components/PublicationDualScriptText";
import { PublicationImageGallery } from "@/features/publications/components/PublicationImageGallery";
import {
  OrcidBadgeLink,
  PublicationSpecificationsPanel,
} from "@/features/publications/components/PublicationMetadataSections";
import {
  PublicationReviewsSection,
  ReviewStars,
} from "@/features/publications/components/PublicationReviewsSection";
import {
  getLocalizedPublicationText,
  getPublicationBindingLabel,
  getPublicationHeroSecondaryCredits,
  getPublicationImage,
  getPublicationKind,
  getPublicationKindLabel,
  getPublicationPath,
  getPublicationPrimaryAttribution,
  getPublicationPrimaryContributorNames,
  getPublicationPurchaseLinks,
  getPublicationRepositoryLabel,
  getPublicationVolumeLabel,
  getPublicationYear,
  type Publication,
  type PublicationRepositoryPlatform,
} from "@/features/publications/lib/publications";
import { cx } from "@/lib/classes";
import {
  getCommunicationPreferencesPath,
  getLocalizedHomePath,
  getPublicationsPath,
} from "@/lib/locale";

type PublicationDetailPageClientProps = {
  grammarLessons: readonly GrammarLessonReference[];
  publication: Publication;
  relatedPublications: readonly Publication[];
};

function RepositoryPlatformIcon({
  className,
  platform,
}: {
  className?: string;
  platform: PublicationRepositoryPlatform;
}) {
  if (platform === "academia") {
    return <SiAcademia className={className} aria-hidden="true" />;
  }

  if (platform === "researchgate") {
    return <SiResearchgate className={className} aria-hidden="true" />;
  }

  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M4 3h16a1.5 1.5 0 0 1 1.16 2.45L7.63 18H20a1.5 1.5 0 0 1 0 3H4a1.5 1.5 0 0 1-1.16-2.45L16.37 6H4a1.5 1.5 0 0 1 0-3Z" />
    </svg>
  );
}

export default function PublicationDetailPageClient({
  grammarLessons,
  publication,
  relatedPublications,
}: PublicationDetailPageClientProps) {
  const { language, t } = useLanguage();
  const [reviewsOpenOverride, setReviewsOpenOverride] = useState<
    boolean | null
  >(null);

  const isForthcoming = publication.status === "forthcoming";
  const isBlocked = publication.availabilityNotice?.tag === "blocked";
  const hasOpenAccess = Boolean(publication.openAccess);
  const kind = getPublicationKind(publication);
  const nonBookKindLabel =
    kind !== "book" ? getPublicationKindLabel(kind, language) : null;
  const volumeLabel = getPublicationVolumeLabel(publication, language);
  const reviews = publication.reviews ?? [];
  const hasReviews = reviews.length > 0;
  const hasTopRowMetadata =
    isForthcoming ||
    isBlocked ||
    hasOpenAccess ||
    Boolean(nonBookKindLabel) ||
    Boolean(volumeLabel) ||
    hasReviews;

  const primaryAttribution = getPublicationPrimaryAttribution(
    publication,
    language,
  );
  const heroSecondaryCredits = getPublicationHeroSecondaryCredits(
    publication,
    language,
  );
  const purchaseLinks = getPublicationPurchaseLinks(publication);
  const repositories = publication.repositories ?? [];
  const hasExternalLinks = purchaseLinks.length > 0 || repositories.length > 0;

  const rawAverageRating = hasReviews
    ? (
        reviews.reduce((total, review) => total + review.rating, 0) /
        reviews.length
      ).toFixed(1)
    : null;
  const formattedAverageRating =
    rawAverageRating && language === "nl"
      ? rawAverageRating.replace(".", ",")
      : rawAverageRating;

  const handleJumpToReviews = () => {
    setReviewsOpenOverride(true);
    window.requestAnimationFrame(() => {
      document
        .getElementById("reader-reviews")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  return (
    <PageShell
      className="app-page-shell"
      contentClassName="app-page-stack"
      width="standard"
      accents={[
        pageShellAccents.heroGoldBand,
        pageShellAccents.topRightCopticWashInset,
      ]}
    >
      <BreadcrumbTrail
        items={[
          { label: t("nav.home"), href: getLocalizedHomePath(language) },
          {
            label: t("nav.publications"),
            href: getPublicationsPath(language),
          },
          { label: publication.title },
        ]}
      />

      <div className="grid gap-8 lg:grid-cols-[minmax(17rem,21rem)_minmax(0,1fr)] lg:items-start">
        <PublicationImageGallery
          key={publication.id}
          language={language}
          placeholderLabel={t("publications.coverPlaceholder")}
          publication={publication}
          t={t}
        />

        <div className="min-w-0 space-y-6">
          <div className="space-y-4">
            {hasTopRowMetadata ? (
              <div className="flex flex-wrap items-center gap-2">
                {isForthcoming ? (
                  <Badge tone="neutral" size="sm">
                    {t("publications.status.forthcoming")}
                  </Badge>
                ) : null}

                {!isForthcoming && isBlocked ? (
                  <Badge tone="danger" size="sm">
                    {t("publications.status.blocked")}
                  </Badge>
                ) : null}

                {hasOpenAccess ? (
                  <Badge tone="coptic" size="sm">
                    {t("publications.tag.openAccess")}
                  </Badge>
                ) : null}

                {nonBookKindLabel ? (
                  <Badge tone="brand" size="sm">
                    {nonBookKindLabel}
                  </Badge>
                ) : null}

                {volumeLabel ? (
                  <Badge tone="brand" size="sm">
                    {volumeLabel}
                  </Badge>
                ) : null}

                {hasReviews && rawAverageRating && formattedAverageRating ? (
                  <button
                    type="button"
                    onClick={handleJumpToReviews}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-line bg-surface/85 px-3 py-1.5 text-xs font-semibold text-ink shadow-xs transition-colors hover:border-accent/45 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/35"
                  >
                    <ReviewStars
                      language={language}
                      rating={Math.round(Number(rawAverageRating))}
                    />
                    <span>{formattedAverageRating}</span>
                    <span className="text-muted">
                      · {reviews.length}{" "}
                      {reviews.length === 1
                        ? t("publications.reviewCountSingle")
                        : t("publications.reviewCountPlural")}
                    </span>
                  </button>
                ) : null}
              </div>
            ) : null}

            <div className="space-y-2">
              <h1 className="text-3xl font-extrabold tracking-tight text-ink md:text-4xl">
                <PublicationDualScriptText text={publication.title} />
              </h1>

              {publication.subtitle ? (
                <p className="text-lg font-medium leading-relaxed text-muted">
                  <PublicationDualScriptText text={publication.subtitle} />
                </p>
              ) : null}
            </div>

            {primaryAttribution || heroSecondaryCredits.length > 0 ? (
              <div className="space-y-1.5">
                {primaryAttribution ? (
                  <p className="flex flex-wrap items-center text-base font-semibold text-ink">
                    <span className="text-muted">
                      {primaryAttribution.label}
                    </span>
                    <span className="mx-1.5 text-muted" aria-hidden="true">
                      ·
                    </span>
                    {primaryAttribution.contributors.map(
                      (contributor, index) => (
                        <span
                          key={contributor.name}
                          className="inline-flex items-center"
                        >
                          {index > 0 ? <span className="mr-1.5">,</span> : null}
                          <span>{contributor.name}</span>
                          {contributor.orcid ? (
                            <OrcidBadgeLink
                              name={contributor.name}
                              orcid={contributor.orcid}
                            />
                          ) : null}
                        </span>
                      ),
                    )}
                    {primaryAttribution.descriptions.length > 0 ? (
                      <span className="ml-1.5 font-normal text-muted">
                        ({primaryAttribution.descriptions.join(", ")})
                      </span>
                    ) : null}
                  </p>
                ) : null}

                {heroSecondaryCredits.length > 0 ? (
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-medium text-ink/90">
                    {heroSecondaryCredits.map((credit, index) => (
                      <span
                        key={credit.key}
                        className="inline-flex flex-wrap items-center gap-1"
                      >
                        {index > 0 ? (
                          <span
                            className="mr-2 text-muted/60"
                            aria-hidden="true"
                          >
                            ·
                          </span>
                        ) : null}
                        <span className="text-muted">{credit.roleLabel}:</span>
                        <span className="inline-flex items-center font-semibold text-ink">
                          {credit.name}
                          {credit.orcid ? (
                            <OrcidBadgeLink
                              name={credit.name}
                              orcid={credit.orcid}
                            />
                          ) : null}
                        </span>
                        {credit.description ? (
                          <span className="text-xs text-muted">
                            ({credit.description})
                          </span>
                        ) : null}
                      </span>
                    ))}
                  </p>
                ) : null}
              </div>
            ) : null}

            <p className="max-w-3xl text-base leading-8 text-ink/85 md:text-lg">
              <PublicationDualScriptText
                text={publication.description[language]}
              />
            </p>
          </div>

          {hasExternalLinks ? (
            <div className="space-y-4 pt-1">
              {purchaseLinks.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-widest text-muted">
                    {t("publications.cta.printEditions")}
                  </p>
                  <div
                    className={cx(
                      "grid gap-2.5 sm:flex sm:flex-wrap sm:gap-3",
                      purchaseLinks.length > 1 ? "grid-cols-2" : "grid-cols-1",
                    )}
                  >
                    {purchaseLinks.map(({ binding, link }) => {
                      const bindingLabel = binding
                        ? getPublicationBindingLabel(binding, language)
                        : null;
                      const label =
                        bindingLabel ?? t("publications.externalLink");

                      return (
                        <a
                          key={link.url}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`${label}${link.retailer ? ` — ${link.retailer}` : ""}`}
                          className={buttonClassName({
                            className:
                              "inline-flex w-full items-center justify-between gap-2 px-3.5 sm:w-auto sm:justify-center sm:gap-2.5 sm:px-5",
                            size: "md",
                            variant: link.unavailable ? "secondary" : "primary",
                          })}
                        >
                          <span className="text-left">
                            {label}
                            {link.retailer ? (
                              <span className="block text-[11px] font-medium opacity-75">
                                {link.retailer}
                              </span>
                            ) : null}
                          </span>
                          <ArrowUpRight
                            className="h-4 w-4 shrink-0"
                            aria-hidden="true"
                          />
                        </a>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {repositories.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-widest text-muted">
                    {hasOpenAccess
                      ? t("publications.cta.openAccessDigital")
                      : t("publications.cta.repositoryPreviews")}
                  </p>
                  <div
                    className={cx(
                      "grid gap-2 sm:flex sm:flex-wrap sm:gap-2.5",
                      repositories.length > 1 ? "grid-cols-2" : "grid-cols-1",
                    )}
                  >
                    {repositories.map((repository) => {
                      const platformLabel = getPublicationRepositoryLabel(
                        repository.platform,
                      );
                      const isPrimaryOpenAccessCta =
                        hasOpenAccess && purchaseLinks.length === 0;

                      return (
                        <a
                          key={repository.platform}
                          href={repository.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={platformLabel}
                          className={buttonClassName({
                            className: cx(
                              "inline-flex w-full items-center justify-center gap-2 px-3.5 sm:w-auto",
                              isPrimaryOpenAccessCta ? "sm:px-5" : "sm:px-4",
                              repositories.length % 2 === 1 &&
                                "last:col-span-2 sm:last:col-span-1",
                            ),
                            size: isPrimaryOpenAccessCta ? "md" : "sm",
                            variant: isPrimaryOpenAccessCta
                              ? "primary"
                              : "secondary",
                          })}
                        >
                          <RepositoryPlatformIcon
                            platform={repository.platform}
                            className="h-4 w-4 shrink-0"
                          />
                          <span>{platformLabel}</span>
                          <ArrowUpRight
                            className="h-3.5 w-3.5 shrink-0 opacity-70"
                            aria-hidden="true"
                          />
                        </a>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {publication.availabilityNotice ? (
                <p className="max-w-3xl rounded-lg border border-danger/20 bg-danger/[0.04] px-4 py-3 text-sm leading-6 text-ink/85 dark:border-danger/25 dark:bg-danger/[0.08]">
                  {publication.availabilityNotice.note[language]}
                </p>
              ) : null}
            </div>
          ) : null}

          {!hasExternalLinks && isForthcoming ? (
            <SurfacePanel
              rounded="lg"
              shadow="soft"
              variant="subtle"
              className="flex max-w-3xl flex-col gap-3.5 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
            >
              <p className="text-sm leading-6 text-muted">
                {t("publications.forthcomingNotice")}
              </p>
              <Link
                href={getCommunicationPreferencesPath(language)}
                prefetch={false}
                className={buttonClassName({
                  className: "w-full shrink-0 sm:w-auto",
                  size: "sm",
                  variant: "secondary",
                })}
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {t("publications.notifyOnRelease")}
              </Link>
            </SurfacePanel>
          ) : null}

          {!hasExternalLinks && !isForthcoming ? (
            <p className="text-sm text-muted">
              {t("publications.noExternalLink")}
            </p>
          ) : null}

          <PublicationCiteShareBar
            language={language}
            publication={publication}
            t={t}
          />
        </div>
      </div>

      <PublicationReviewsSection
        language={language}
        onOpenOverrideChange={setReviewsOpenOverride}
        openOverride={reviewsOpenOverride}
        reviews={publication.reviews}
        t={t}
      />

      <PublicationSpecificationsPanel
        language={language}
        publication={publication}
        t={t}
      />

      <RelatedGrammarLessonsPanel
        contained
        description={t("publications.referencedInGrammarDesc")}
        language={language}
        lessons={grammarLessons}
        title={t("publications.referencedInGrammarTitle")}
      />

      {relatedPublications.length > 0 ? (
        <section className="space-y-4">
          <div className="space-y-1">
            <h2 className="text-xl font-bold tracking-tight text-ink">
              {t("publications.related")}
            </h2>
            <p className="text-sm text-muted">
              {t("publications.relatedDesc")}
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {relatedPublications.map((relatedPublication) => {
              const coverImage = getPublicationImage(
                relatedPublication,
                "front-cover",
              );
              const contributorNames =
                getPublicationPrimaryContributorNames(relatedPublication);
              const relatedVolumeLabel = getPublicationVolumeLabel(
                relatedPublication,
                language,
              );
              const year = getPublicationYear(relatedPublication);
              const relatedMetadata = [relatedVolumeLabel, year]
                .filter(Boolean)
                .join(" · ");

              return (
                <Link
                  key={relatedPublication.id}
                  href={getPublicationPath(relatedPublication.id, language)}
                  prefetch={false}
                  className="group"
                >
                  <SurfacePanel
                    rounded="lg"
                    interactive
                    className="flex h-full items-start gap-4 p-4"
                  >
                    <div className="relative h-24 w-[4.25rem] shrink-0 overflow-hidden rounded-md border border-line/80 bg-paper">
                      {coverImage ? (
                        <Image
                          src={coverImage.src}
                          alt={getLocalizedPublicationText(
                            coverImage.alt,
                            language,
                            relatedPublication.lang,
                          )}
                          fill
                          sizes="68px"
                          className="object-contain object-center p-1"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-elevated">
                          <BookOpen
                            className="h-5 w-5 text-muted/65"
                            aria-hidden="true"
                          />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      {relatedPublication.status === "forthcoming" ? (
                        <div>
                          <Badge tone="neutral" size="xs">
                            {t("publications.status.forthcoming")}
                          </Badge>
                        </div>
                      ) : null}

                      {relatedPublication.status !== "forthcoming" &&
                      relatedPublication.availabilityNotice?.tag ===
                        "blocked" ? (
                        <div>
                          <Badge tone="danger" size="xs">
                            {t("publications.status.blocked")}
                          </Badge>
                        </div>
                      ) : null}

                      {relatedPublication.status !== "forthcoming" &&
                      relatedPublication.availabilityNotice?.tag !==
                        "blocked" &&
                      relatedPublication.openAccess ? (
                        <div>
                          <Badge tone="coptic" size="xs">
                            {t("publications.tag.openAccess")}
                          </Badge>
                        </div>
                      ) : null}

                      <h3 className="line-clamp-2 text-sm font-bold leading-snug text-ink transition-colors group-hover:text-accent-strong dark:group-hover:text-accent">
                        <PublicationDualScriptText
                          text={relatedPublication.title}
                        />
                      </h3>

                      {relatedPublication.subtitle ? (
                        <p className="line-clamp-1 text-xs font-medium text-muted">
                          <PublicationDualScriptText
                            text={relatedPublication.subtitle}
                          />
                        </p>
                      ) : null}

                      {contributorNames ? (
                        <p className="line-clamp-1 text-xs font-medium text-ink/80">
                          {contributorNames}
                        </p>
                      ) : null}

                      {relatedMetadata ? (
                        <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted">
                          {relatedMetadata}
                        </p>
                      ) : null}
                    </div>
                  </SurfacePanel>
                </Link>
              );
            })}
          </div>
        </section>
      ) : null}
    </PageShell>
  );
}
