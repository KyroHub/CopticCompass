"use client";

import { ChevronDown, Star } from "lucide-react";
import { useId, useState } from "react";

import { Badge } from "@/components/Badge";
import { SurfacePanel } from "@/components/SurfacePanel";
import { PublicationDualScriptText } from "@/features/publications/components/PublicationDualScriptText";
import {
  formatPublicationCountry,
  formatPublicationDate,
  type PublicationReview,
  type PublicationReviewBlock,
} from "@/features/publications/lib/publications";
import { cx } from "@/lib/classes";
import type { TranslationKey } from "@/lib/i18n";
import { useMediaQuery } from "@/lib/useMediaQuery";
import type { Language } from "@/types/i18n";

type PublicationReviewsSectionProps = {
  language: Language;
  onOpenOverrideChange?: (open: boolean) => void;
  openOverride?: boolean | null;
  reviews?: readonly PublicationReview[];
  t: (key: TranslationKey) => string;
};

const STAR_INDICES = [1, 2, 3, 4, 5] as const;

export function ReviewStars({
  language,
  rating,
}: {
  language: Language;
  rating: number;
}) {
  const label =
    language === "nl" ? `${rating} van 5 sterren` : `${rating} out of 5 stars`;

  return (
    <span
      role="img"
      aria-label={label}
      className="inline-flex shrink-0 items-center gap-0.5 text-accent"
    >
      {STAR_INDICES.map((starIndex) => (
        <Star
          key={starIndex}
          aria-hidden="true"
          className={
            starIndex <= rating
              ? "h-3.5 w-3.5 fill-current"
              : "h-3.5 w-3.5 opacity-25"
          }
        />
      ))}
    </span>
  );
}

function ReviewContentBlock({ block }: { block: PublicationReviewBlock }) {
  if (block.type === "list") {
    return (
      <ul className="max-w-3xl list-disc space-y-1.5 pl-5 text-sm leading-7 text-ink/85 marker:text-accent sm:text-base">
        {block.items.map((item) => (
          <li key={item}>
            <PublicationDualScriptText text={item} />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <p className="max-w-3xl text-sm leading-7 text-ink/85 sm:text-base">
      <PublicationDualScriptText text={block.text} />
    </p>
  );
}

function ExpandableReviewBody({
  blocks,
  lang,
  readMoreLabel,
  reviewId,
  showLessLabel,
}: {
  blocks: readonly PublicationReviewBlock[];
  lang: PublicationReview["lang"];
  readMoreLabel: string;
  reviewId: string;
  showLessLabel: string;
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  const moreId = useId();
  const [leadBlock, ...remainingBlocks] = blocks;

  if (!leadBlock) {
    return null;
  }

  return (
    <div lang={lang} className="mt-3 space-y-3">
      <ReviewContentBlock block={leadBlock} />

      {remainingBlocks.length > 0 ? (
        <>
          {isExpanded ? (
            <div id={moreId} className="space-y-3">
              {remainingBlocks.map((block, index) => (
                <ReviewContentBlock
                  key={`${reviewId}-block-${index + 1}`}
                  block={block}
                />
              ))}
            </div>
          ) : null}

          <button
            type="button"
            aria-expanded={isExpanded}
            aria-controls={isExpanded ? moreId : undefined}
            onClick={() => setIsExpanded((current) => !current)}
            className="inline-flex cursor-pointer items-center gap-1 text-sm font-semibold text-accent-strong transition-colors hover:underline focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/35 dark:text-accent"
          >
            <span>{isExpanded ? showLessLabel : readMoreLabel}</span>
            <ChevronDown
              className={cx(
                "h-4 w-4 shrink-0 transition-transform duration-200",
                isExpanded && "rotate-180",
              )}
              aria-hidden="true"
            />
          </button>
        </>
      ) : null}
    </div>
  );
}

export function PublicationReviewsSection({
  language,
  onOpenOverrideChange,
  openOverride = null,
  reviews,
  t,
}: PublicationReviewsSectionProps) {
  const isDesktopViewport = useMediaQuery("(min-width: 1024px)");
  const [internalOverride, setInternalOverride] = useState<boolean | null>(
    null,
  );
  const effectiveOverride = openOverride ?? internalOverride;
  const isOpen = effectiveOverride ?? isDesktopViewport;

  if (!reviews || reviews.length === 0) {
    return null;
  }

  const averageRating = (
    reviews.reduce((total, review) => total + review.rating, 0) / reviews.length
  ).toFixed(1);
  const formattedAverage =
    language === "nl" ? averageRating.replace(".", ",") : averageRating;

  return (
    <SurfacePanel
      id="reader-reviews"
      as="details"
      {...({ open: isOpen } as Record<string, unknown>)}
      rounded="lg"
      shadow="soft"
      variant="elevated"
      className="group/reviews app-anchor-section overflow-hidden"
    >
      <summary
        onClick={(event) => {
          event.preventDefault();
          const nextOpen = !isOpen;
          setInternalOverride(nextOpen);
          onOpenOverrideChange?.(nextOpen);
        }}
        className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-6 py-4 transition-colors hover:bg-surface/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/30 [&::-webkit-details-marker]:hidden md:px-8 md:py-5"
      >
        <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-muted transition-colors group-hover/reviews:text-ink">
          {t("publications.reviewsHeading")}
        </h2>

        <span className="flex items-center gap-3 text-xs font-medium text-muted">
          <span className="inline-flex items-center gap-2">
            <ReviewStars
              language={language}
              rating={Math.round(Number(averageRating))}
            />
            <span className="font-semibold text-ink">{formattedAverage}</span>
            <span>· {reviews.length}</span>
          </span>
          <ChevronDown
            className="h-4 w-4 shrink-0 text-muted transition-transform duration-200 group-open/reviews:rotate-180"
            aria-hidden="true"
          />
        </span>
      </summary>

      <div className="divide-y divide-line border-t border-line px-6 py-2 md:px-8">
        {reviews.map((review) => {
          const formattedCountry = formatPublicationCountry(
            review.countryCode,
            language,
          );
          const formattedDate = formatPublicationDate(review.date, language);
          const showReviewLanguageBadge = review.lang !== language;

          return (
            <article key={review.id} className="py-5 first:pt-4 last:pb-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <ReviewStars language={language} rating={review.rating} />
                  <h3
                    lang={review.lang}
                    className="text-base font-bold leading-snug text-ink sm:text-lg"
                  >
                    <PublicationDualScriptText text={review.title} />
                  </h3>
                </div>

                <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs font-medium text-muted sm:text-sm">
                  <span className="font-semibold text-ink/85">
                    {review.author}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{formattedCountry}</span>
                  <span aria-hidden="true">·</span>
                  <time dateTime={review.date}>{formattedDate}</time>
                  {showReviewLanguageBadge ? (
                    <Badge tone="neutral" size="xxs" caps className="ml-1">
                      {review.lang}
                    </Badge>
                  ) : null}
                </p>
              </div>

              <ExpandableReviewBody
                blocks={review.blocks}
                lang={review.lang}
                readMoreLabel={t("publications.readFullReview")}
                reviewId={review.id}
                showLessLabel={t("publications.showLessReview")}
              />
            </article>
          );
        })}
      </div>
    </SurfacePanel>
  );
}
