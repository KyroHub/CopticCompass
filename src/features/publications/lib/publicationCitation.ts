import {
  buildPublicationDescription,
  buildPublicationTitle,
  getLocalizedPublicationText,
  getPublicationContributorsByRole,
  getPublicationDoiUrl,
  getPublicationKind,
  getPublicationPath,
  getPublicationPlaceLabel,
  getPublicationPrimaryContributor,
  getPublicationYear,
  type Publication,
} from "@/features/publications/lib/publications";
import type { Language } from "@/types/i18n";

const DEFAULT_BRAND_NAME = "Coptic Compass";
const DEFAULT_LIVE_ORIGIN = "https://www.copticcompass.com";

export type PublicationCitationFormat = "apa" | "chicago" | "bibtex";

interface PublicationSharePayload {
  text: string;
  title: string;
  url: string;
}

function formatPersonNameForApa(name: string, isOrganization: boolean) {
  if (isOrganization) {
    return name;
  }
  const parts = name.trim().split(/\s+/);
  if (parts.length <= 1) {
    return name;
  }
  const surname = parts[parts.length - 1];
  const initials = parts
    .slice(0, -1)
    .map((part) => `${part[0]?.toUpperCase() ?? ""}.`)
    .join(" ");
  return `${surname}, ${initials}`;
}

function formatPersonNameInverted(name: string, isOrganization: boolean) {
  if (isOrganization) {
    return name;
  }
  const parts = name.trim().split(/\s+/);
  if (parts.length <= 1) {
    return name;
  }
  const surname = parts[parts.length - 1];
  const given = parts.slice(0, -1).join(" ");
  return `${surname}, ${given}`;
}

function getCanonicalPublicationUrl(
  publication: Publication,
  locale: Language,
) {
  const rawOrigin = process.env.NEXT_PUBLIC_SITE_URL || DEFAULT_LIVE_ORIGIN;
  const baseUrl = rawOrigin.replace(/\/+$/, "");
  return `${baseUrl}${getPublicationPath(publication.id, locale)}`;
}

function getFullCitationTitle(publication: Publication) {
  return publication.subtitle
    ? `${publication.title}: ${publication.subtitle}`
    : publication.title;
}

function getFirstIsbn13(publication: Publication) {
  for (const edition of publication.editions ?? []) {
    for (const format of edition.formats) {
      if (format.isbn13) {
        return format.isbn13;
      }
    }
  }
  return null;
}

function buildBibtexKey(publication: Publication) {
  const primary = getPublicationPrimaryContributor(publication);
  const rawCreator = primary?.name ?? "copticcompass";
  const creatorParts = rawCreator
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .trim()
    .split(/\s+/);
  const creatorToken =
    primary?.entityType === "Organization"
      ? creatorParts.join("")
      : (creatorParts[creatorParts.length - 1] ?? "copticcompass");
  const yearToken =
    getPublicationYear(publication) ??
    (publication.status === "forthcoming" ? "forthcoming" : "nd");
  const firstWord =
    publication.title
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, "")
      .trim()
      .split(/\s+/)
      .find((word) => !["a", "an", "the", "de", "het", "een"].includes(word)) ??
    "work";

  return `${creatorToken}${yearToken}${firstWord}`;
}

function escapeBibtex(value: string) {
  return value.replace(/[{}]/g, "");
}

/**
 * Generates a formatted bibliographic citation string (APA 7th, Chicago, or
 * BibTeX) from structured publication metadata.
 */
export function buildPublicationCitation(
  publication: Publication,
  format: PublicationCitationFormat,
  locale: Language,
): string {
  const primary = getPublicationPrimaryContributor(publication);
  const primaryList = primary
    ? getPublicationContributorsByRole(publication, primary.role)
    : [];
  const fullTitle = getFullCitationTitle(publication);
  let fallbackYear = "n.d.";
  if (publication.status === "forthcoming") {
    fallbackYear = locale === "nl" ? "te verschijnen" : "forthcoming";
  }
  const year = getPublicationYear(publication) ?? fallbackYear;
  const firstEdition = publication.editions?.[0];
  const place = firstEdition?.publicationPlace
    ? getPublicationPlaceLabel(
        firstEdition.publicationPlace,
        locale,
        publication.lang,
      )
    : "";
  const publisherName = publication.publisher?.name ?? DEFAULT_BRAND_NAME;
  const doiUrl = publication.doi ? getPublicationDoiUrl(publication.doi) : null;
  const resolverUrl = doiUrl ?? getCanonicalPublicationUrl(publication, locale);
  const volumeNumber = publication.series?.volumeNumber;

  if (format === "bibtex") {
    const key = buildBibtexKey(publication);
    const isTeachingResource =
      getPublicationKind(publication) === "teaching-resource";
    const entryType = isTeachingResource ? "misc" : "book";
    const lines: string[] = [`@${entryType}{${key},`];
    lines.push(`  title = {${escapeBibtex(fullTitle)}},`);

    if (primary && primaryList.length > 0) {
      const bibField =
        primary.role === "editor" || primary.role === "compiler"
          ? "editor"
          : "author";
      const formattedNames = primaryList
        .map((person) =>
          person.entityType === "Organization"
            ? `{${escapeBibtex(person.name)}}`
            : escapeBibtex(formatPersonNameInverted(person.name, false)),
        )
        .join(" and ");
      lines.push(`  ${bibField} = {${formattedNames}},`);
    }

    lines.push(`  year = {${escapeBibtex(year)}},`);
    lines.push(`  publisher = {${escapeBibtex(publisherName)}},`);

    if (place) {
      lines.push(`  address = {${escapeBibtex(place)}},`);
    }
    if (volumeNumber) {
      lines.push(`  volume = {${escapeBibtex(volumeNumber)}},`);
    }
    if (isTeachingResource) {
      const pageCount = firstEdition?.formats.find(
        (candidate) => candidate.pageCount,
      )?.pageCount;
      const noteText = pageCount
        ? `Open-access teaching resource, ${pageCount} pp.`
        : "Open-access teaching resource";
      lines.push(`  note = {${escapeBibtex(noteText)}},`);
    }
    const isbn = getFirstIsbn13(publication);
    if (isbn) {
      lines.push(`  isbn = {${isbn}},`);
    }
    if (publication.doi) {
      lines.push(`  doi = {${publication.doi}},`);
    }
    lines.push(`  url = {${resolverUrl}}`);
    lines.push("}");
    return lines.join("\n");
  }

  if (format === "chicago") {
    let creatorSegment = "";
    if (primary && primaryList.length > 0) {
      const names = primaryList.map((person, index) =>
        index === 0
          ? formatPersonNameInverted(
              person.name,
              person.entityType === "Organization",
            )
          : person.name,
      );
      const joinedNames =
        names.length <= 1
          ? (names[0] ?? "")
          : `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
      let roleSuffix = "";
      if (primary.role === "editor" || primary.role === "compiler") {
        roleSuffix = primaryList.length > 1 ? ", eds." : ", ed.";
      } else if (primary.role === "translator") {
        roleSuffix = ", trans.";
      }
      creatorSegment = `${joinedNames.replace(/\.$/, "")}${roleSuffix}. `;
    }

    const volumeSegment = volumeNumber ? ` Vol. ${volumeNumber}.` : "";
    const imprintSegment = place
      ? `${place}: ${publisherName}, ${year}.`
      : `${publisherName}, ${year}.`;

    return `${creatorSegment}${fullTitle}.${volumeSegment} ${imprintSegment} ${resolverUrl}`;
  }

  // APA (7th ed.)
  let apaCreatorSegment = "";
  if (primary && primaryList.length > 0) {
    const names = primaryList.map((person) =>
      formatPersonNameForApa(person.name, person.entityType === "Organization"),
    );
    const joinedNames =
      names.length <= 1
        ? (names[0] ?? "")
        : `${names.slice(0, -1).join(", ")}, & ${names[names.length - 1]}`;
    let roleTag = "";
    if (primary.role === "editor" || primary.role === "compiler") {
      roleTag = primaryList.length > 1 ? " (Eds.)" : " (Ed.)";
    } else if (primary.role === "translator") {
      roleTag = " (Trans.)";
    }
    apaCreatorSegment = `${joinedNames.replace(/\.$/, "")}${roleTag ? `${roleTag}.` : "."} `;
  }

  const parentheticalParts: string[] = [];
  if (volumeNumber) {
    parentheticalParts.push(
      `${locale === "nl" ? "Deel" : "Vol."} ${volumeNumber}`,
    );
  }
  if (firstEdition?.editionNumber && firstEdition.editionNumber > 1) {
    const statement = getLocalizedPublicationText(
      firstEdition.statement,
      locale,
      publication.lang,
    );
    if (statement) {
      parentheticalParts.push(statement);
    }
  }
  const parenthetical =
    parentheticalParts.length > 0 ? ` (${parentheticalParts.join(", ")})` : "";

  return `${apaCreatorSegment}(${year}). ${fullTitle}${parenthetical}. ${publisherName}. ${resolverUrl}`;
}

/**
 * Builds the share payload (title, summary text, and canonical URL) for a
 * publication detail page.
 */
export function buildPublicationSharePayload(
  publication: Publication,
  locale: Language,
): PublicationSharePayload {
  const title = buildPublicationTitle(publication, locale);
  const url = getCanonicalPublicationUrl(publication, locale);
  const text = `${title}\n${buildPublicationDescription(publication, locale)}`;

  return { text, title, url };
}

/**
 * Builds external social share URLs for X, Facebook, and LinkedIn.
 */
export function buildPublicationShareLinks(payload: PublicationSharePayload) {
  const encodedUrl = encodeURIComponent(payload.url);
  const encodedTitle = encodeURIComponent(payload.title);

  return {
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
    x: `https://x.com/intent/tweet?text=${encodedTitle}&url=${encodedUrl}`,
  };
}
