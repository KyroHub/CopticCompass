import { ChevronDown, Star } from "lucide-react";
import { Fragment } from "react";

import { SurfacePanel } from "@/components/SurfacePanel";
import {
  formatPublicationCountry,
  formatPublicationDate,
  type PublicationReview,
  type PublicationReviewBlock,
} from "@/features/publications/lib/publications";
import { splitDualScriptText } from "@/lib/dualScriptText";
import type { TranslationKey } from "@/lib/i18n";
import type { Language } from "@/types/i18n";

type PublicationReviewsSectionProps = {
  language: Language;
  reviews?: readonly PublicationReview[];
  t: (key: TranslationKey) => string;
};

const STAR_INDICES = [1, 2, 3, 4, 5] as const;

function ReviewStars({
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

function DualScriptText({ text }: { text: string }) {
  const segments = splitDualScriptText(text);
  if (segments.length <= 1 && !segments[0]?.isCoptic) {
    return text;
  }

  return segments.map((segment, index) =>
    segment.isCoptic ? (
      <span key={`coptic-${index}`} className="font-coptic text-[1.08em]">
        {segment.text}
      </span>
    ) : (
      <Fragment key={`latin-${index}`}>{segment.text}</Fragment>
    ),
  );
}

function ReviewContentBlock({ block }: { block: PublicationReviewBlock }) {
  if (block.type === "list") {
    return (
      <ul className="max-w-3xl list-disc space-y-1.5 pl-5 text-sm leading-7 text-ink/85 marker:text-accent sm:text-base">
        {block.items.map((item) => (
          <li key={item}>
            <DualScriptText text={item} />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <p className="max-w-3xl text-sm leading-7 text-ink/85 sm:text-base">
      <DualScriptText text={block.text} />
    </p>
  );
}

export function PublicationReviewsSection({
  language,
  reviews,
  t,
}: PublicationReviewsSectionProps) {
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
      as="details"
      rounded="lg"
      shadow="soft"
      variant="elevated"
      className="group/reviews overflow-hidden"
    >
      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-6 py-4 transition-colors hover:bg-surface/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/30 [&::-webkit-details-marker]:hidden md:px-8 md:py-5">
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
          const [leadBlock, ...remainingBlocks] = review.blocks;
          const formattedCountry = formatPublicationCountry(
            review.countryCode,
            language,
          );
          const formattedDate = formatPublicationDate(review.date, language);

          return (
            <article key={review.id} className="py-5 first:pt-4 last:pb-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <ReviewStars language={language} rating={review.rating} />
                  <h3
                    lang={review.lang}
                    className="text-base font-bold leading-snug text-ink sm:text-lg"
                  >
                    <DualScriptText text={review.title} />
                  </h3>
                </div>

                <p className="text-xs font-medium text-muted sm:text-sm">
                  <span className="font-semibold text-ink/85">
                    {review.author}
                  </span>
                  {" · "}
                  <span>{formattedCountry}</span>
                  {" · "}
                  <time dateTime={review.date}>{formattedDate}</time>
                </p>
              </div>

              {leadBlock ? (
                <div lang={review.lang} className="mt-3">
                  <ReviewContentBlock block={leadBlock} />

                  {remainingBlocks.length > 0 ? (
                    <details className="group/more flex flex-col">
                      <summary className="order-last mt-2.5 inline-flex w-fit cursor-pointer list-none items-center gap-1 text-sm font-semibold text-accent-strong transition-colors hover:underline dark:text-accent [&::-webkit-details-marker]:hidden">
                        <span className="group-open/more:hidden">
                          {t("publications.readFullReview")}
                        </span>
                        <span className="hidden group-open/more:inline">
                          {t("publications.showLessReview")}
                        </span>
                        <ChevronDown
                          className="h-4 w-4 shrink-0 transition-transform duration-200 group-open/more:rotate-180"
                          aria-hidden="true"
                        />
                      </summary>

                      <div className="mt-3 space-y-3">
                        {remainingBlocks.map((block, index) => (
                          <ReviewContentBlock
                            key={`${review.id}-block-${index + 1}`}
                            block={block}
                          />
                        ))}
                      </div>
                    </details>
                  ) : null}
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </SurfacePanel>
  );
}
