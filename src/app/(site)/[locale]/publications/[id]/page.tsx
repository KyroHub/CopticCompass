import { notFound } from "next/navigation";

import StructuredData from "@/components/StructuredData";
import { listPublishedGrammarLessonsForPublication } from "@/features/grammar/lib/grammarContentGraph";
import PublicationDetailPageClient from "@/features/publications/components/PublicationDetailPageClient";
import { buildPublicationOpenGraphImageUrl } from "@/features/publications/lib/publicationOpenGraph";
import {
  buildPublicationDescription,
  buildPublicationTitle,
  getPublicationById,
  getPublicationContributorsByRole,
  getPublicationPath,
  getPublicationPrimaryContributor,
  getRelatedPublications,
  publications,
  type Publication,
} from "@/features/publications/lib/publications";
import {
  createBreadcrumbStructuredData,
  createPublicationStructuredData,
} from "@/features/seo/lib/structuredData";
import { getTranslation } from "@/lib/i18n";
import {
  createLanguageAlternates,
  getLocalizedHomePath,
  getPublicationsPath,
} from "@/lib/locale";
import { createPageSocialMetadata, createSocialImage } from "@/lib/metadata";
import { requirePublicLocale } from "@/lib/publicLocaleRouting";
import { siteConfig } from "@/lib/site";

import type { Metadata } from "next";

export const dynamicParams = false;

export async function generateStaticParams() {
  return publications.map((publication) => ({
    id: publication.id,
  }));
}

function buildPublicationCitationMetadata(
  publication: Publication,
  locale: "en" | "nl",
  canonicalPath: string,
): Record<string, string | string[]> {
  if (publication.status !== "published") {
    return {};
  }

  const meta: Record<string, string | string[]> = {
    citation_title: buildPublicationTitle(publication, locale),
    citation_public_url: `${siteConfig.liveUrl}${canonicalPath}`,
    citation_language:
      publication.lang === "COP" ? "cop" : publication.lang.toLowerCase(),
  };

  const primary = getPublicationPrimaryContributor(publication);
  const primaryContributors = primary
    ? getPublicationContributorsByRole(publication, primary.role)
    : [];
  if (primaryContributors.length === 1 && primaryContributors[0]) {
    meta.citation_author = primaryContributors[0].name;
    if (primaryContributors[0].orcid) {
      meta.citation_author_orcid = primaryContributors[0].orcid;
    }
  } else if (primaryContributors.length > 1) {
    meta.citation_author = primaryContributors.map(
      (contributor) => contributor.name,
    );
  }

  const firstEdition = publication.editions?.[0];
  if (firstEdition?.publicationDate) {
    meta.citation_publication_date = firstEdition.publicationDate.replaceAll(
      "-",
      "/",
    );
  }

  if (publication.publisher?.name) {
    meta.citation_publisher = publication.publisher.name;
  }

  if (publication.doi) {
    meta.citation_doi = publication.doi;
  }

  const isbns = Array.from(
    new Set(
      (publication.editions ?? []).flatMap((edition) =>
        edition.formats.flatMap((format) =>
          format.isbn13 ? [format.isbn13] : [],
        ),
      ),
    ),
  );
  if (isbns.length === 1 && isbns[0]) {
    meta.citation_isbn = isbns[0];
  } else if (isbns.length > 1) {
    meta.citation_isbn = isbns;
  }

  return meta;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}): Promise<Metadata> {
  const resolvedParams = await params;
  const locale = requirePublicLocale(resolvedParams.locale);
  const publication = getPublicationById(resolvedParams.id);

  if (!publication) {
    return {
      title:
        locale === "nl" ? "Publicatie niet gevonden" : "Publication Not Found",
      robots: {
        index: false,
        follow: false,
      },
    };
  }

  const title = buildPublicationTitle(publication, locale);
  const description = buildPublicationDescription(publication, locale);
  const path = getPublicationPath(publication.id, locale);
  const imageUrl = buildPublicationOpenGraphImageUrl(publication.id, locale);
  const image = createSocialImage(
    imageUrl,
    `${title} | ${siteConfig.brandName} Publications`,
  );
  const shouldIndex = publication.status === "published";
  const citationMeta = buildPublicationCitationMetadata(
    publication,
    locale,
    path,
  );

  return {
    metadataBase: new URL(siteConfig.liveUrl),
    title,
    description,
    ...(Object.keys(citationMeta).length > 0 ? { other: citationMeta } : {}),
    robots: shouldIndex
      ? undefined
      : {
          index: false,
          follow: true,
        },
    alternates: {
      canonical: path,
      languages: createLanguageAlternates(`/publications/${publication.id}`),
    },
    ...createPageSocialMetadata({
      title,
      description,
      path,
      locale,
      images: [image],
    }),
  };
}

/**
 * Renders one localized publication detail page together with its publication
 * and breadcrumb structured data.
 */
export default async function PublicationDetailPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const resolvedParams = await params;
  const locale = requirePublicLocale(resolvedParams.locale);
  const publication = getPublicationById(resolvedParams.id);

  if (!publication) {
    notFound();
  }

  const publicationPath = getPublicationPath(publication.id, locale);
  const grammarLessons = listPublishedGrammarLessonsForPublication(
    publication.id,
  );
  const relatedPublications = getRelatedPublications(publication.id);

  return (
    <>
      <StructuredData
        data={[
          createBreadcrumbStructuredData([
            {
              name: getTranslation(locale, "nav.home"),
              path: getLocalizedHomePath(locale),
            },
            {
              name: getTranslation(locale, "nav.publications"),
              path: getPublicationsPath(locale),
            },
            { name: publication.title, path: publicationPath },
          ]),
          createPublicationStructuredData(publication, locale),
        ]}
      />
      <PublicationDetailPageClient
        grammarLessons={grammarLessons}
        publication={publication}
        relatedPublications={relatedPublications}
      />
    </>
  );
}
