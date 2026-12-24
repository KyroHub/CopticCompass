import {
  buildPublicationTitle,
  getPublicationPrimaryContributor,
  getPublicationPrimaryContributorNames,
  getPublicationYear,
  type Publication,
} from "@/features/publications/lib/publications";
import {
  buildOpenGraphImageUrl,
  getOpenGraphSectionFooter,
} from "@/features/seo/lib/openGraph";
import type { Language } from "@/types/i18n";

type PublicationOpenGraphPreview = {
  eyebrow: string;
  footerLabel: string;
  languageLabel: string;
  statusLabel: string;
  subtitle?: string;
  summary: string;
  title: string;
};

/**
 * Returns the localized availability label shown on publication preview cards.
 */
function getPublicationStatusLabel(publication: Publication, locale: Language) {
  if (locale === "nl") {
    return publication.status === "published" ? "Nu beschikbaar" : "Binnenkort";
  }

  return publication.status === "published" ? "Available now" : "Forthcoming";
}

/**
 * Builds the `/api/og` image URL for one publication preview card.
 */
export function buildPublicationOpenGraphImageUrl(
  publicationId: string,
  language: Language,
  baseUrl?: string,
) {
  return buildOpenGraphImageUrl({
    baseUrl,
    id: publicationId,
    locale: language,
    type: "publication",
  });
}

/**
 * Builds the publication Open Graph preview payload with localized status and
 * summary metadata.
 */
export function buildPublicationOpenGraphPreview(
  publication: Publication,
  locale: Language,
): PublicationOpenGraphPreview {
  const contributor = getPublicationPrimaryContributor(publication);
  const contributorNames = getPublicationPrimaryContributorNames(publication);
  const year = getPublicationYear(publication);
  const metadataLabel = [
    publication.lang,
    locale === "nl" ? "Boek" : "Book",
    year,
  ]
    .filter(Boolean)
    .join(" · ");
  let creatorPrefix = "";

  if (contributor && contributorNames) {
    if (contributor.role === "translator") {
      creatorPrefix =
        locale === "nl"
          ? `Vertaald door ${contributorNames}.`
          : `Translated by ${contributorNames}.`;
    } else if (contributor.role === "compiler") {
      creatorPrefix =
        locale === "nl"
          ? `Redactie en samenstelling door ${contributorNames}.`
          : `Edited and compiled by ${contributorNames}.`;
    } else if (contributor.role === "editor") {
      creatorPrefix =
        locale === "nl"
          ? `Redactie door ${contributorNames}.`
          : `Edited by ${contributorNames}.`;
    } else {
      creatorPrefix =
        locale === "nl"
          ? `Door ${contributorNames}.`
          : `By ${contributorNames}.`;
    }
  }

  return {
    eyebrow: locale === "nl" ? "Publicaties" : "Publications",
    footerLabel: getOpenGraphSectionFooter("publications", locale),
    languageLabel: metadataLabel,
    statusLabel: getPublicationStatusLabel(publication, locale),
    subtitle: publication.subtitle,
    summary: [creatorPrefix, publication.description[locale]]
      .filter(Boolean)
      .join(" "),
    title: buildPublicationTitle(publication),
  };
}
