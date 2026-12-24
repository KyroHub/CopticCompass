"use client";

import { ArrowUpRight, BookOpen } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { SiAcademia, SiResearchgate } from "react-icons/si";

import { Badge } from "@/components/Badge";
import { BreadcrumbTrail } from "@/components/BreadcrumbTrail";
import { buttonClassName } from "@/components/Button";
import { useLanguage } from "@/components/LanguageProvider";
import { PageShell, pageShellAccents } from "@/components/PageShell";
import { SurfacePanel } from "@/components/SurfacePanel";
import { RelatedGrammarLessonsPanel } from "@/features/grammar/components/RelatedGrammarLessonsPanel";
import type { GrammarLessonReference } from "@/features/grammar/lib/grammarContentGraph";
import { PublicationImageGallery } from "@/features/publications/components/PublicationImageGallery";
import { PublicationSpecificationsPanel } from "@/features/publications/components/PublicationMetadataSections";
import { PublicationReviewsSection } from "@/features/publications/components/PublicationReviewsSection";
import {
  getLocalizedPublicationText,
  getPublicationBindingLabel,
  getPublicationContributorRoleLabel,
  getPublicationImage,
  getPublicationPath,
  getPublicationPrimaryContributor,
  getPublicationPrimaryContributorNames,
  getPublicationPurchaseLinks,
  getPublicationRepositoryLabel,
  getPublicationYear,
  type Publication,
  type PublicationRepositoryPlatform,
} from "@/features/publications/lib/publications";
import { cx } from "@/lib/classes";
import { getLocalizedHomePath, getPublicationsPath } from "@/lib/locale";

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
  const isForthcoming = publication.status === "forthcoming";
  const isBlocked = publication.availabilityNotice?.tag === "blocked";
  const hasFreeEbook = Boolean(publication.freeEbook);
  const hasStatusBadges = isForthcoming || isBlocked || hasFreeEbook;
  const primaryContributor = getPublicationPrimaryContributor(publication);
  const primaryContributorNames =
    getPublicationPrimaryContributorNames(publication);
  const purchaseLinks = getPublicationPurchaseLinks(publication);
  const repositories = publication.repositories ?? [];
  const hasExternalLinks = purchaseLinks.length > 0 || repositories.length > 0;
  const primaryAttribution =
    primaryContributor && primaryContributorNames
      ? {
          label: getPublicationContributorRoleLabel(
            primaryContributor.role,
            language,
          ),
          names: primaryContributorNames,
        }
      : null;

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
        />

        <div className="min-w-0 space-y-6">
          <div className="space-y-4">
            {hasStatusBadges ? (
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

                {hasFreeEbook ? (
                  <Badge tone="coptic" size="sm">
                    {t("publications.tag.freeEbook")}
                  </Badge>
                ) : null}
              </div>
            ) : null}

            <div className="space-y-2">
              <h1 className="text-3xl font-extrabold tracking-tight text-ink md:text-4xl">
                {publication.title}
              </h1>

              {publication.subtitle ? (
                <p className="text-lg font-medium leading-relaxed text-muted">
                  {publication.subtitle}
                </p>
              ) : null}
            </div>

            {primaryAttribution ? (
              <p className="text-base font-semibold text-ink">
                <span className="text-muted">{primaryAttribution.label}</span>
                {" · "}
                {primaryAttribution.names}
              </p>
            ) : null}

            <p className="max-w-3xl text-base leading-8 text-ink/85 md:text-lg">
              {publication.description[language]}
            </p>
          </div>

          {hasExternalLinks ? (
            <div className="space-y-3 pt-1">
              {purchaseLinks.length > 0 ? (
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
              ) : null}

              {repositories.length > 0 ? (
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

                    return (
                      <a
                        key={repository.platform}
                        href={repository.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={platformLabel}
                        className={buttonClassName({
                          className: cx(
                            "inline-flex w-full items-center justify-center gap-2 px-3.5 sm:w-auto sm:px-4",
                            repositories.length % 2 === 1 &&
                              "last:col-span-2 sm:last:col-span-1",
                          ),
                          size: "sm",
                          variant: "secondary",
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
              ) : null}
              {publication.availabilityNotice ? (
                <p className="max-w-3xl rounded-lg border border-danger/20 bg-danger/[0.04] px-4 py-3 text-sm leading-6 text-ink/85 dark:border-danger/25 dark:bg-danger/[0.08]">
                  {publication.availabilityNotice.note[language]}
                </p>
              ) : null}
            </div>
          ) : null}
          {!hasExternalLinks && publication.status === "published" ? (
            <p className="text-sm text-muted">
              {t("publications.noExternalLink")}
            </p>
          ) : null}
        </div>
      </div>

      <PublicationReviewsSection
        language={language}
        reviews={publication.reviews}
        t={t}
      />

      <PublicationSpecificationsPanel
        language={language}
        publication={publication}
        t={t}
      />

      <RelatedGrammarLessonsPanel
        description={
          language === "nl"
            ? "Deze publicatie wordt rechtstreeks geciteerd of gebruikt in de volgende grammaticahandleidingen."
            : "This publication is cited or used directly in the following grammar lessons."
        }
        language={language}
        lessons={grammarLessons}
        title={
          language === "nl"
            ? "Vermeld in grammaticahandleidingen"
            : "Referenced in grammar lessons"
        }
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
              const year = getPublicationYear(relatedPublication);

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

                    <div className="min-w-0 flex-1 space-y-1.5">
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
                      relatedPublication.freeEbook ? (
                        <div>
                          <Badge tone="coptic" size="xs">
                            {t("publications.tag.freeEbook")}
                          </Badge>
                        </div>
                      ) : null}

                      <h3 className="line-clamp-2 text-sm font-bold leading-snug text-ink transition-colors group-hover:text-accent-strong dark:group-hover:text-accent">
                        {relatedPublication.title}
                      </h3>

                      {contributorNames ? (
                        <p className="line-clamp-1 text-xs font-medium text-muted">
                          {contributorNames}
                        </p>
                      ) : null}

                      {year ? (
                        <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted">
                          {year}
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
