import type {
  GrammarLessonBundle,
  GrammarLessonIndexItem,
} from "@/content/grammar/schema";
import { getPartOfSpeechLabel } from "@/features/dictionary/config";
import {
  getEntryNounGender,
  getPrimaryEntryPartOfSpeech,
} from "@/features/dictionary/lib/entryGrammar";
import {
  buildEntryDescription,
  toPlainText,
} from "@/features/dictionary/lib/entryText";
import type {
  DialectForms,
  DialectFormVariants,
  LexicalEntry,
} from "@/features/dictionary/types";
import { getFaqAnswerPlainText, type FaqItem } from "@/features/faq/lib/faq";
import {
  buildGrammarLessonSeoDescription,
  buildGrammarLessonSeoTitle,
} from "@/features/grammar/lib/grammarDataset";
import { getGrammarLessonPath } from "@/features/grammar/lib/grammarPaths";
import {
  buildPublicationDescription,
  formatPublicationDimensions,
  getLocalizedPublicationText,
  getOrcidUrl,
  getPublicationContributorsByRole,
  getPublicationDoiUrl,
  getPublicationImages,
  getPublicationKind,
  getPublicationPath,
  getPublicationPurchaseLinks,
  getPublicationReviewPlainText,
  type Publication,
  type PublicationBinding,
  type PublicationContributor,
  type PublicationLink,
} from "@/features/publications/lib/publications";
import { DEFAULT_LANGUAGE, getTranslation } from "@/lib/i18n";
import {
  getDictionaryPath,
  getEntryPath,
  getFaqPath,
  getGrammarPath,
  getLocalizedHomePath,
  getPublicationsPath,
} from "@/lib/locale";
import { siteConfig } from "@/lib/site";
import { absoluteUrl, type JsonLd } from "@/lib/structuredData";
import type { Language } from "@/types/i18n";

export { createBreadcrumbStructuredData } from "@/lib/structuredData";

type DialectVariantState = keyof DialectFormVariants;

const STRUCTURED_DATA_VARIANT_STATES: readonly DialectVariantState[] = [
  "absolute",
  "nominal",
  "pronominal",
  "stative",
  "constructParticiples",
];

const STRUCTURED_DATA_COPY = {
  en: {
    copticLanguageName: "Coptic",
    publicationCreativeWorkStatus: "In preparation",
    websiteDescription: siteConfig.dictionaryEntryCount
      ? `Coptic Compass is a trusted digital Coptology platform for reading, research, publication, and Coptic language work. It includes ${siteConfig.dictionaryEntryCount.toLocaleString()} searchable dictionary entries and connected Coptic studies tools.`
      : "Coptic Compass is a trusted digital Coptology platform for reading, research, publication, and Coptic language work.",
    dictionary: {
      pageName: "Coptic Dictionary",
      pageDescription:
        "Search the Coptic-English dictionary by Coptic, English, or Greek, with dialect filters, grammatical detail, and a built-in virtual keyboard.",
      setName: "Coptic-English Dictionary",
      setDescription:
        "A digital Coptic dictionary from Coptic Compass with English and Greek glosses, dialect forms, and grammatical annotations.",
    },
    grammar: {
      hubPageName: "Coptic Grammar Lessons",
      hubPageDescription:
        "Structured Coptic grammar lessons from Coptic Compass, with exercises, concept glossaries, and source notes.",
      hubListName: "Published Coptic Grammar Lessons",
      learningResourceType: "Grammar lesson",
    },
    publications: {
      pageName: "Publications",
      pageDescription:
        "Books, reference works, teaching resources, and research materials available through Coptic Compass, including works by Kyrillos Wannes.",
      listName: "Coptic Compass Publications",
    },
    definedTerm: {
      partOfSpeech: "Part of speech",
      gender: "Gender",
      greekSources: "Greek sources",
      greekEquivalents: "Greek equivalents",
    },
  },
  nl: {
    copticLanguageName: "Koptisch",
    publicationCreativeWorkStatus: "In voorbereiding",
    websiteDescription: siteConfig.dictionaryEntryCount
      ? `Coptic Compass is een betrouwbaar digitaal platform voor Koptologie, lezen, onderzoek, publicatie en Koptisch taalwerk. Het bevat ${siteConfig.dictionaryEntryCount.toLocaleString()} doorzoekbare woordenboeklemma's en verbonden Koptologietools.`
      : "Coptic Compass is een betrouwbaar digitaal platform voor Koptologie, lezen, onderzoek, publicatie en Koptisch taalwerk.",
    dictionary: {
      pageName: "Koptisch woordenboek",
      pageDescription:
        "Doorzoek het Koptisch-Nederlandse woordenboek op Koptisch, Nederlands of Grieks, met dialectfilters, grammaticale details en een ingebouwd virtueel toetsenbord.",
      setName: "Koptisch-Nederlands woordenboek",
      setDescription:
        "Een digitaal Koptisch woordenboek van Coptic Compass met Nederlandse en Griekse glossen, dialectvormen en grammaticale annotaties.",
    },
    grammar: {
      hubPageName: "Koptische grammaticalessen",
      hubPageDescription:
        "Gestructureerde lessen Koptische grammatica van Coptic Compass, met oefeningen, begrippenlijsten en bronnotities.",
      hubListName: "Gepubliceerde Koptische grammaticalessen",
      learningResourceType: "Grammaticales",
    },
    publications: {
      pageName: "Publicaties",
      pageDescription:
        "Boeken, naslagwerken, lesmateriaal en onderzoeksmaterialen binnen Coptic Compass, waaronder werken van Kyrillos Wannes.",
      listName: "Publicaties van Coptic Compass",
    },
    definedTerm: {
      partOfSpeech: "Woordsoort",
      gender: "Geslacht",
      greekSources: "Griekse bronnen",
      greekEquivalents: "Griekse equivalenten",
    },
  },
} as const;

function getStructuredDataCopy(locale: Language) {
  return STRUCTURED_DATA_COPY[locale];
}

function getWebsiteId(locale: Language) {
  return `${absoluteUrl(getLocalizedHomePath(locale))}#website`;
}

function getDictionaryUrl(locale: Language) {
  return absoluteUrl(getDictionaryPath(locale));
}

function getDictionarySetId(locale: Language) {
  return `${getDictionaryUrl(locale)}#defined-term-set`;
}

function getFaqUrl(locale: Language) {
  return absoluteUrl(getFaqPath(locale));
}

function getGrammarHubUrl(locale: Language) {
  return absoluteUrl(getGrammarPath(locale));
}

function getGrammarHubPageId(locale: Language) {
  return `${getGrammarHubUrl(locale)}#collection-page`;
}

function getGrammarHubListId(locale: Language) {
  return `${getGrammarHubUrl(locale)}#item-list`;
}

function getPublicationsPageId(locale: Language) {
  return `${absoluteUrl(getPublicationsPath(locale))}#collection-page`;
}

function getPublicationsListId(locale: Language) {
  return `${absoluteUrl(getPublicationsPath(locale))}#item-list`;
}

function getPublicationAbsoluteUrl(publication: Publication, locale: Language) {
  return absoluteUrl(getPublicationPath(publication.id, locale));
}

function getContributorRoleName(
  contributor: PublicationContributor,
  locale: Language,
) {
  const names: Record<
    PublicationContributor["role"],
    Record<Language, string>
  > = {
    author: { en: "Author", nl: "Auteur" },
    editor: { en: "Editor", nl: "Redacteur" },
    compiler: {
      en: "Editor / compiler",
      nl: "Redacteur / samensteller",
    },
    illustrator: { en: "Illustrator", nl: "Illustrator" },
    foreword: { en: "Foreword", nl: "Voorwoord" },
    "cover-design": { en: "Cover design", nl: "Omslagontwerp" },
    typesetting: { en: "Interior typesetting", nl: "Binnenwerk en zetwerk" },
    translator: { en: "Translator", nl: "Vertaler" },
  };
  return names[contributor.role][locale];
}

function getContributorStructuredData(
  contributor: PublicationContributor,
  publication: Publication,
  locale: Language,
) {
  const description = getLocalizedPublicationText(
    contributor.description,
    locale,
    publication.lang,
  );

  return {
    "@type": contributor.entityType ?? "Person",
    name: contributor.name,
    ...(description ? { description } : {}),
    ...(contributor.orcid ? { sameAs: [getOrcidUrl(contributor.orcid)] } : {}),
  };
}

function getPublisherStructuredData(
  publication: Publication,
  locale: Language,
) {
  if (!publication.publisher) {
    return undefined;
  }

  const location = publication.publisher.location;
  return {
    "@type": "Organization",
    name: publication.publisher.name,
    ...(publication.publisher.url ? { url: publication.publisher.url } : {}),
    ...(location
      ? {
          address: {
            "@type": "PostalAddress",
            addressLocality: getLocalizedPublicationText(
              location.city,
              locale,
              publication.lang,
            ),
            addressCountry: getLocalizedPublicationText(
              location.country,
              locale,
              publication.lang,
            ),
          },
        }
      : {}),
  };
}

function getSchemaBookFormat(binding: PublicationBinding) {
  const formats: Record<PublicationBinding, string> = {
    paperback: "https://schema.org/Paperback",
    hardcover: "https://schema.org/Hardcover",
    ebook: "https://schema.org/EBook",
    digital: "https://schema.org/EBook",
    pdf: "https://schema.org/EBook",
  };
  return formats[binding];
}

function getOfferStructuredData(link: PublicationLink) {
  return {
    "@type": "Offer",
    url: link.url,
    availability: link.unavailable
      ? "https://schema.org/OutOfStock"
      : "https://schema.org/InStock",
    ...(link.market ? { areaServed: link.market } : {}),
    ...(link.retailer
      ? {
          seller: {
            "@type": "Organization",
            name: link.retailer,
          },
        }
      : {}),
  };
}

function getPublicationWorkExamples(
  publication: Publication,
  locale: Language,
  publicationUrl: string,
) {
  const publisher = getPublisherStructuredData(publication, locale);

  return (publication.editions ?? []).flatMap((edition) =>
    edition.formats.map((format) => {
      const images = getPublicationImages(publication)
        .filter(
          (image) =>
            (!image.editionId || image.editionId === edition.id) &&
            (!image.formatId || image.formatId === format.id),
        )
        .map((image) => absoluteUrl(image.src));

      return {
        "@type": "Book",
        "@id": `${publicationUrl}#${edition.id}-${format.id}`,
        name: publication.title,
        inLanguage: languageCode(publication.lang),
        bookEdition: getLocalizedPublicationText(
          edition.statement,
          locale,
          publication.lang,
        ),
        bookFormat: getSchemaBookFormat(format.binding),
        ...(edition.publicationDate
          ? { datePublished: edition.publicationDate }
          : {}),
        ...(format.isbn13 ? { isbn: format.isbn13 } : {}),
        ...(publisher ? { publisher } : {}),
        ...(images.length > 0 ? { image: images } : {}),
        ...(format.dimensions
          ? {
              additionalProperty: [
                {
                  "@type": "PropertyValue",
                  name:
                    locale === "nl"
                      ? "Afmetingen (breedte × dikte × hoogte)"
                      : "Dimensions (width × thickness × height)",
                  value: formatPublicationDimensions(format.dimensions, locale),
                  unitCode: "MMT",
                },
              ],
            }
          : {}),
        ...((format.links ?? []).some((link) => link.kind === "purchase")
          ? {
              offers: (format.links ?? [])
                .filter((link) => link.kind === "purchase")
                .map(getOfferStructuredData),
            }
          : {}),
      };
    }),
  );
}

/**
 * Builds the structured-data record for one publication, including optional
 * cover art, external link, and forthcoming status metadata when present.
 */
function getPublicationStructuredData(
  publication: Publication,
  locale: Language = DEFAULT_LANGUAGE,
): JsonLd {
  const publicationUrl = getPublicationAbsoluteUrl(publication, locale);
  const copy = getStructuredDataCopy(locale);
  const authors = getPublicationContributorsByRole(publication, "author");
  const editors = getPublicationContributorsByRole(publication, "editor");
  const illustrators = getPublicationContributorsByRole(
    publication,
    "illustrator",
  );
  const otherContributors = (publication.contributors ?? []).filter(
    (contributor) =>
      !["author", "editor", "illustrator"].includes(contributor.role),
  );
  const publisher = getPublisherStructuredData(publication, locale);
  const firstEdition = publication.editions?.[0];
  const isTeachingResource =
    getPublicationKind(publication) === "teaching-resource";
  const workExamples = isTeachingResource
    ? []
    : getPublicationWorkExamples(publication, locale, publicationUrl);
  const purchaseLinks = getPublicationPurchaseLinks(publication);
  const reviews = publication.reviews ?? [];
  const images = getPublicationImages(publication).map((image) =>
    absoluteUrl(image.src),
  );
  const doiUrl = publication.doi ? getPublicationDoiUrl(publication.doi) : null;
  const sameAs = Array.from(
    new Set([
      ...(doiUrl ? [doiUrl] : []),
      ...(publication.repositories ?? []).map((repository) => repository.url),
      ...(publication.catalogRecords ?? []).map((record) => record.url),
    ]),
  );
  const isbns = Array.from(
    new Set(
      (publication.editions ?? []).flatMap((edition) =>
        edition.formats.flatMap((format) =>
          format.isbn13 ? [format.isbn13] : [],
        ),
      ),
    ),
  );
  let isbnStructuredData: JsonLd = {};

  if (isbns.length === 1) {
    isbnStructuredData = { isbn: isbns[0] };
  } else if (isbns.length > 1) {
    isbnStructuredData = { isbn: isbns };
  }

  const basedOnUrls = (publication.relatedIds ?? []).map((relatedId) =>
    absoluteUrl(getPublicationPath(relatedId, locale)),
  );

  return {
    "@context": "https://schema.org",
    "@type": isTeachingResource ? "LearningResource" : "Book",
    "@id": `${publicationUrl}#work`,
    url: publicationUrl,
    name: publication.title,
    ...(publication.subtitle
      ? {
          alternativeHeadline: publication.subtitle,
        }
      : {}),
    description: buildPublicationDescription(publication, locale),
    ...(authors.length > 0
      ? {
          author: authors.map((author) =>
            getContributorStructuredData(author, publication, locale),
          ),
        }
      : {}),
    ...(editors.length > 0
      ? {
          editor: editors.map((editor) =>
            getContributorStructuredData(editor, publication, locale),
          ),
        }
      : {}),
    ...(illustrators.length > 0
      ? {
          illustrator: illustrators.map((illustrator) =>
            getContributorStructuredData(illustrator, publication, locale),
          ),
        }
      : {}),
    ...(otherContributors.length > 0
      ? {
          contributor: otherContributors.map((contributor) => ({
            "@type": "Role",
            roleName: getContributorRoleName(contributor, locale),
            contributor: getContributorStructuredData(
              contributor,
              publication,
              locale,
            ),
          })),
        }
      : {}),
    inLanguage: languageCode(publication.lang),
    ...(publication.openAccess ? { isAccessibleForFree: true } : {}),
    ...(isTeachingResource
      ? {
          educationalLevel: "Beginner",
          educationalUse:
            locale === "nl"
              ? "schrijf- en letteroefening"
              : "handwriting practice",
          learningResourceType: locale === "nl" ? "Werkblad" : "Worksheet",
          ...(basedOnUrls.length > 0
            ? {
                isBasedOn: basedOnUrls.map((url) => ({
                  "@id": `${url}#work`,
                  url,
                })),
              }
            : {}),
        }
      : {}),
    ...(publisher ? { publisher } : {}),
    ...(firstEdition?.publicationDate
      ? { datePublished: firstEdition.publicationDate }
      : {}),
    ...(!isTeachingResource && firstEdition
      ? {
          bookEdition: getLocalizedPublicationText(
            firstEdition.statement,
            locale,
            publication.lang,
          ),
        }
      : {}),
    ...(!isTeachingResource ? isbnStructuredData : {}),
    ...(workExamples.length > 0 ? { workExample: workExamples } : {}),
    ...(purchaseLinks.length > 0
      ? {
          offers: purchaseLinks.map(({ link }) => getOfferStructuredData(link)),
        }
      : {}),
    ...(publication.doi && doiUrl
      ? {
          identifier: {
            "@type": "PropertyValue",
            propertyID: "DOI",
            value: publication.doi,
            url: doiUrl,
          },
        }
      : {}),
    ...(publication.rights
      ? {
          copyrightYear: publication.rights.copyrightYear,
          copyrightHolder: {
            "@type": publication.rights.holderType ?? "Person",
            name: publication.rights.holder,
          },
          ...(publication.rights.notice
            ? {
                copyrightNotice: getLocalizedPublicationText(
                  publication.rights.notice,
                  locale,
                  publication.lang,
                ),
              }
            : {}),
        }
      : {}),
    ...(images.length > 0 ? { image: images } : {}),
    ...(reviews.length > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: Number(
              (
                reviews.reduce((total, review) => total + review.rating, 0) /
                reviews.length
              ).toFixed(2),
            ),
            bestRating: 5,
            worstRating: 1,
            reviewCount: reviews.length,
          },
          review: reviews.map((review) => ({
            "@type": "Review",
            "@id": `${publicationUrl}#review-${review.id}`,
            author: {
              "@type": "Person",
              name: review.author,
            },
            datePublished: review.date,
            inLanguage: review.lang,
            name: review.title,
            reviewBody: getPublicationReviewPlainText(review),
            reviewRating: {
              "@type": "Rating",
              ratingValue: review.rating,
              bestRating: 5,
              worstRating: 1,
            },
          })),
        }
      : {}),
    ...(sameAs.length > 0
      ? {
          sameAs,
        }
      : {}),
    ...(publication.status === "forthcoming"
      ? {
          creativeWorkStatus: copy.publicationCreativeWorkStatus,
        }
      : {}),
    isPartOf: {
      "@id": getPublicationsPageId(locale),
    },
    mainEntityOfPage: publicationUrl,
  };
}

/**
 * Maps publication language codes onto schema.org language codes for
 * publication structured data.
 */
function languageCode(lang: Publication["lang"]) {
  switch (lang) {
    case "COP":
      return "cop";
    case "NL":
      return "nl";
    case "EN":
      return "en";
    default:
      return "en";
  }
}

/**
 * Builds the site-level WebSite structured data, including the dictionary
 * search action used by search engines.
 */
export function createWebSiteStructuredData(
  locale: Language = DEFAULT_LANGUAGE,
): JsonLd {
  const dictionaryUrl = getDictionaryUrl(locale);
  const copy = getStructuredDataCopy(locale);

  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": getWebsiteId(locale),
    url: absoluteUrl(getLocalizedHomePath(locale)),
    name: siteConfig.brandName,
    alternateName: siteConfig.descriptor,
    description: copy.websiteDescription,
    inLanguage: ["en", "nl", "cop"],
    publisher: {
      "@type": "Person",
      name: siteConfig.author.name,
      sameAs: [siteConfig.author.orcidUrl, siteConfig.author.github],
    },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${dictionaryUrl}?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

/**
 * Builds the dictionary hub structured data as a collection page plus
 * defined-term set.
 */
export function createDictionaryPageStructuredData(
  locale: Language = DEFAULT_LANGUAGE,
): JsonLd[] {
  const dictionaryUrl = getDictionaryUrl(locale);
  const dictionarySetId = getDictionarySetId(locale);
  const copy = getStructuredDataCopy(locale);

  return [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      "@id": `${dictionaryUrl}#collection-page`,
      url: dictionaryUrl,
      name: copy.dictionary.pageName,
      description: copy.dictionary.pageDescription,
      isPartOf: {
        "@id": getWebsiteId(locale),
      },
      mainEntity: {
        "@id": dictionarySetId,
      },
      about: [
        {
          "@type": "Language",
          name: copy.copticLanguageName,
          alternateName: "cop",
        },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "DefinedTermSet",
      "@id": dictionarySetId,
      url: dictionaryUrl,
      name: copy.dictionary.setName,
      description: copy.dictionary.setDescription,
      creator: {
        "@type": "Person",
        name: siteConfig.author.name,
        sameAs: [siteConfig.author.orcidUrl, siteConfig.author.github],
      },
      inLanguage: ["cop", "en", "nl", "el"],
    },
  ];
}

/**
 * Builds FAQPage structured data from the localized FAQ content rendered on
 * the public FAQ page.
 */
export function createFaqPageStructuredData(
  items: readonly FaqItem[],
  locale: Language = DEFAULT_LANGUAGE,
): JsonLd {
  const faqUrl = getFaqUrl(locale);

  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "@id": `${faqUrl}#faq-page`,
    url: faqUrl,
    inLanguage: locale,
    isPartOf: {
      "@id": getWebsiteId(locale),
    },
    mainEntity: items.map((item) => ({
      "@type": "Question",
      "@id": `${faqUrl}#${item.id}`,
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: getFaqAnswerPlainText(item),
      },
    })),
  };
}

/**
 * Builds the grammar hub structured data for the published lesson collection
 * page and ordered lesson list.
 */
export function createGrammarHubStructuredData(
  lessons: readonly GrammarLessonIndexItem[],
  locale: Language = DEFAULT_LANGUAGE,
): JsonLd[] {
  const publishedLessons = lessons.filter(
    (lesson) => lesson.status === "published",
  );
  const grammarHubUrl = getGrammarHubUrl(locale);
  const grammarHubPageId = getGrammarHubPageId(locale);
  const grammarHubListId = getGrammarHubListId(locale);
  const copy = getStructuredDataCopy(locale);

  return [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      "@id": grammarHubPageId,
      url: grammarHubUrl,
      name: copy.grammar.hubPageName,
      description: copy.grammar.hubPageDescription,
      isPartOf: {
        "@id": getWebsiteId(locale),
      },
      mainEntity: {
        "@id": grammarHubListId,
      },
      about: [
        {
          "@type": "Language",
          name: copy.copticLanguageName,
          alternateName: "cop",
        },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      "@id": grammarHubListId,
      url: grammarHubUrl,
      name: copy.grammar.hubListName,
      itemListElement: publishedLessons.map((lesson, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: absoluteUrl(getGrammarLessonPath(lesson.slug, locale)),
        name: buildGrammarLessonSeoTitle(lesson, locale),
      })),
    },
  ];
}

/**
 * Builds the learning-resource structured data for one published grammar
 * lesson bundle.
 */
export function createGrammarLessonStructuredData(
  lessonBundle: GrammarLessonBundle,
  locale: Language = DEFAULT_LANGUAGE,
): JsonLd {
  const lesson = lessonBundle.lesson;
  const lessonUrl = absoluteUrl(getGrammarLessonPath(lesson.slug, locale));
  const copy = getStructuredDataCopy(locale);

  return {
    "@context": "https://schema.org",
    "@type": "LearningResource",
    "@id": `${lessonUrl}#learning-resource`,
    url: lessonUrl,
    name: buildGrammarLessonSeoTitle(lesson, locale),
    description: buildGrammarLessonSeoDescription(lessonBundle, locale),
    author: {
      "@type": "Person",
      name: siteConfig.author.name,
      sameAs: [siteConfig.author.orcidUrl, siteConfig.author.github],
    },
    educationalUse: "instruction",
    learningResourceType: copy.grammar.learningResourceType,
    inLanguage: ["en", "nl", "cop"],
    keywords: lesson.tags.join(", "),
    isPartOf: {
      "@id": getGrammarHubPageId(locale),
    },
    about: [
      {
        "@type": "Language",
        name: copy.copticLanguageName,
        alternateName: "cop",
      },
      ...lessonBundle.concepts.slice(0, 6).map((concept) => ({
        "@type": "DefinedTerm",
        name: concept.title[locale],
      })),
    ],
    hasPart: lesson.sections.map((section) => ({
      "@type": "WebPageElement",
      name: section.title[locale],
      position: section.order,
    })),
  };
}

/**
 * Builds the defined-term structured data for a dictionary entry, collapsing
 * dialect spellings into alternate labels for the same lexical concept.
 */
function collectDialectVariantAlternateNames(forms: DialectForms) {
  if (!forms.variants) {
    return [];
  }

  return STRUCTURED_DATA_VARIANT_STATES.flatMap(
    (state) => forms.variants?.[state] ?? [],
  );
}

function collectDialectAlternateNames(forms: DialectForms) {
  return [
    forms.absolute,
    forms.nominal,
    forms.pronominal,
    forms.stative,
    ...(forms.participles ?? []),
    ...collectDialectVariantAlternateNames(forms),
  ].filter((form): form is string => Boolean(form));
}

function createPropertyValue(name: string, value: string): JsonLd {
  return {
    "@type": "PropertyValue",
    name,
    value,
  };
}

function createDefinedTermAdditionalProperties(
  entry: LexicalEntry,
  locale: Language,
  copy: ReturnType<typeof getStructuredDataCopy>,
  greekSources: readonly string[],
  greekEquivalents: readonly string[],
) {
  const properties: JsonLd[] = [
    createPropertyValue(
      copy.definedTerm.partOfSpeech,
      getPartOfSpeechLabel(getPrimaryEntryPartOfSpeech(entry), (key) =>
        getTranslation(locale, key),
      ),
    ),
  ];
  const gender = getEntryNounGender(entry);

  if (gender) {
    properties.push(createPropertyValue(copy.definedTerm.gender, gender));
  }

  if (greekSources.length > 0) {
    properties.push(
      createPropertyValue(
        copy.definedTerm.greekSources,
        greekSources.join("; "),
      ),
    );
  }

  if (greekEquivalents.length > 0) {
    properties.push(
      createPropertyValue(
        copy.definedTerm.greekEquivalents,
        greekEquivalents.join("; "),
      ),
    );
  }

  return properties;
}

export function createDefinedTermStructuredData(
  entry: LexicalEntry,
  locale: Language = DEFAULT_LANGUAGE,
  options: {
    description?: string;
    name?: string;
  } = {},
): JsonLd {
  const headword = options.name ?? toPlainText(entry.headword);
  const entryPath = getEntryPath(String(entry.id), locale);
  const copy = getStructuredDataCopy(locale);
  const greekSources = entry.greekContext?.sources ?? [];
  const greekEquivalents = entry.greekContext?.equivalents ?? [];
  const alternateNames = Array.from(
    new Set(
      Object.values(entry.dialects)
        .flatMap((forms) => collectDialectAlternateNames(forms))
        .map((form) => toPlainText(form))
        .filter(Boolean),
    ),
  );
  const additionalProperty = createDefinedTermAdditionalProperties(
    entry,
    locale,
    copy,
    greekSources,
    greekEquivalents,
  );

  return {
    "@context": "https://schema.org",
    "@type": "DefinedTerm",
    "@id": `${absoluteUrl(entryPath)}#defined-term`,
    url: absoluteUrl(entryPath),
    name: headword,
    alternateName: alternateNames,
    description: options.description ?? buildEntryDescription(entry, locale),
    termCode: String(entry.id),
    inDefinedTermSet: {
      "@id": getDictionarySetId(locale),
    },
    inLanguage: "cop",
    mainEntityOfPage: absoluteUrl(entryPath),
    additionalProperty,
  };
}

/**
 * Builds the publications hub structured data as a collection page, ordered
 * item list, and per-publication work records.
 */
export function createPublicationsStructuredData(
  publications: Publication[],
  locale: Language = DEFAULT_LANGUAGE,
): JsonLd[] {
  const publicationsPageId = getPublicationsPageId(locale);
  const publicationsListId = getPublicationsListId(locale);
  const works = publications.map((publication) =>
    getPublicationStructuredData(publication, locale),
  );
  const copy = getStructuredDataCopy(locale);

  return [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      "@id": publicationsPageId,
      url: absoluteUrl(getPublicationsPath(locale)),
      name: copy.publications.pageName,
      description: copy.publications.pageDescription,
      isPartOf: {
        "@id": getWebsiteId(locale),
      },
      mainEntity: {
        "@id": publicationsListId,
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      "@id": publicationsListId,
      url: absoluteUrl(getPublicationsPath(locale)),
      name: copy.publications.listName,
      itemListElement: publications.map((publication, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: getPublicationAbsoluteUrl(publication, locale),
        item: {
          "@id": `${getPublicationAbsoluteUrl(publication, locale)}#work`,
        },
      })),
    },
    ...works,
  ];
}

/**
 * Returns the structured-data record for a single publication detail page.
 */
export function createPublicationStructuredData(
  publication: Publication,
  locale: Language = DEFAULT_LANGUAGE,
): JsonLd {
  return getPublicationStructuredData(publication, locale);
}
