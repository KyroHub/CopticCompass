import {
  getPublicationKind,
  getPublicationKindLabel,
  getPublicationPrimaryAttribution,
  getPublicationVolumeLabel,
  getPublicationYear,
  type Publication,
} from "@/features/publications/lib/publications";
import {
  buildOpenGraphImageUrl,
  getOpenGraphSectionFooter,
} from "@/features/seo/lib/openGraph";
import type { Language } from "@/types/i18n";

type PublicationOpenGraphStatusTone =
  | "coptic"
  | "danger"
  | "neutral"
  | "primary";

export type PublicationOpenGraphCoverAsset = {
  dataUrl: string;
  height: number;
  width: number;
};

type PublicationOpenGraphPreview = {
  attribution?: string;
  cover?: PublicationOpenGraphCoverAsset | null;
  eyebrow: string;
  footerLabel: string;
  languageLabel: string;
  statusLabel: string;
  statusTone: PublicationOpenGraphStatusTone;
  subtitle?: string;
  summary: string;
  title: string;
  volumeLabel?: string;
};

const PUBLICATION_OG_CACHE_VERSION = "4";

function truncateAtWordBoundary(value: string, maxLength: number) {
  const normalized = value.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) {
    return normalized;
  }

  const sliced = normalized.slice(0, maxLength - 1);
  const lastSpace = sliced.lastIndexOf(" ");
  const cut = lastSpace > maxLength * 0.6 ? sliced.slice(0, lastSpace) : sliced;
  return `${cut.replace(/[,:;.\s]+$/, "")}…`;
}

/**
 * Resolves the localized availability badge label and visual tone for a
 * publication Open Graph card.
 */
function getPublicationStatusBadge(
  publication: Publication,
  locale: Language,
): {
  label: string;
  tone: PublicationOpenGraphStatusTone;
} {
  if (publication.status === "forthcoming") {
    return {
      label: locale === "nl" ? "Te verschijnen" : "Forthcoming",
      tone: "neutral",
    };
  }

  if (publication.availabilityNotice?.tag === "blocked") {
    return {
      label: locale === "nl" ? "Geblokkeerd" : "Blocked",
      tone: "danger",
    };
  }

  if (publication.openAccess) {
    return {
      label: locale === "nl" ? "Open access" : "Open Access",
      tone: "coptic",
    };
  }

  return {
    label: locale === "nl" ? "Nu beschikbaar" : "Available now",
    tone: "primary",
  };
}

/**
 * Builds the versioned `/api/og` image URL for one publication preview card.
 */
export function buildPublicationOpenGraphImageUrl(
  publicationId: string,
  language: Language,
  baseUrl?: string,
) {
  const url = buildOpenGraphImageUrl({
    baseUrl,
    id: publicationId,
    locale: language,
    type: "publication",
  });
  return `${url}&v=${PUBLICATION_OG_CACHE_VERSION}`;
}

/**
 * Builds the publication Open Graph preview payload with clean separated title
 * and subtitle fields, merged primary attribution, and clamped summary copy
 * sized to fit inside the 1200 x 630 canvas without vertical clipping.
 */
export function buildPublicationOpenGraphPreview(
  publication: Publication,
  locale: Language,
  cover?: PublicationOpenGraphCoverAsset | null,
): PublicationOpenGraphPreview {
  const primaryAttribution = getPublicationPrimaryAttribution(
    publication,
    locale,
  );
  const volumeLabel = getPublicationVolumeLabel(publication, locale);
  const year = getPublicationYear(publication);
  const kindLabel = getPublicationKindLabel(
    getPublicationKind(publication),
    locale,
  );
  const metadataLabel = [publication.lang, kindLabel, year]
    .filter(Boolean)
    .join(" · ");

  const attribution = primaryAttribution
    ? `${primaryAttribution.label} · ${primaryAttribution.names}`
    : undefined;
  const statusBadge = getPublicationStatusBadge(publication, locale);
  const summaryMaxChars = publication.subtitle ? 132 : 168;

  return {
    attribution,
    cover: cover ?? null,
    eyebrow: locale === "nl" ? "Publicaties" : "Publications",
    footerLabel: getOpenGraphSectionFooter("publications", locale),
    languageLabel: metadataLabel,
    statusLabel: statusBadge.label,
    statusTone: statusBadge.tone,
    subtitle: publication.subtitle,
    summary: truncateAtWordBoundary(
      publication.description[locale],
      summaryMaxChars,
    ),
    title: publication.title,
    volumeLabel: volumeLabel ?? undefined,
  };
}
