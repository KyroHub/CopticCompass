import { describe, expect, it } from "vitest";

import type { LexicalEntry } from "@/features/dictionary/types";
import { getFaqAnswerPlainText, listFaqItems } from "@/features/faq/lib/faq";
import { getPublicationById } from "@/features/publications/lib/publications";

import {
  createDefinedTermStructuredData,
  createDictionaryPageStructuredData,
  createFaqPageStructuredData,
  createPublicationStructuredData,
  createWebSiteStructuredData,
} from "./structuredData";

const lordEntry: LexicalEntry = {
  id: 17,
  headword: "ϭⲱⲓⲥ",
  dialects: {
    B: {
      absolute: "ϭⲱⲓⲥ",
      variants: { absolute: ["⳪"] },
    },
  },
  senses: [{ grammar: { pos: "N" }, meanings: { en: ["lord"] } }],
  etym: "Gr",
  greekContext: { sources: ["κυριοσ"] },
};

describe("structured dictionary data", () => {
  it("builds website structured data with a localized dictionary search action", () => {
    const data = createWebSiteStructuredData("nl");

    expect(data).toMatchObject({
      "@type": "WebSite",
      name: "Coptic Compass",
      alternateName: "Digital Coptology Platform",
      url: "https://www.copticcompass.com/nl",
      inLanguage: ["en", "nl", "cop"],
      publisher: {
        "@type": "Person",
        name: "Kyrillos Wannes",
        sameAs: [
          "https://orcid.org/0009-0006-1495-2127",
          "https://github.com/KyroHub",
        ],
      },
      potentialAction: {
        "@type": "SearchAction",
        target: {
          "@type": "EntryPoint",
          urlTemplate:
            "https://www.copticcompass.com/nl/dictionary?q={search_term_string}",
        },
      },
    });
  });

  it("builds dictionary page structured data as a collection page plus term set", () => {
    const data = createDictionaryPageStructuredData("en");

    expect(data).toHaveLength(2);
    expect(data[0]).toMatchObject({
      "@type": "CollectionPage",
      url: "https://www.copticcompass.com/en/dictionary",
      mainEntity: {
        "@id": "https://www.copticcompass.com/en/dictionary#defined-term-set",
      },
    });
    expect(data[1]).toMatchObject({
      "@type": "DefinedTermSet",
      url: "https://www.copticcompass.com/en/dictionary",
      description:
        "A digital Coptic dictionary from Coptic Compass with English and Greek glosses, dialect forms, and grammatical annotations.",
      inLanguage: ["cop", "en", "nl", "el"],
    });
  });

  it("includes dialect variants in alternate labels without breaking serialization", () => {
    const data = createDefinedTermStructuredData(lordEntry);

    expect(data).toMatchObject({
      "@type": "DefinedTerm",
      name: "ϭⲱⲓⲥ",
      alternateName: ["ϭⲱⲓⲥ", "⳪"],
    });
  });

  it("builds FAQ page structured data from localized FAQ content", () => {
    const faqItems = listFaqItems("en");
    const firstFaqItem = faqItems[0];
    const data = createFaqPageStructuredData(faqItems, "en");
    const questions = data.mainEntity as Array<Record<string, unknown>>;

    expect(firstFaqItem).toBeDefined();
    expect(data).toMatchObject({
      "@type": "FAQPage",
      "@id": "https://www.copticcompass.com/en/faq#faq-page",
      url: "https://www.copticcompass.com/en/faq",
      inLanguage: "en",
    });
    expect(questions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          "@type": "Question",
          "@id": `https://www.copticcompass.com/en/faq#${firstFaqItem?.id}`,
          name: firstFaqItem?.question,
          acceptedAnswer: expect.objectContaining({
            "@type": "Answer",
            text: firstFaqItem
              ? getFaqAnswerPlainText(firstFaqItem)
              : undefined,
          }),
        }),
      ]),
    );
  });
});

describe("structured publication data", () => {
  it("describes the Bohairic Coptic Bible with its co-editors, ISBN, and DOI", () => {
    const publication = getPublicationById("holy-bible-coptic");

    expect(publication).not.toBeNull();

    const data = createPublicationStructuredData(publication!, "en");

    expect(data).toMatchObject({
      "@type": "Book",
      datePublished: "2026",
      isbn: "9798166351128",
      identifier: {
        "@type": "PropertyValue",
        propertyID: "DOI",
        value: "10.5281/zenodo.24224755",
        url: "https://doi.org/10.5281/zenodo.24224755",
      },
      sameAs: [
        "https://doi.org/10.5281/zenodo.24224755",
        "https://www.academia.edu/179979438",
        "https://www.researchgate.net/publication/418991127",
      ],
      editor: [
        {
          "@type": "Organization",
          name: "SSACS",
        },
        {
          "@type": "Organization",
          name: "Coptic Compass",
        },
      ],
      offers: [
        expect.objectContaining({
          "@type": "Offer",
          availability: "https://schema.org/OutOfStock",
          url: "https://www.amazon.com/dp/B0HPR3PM7N",
        }),
      ],
      workExample: [
        expect.objectContaining({
          bookFormat: "https://schema.org/Paperback",
          datePublished: "2026",
          isbn: "9798166351128",
        }),
      ],
    });
    expect(data).not.toHaveProperty("creativeWorkStatus");
  });

  it("emits organization copyright holder metadata for the Coptic Compass monograph", () => {
    const publication = getPublicationById(
      "coptic-compass-initiative-for-coptic-revival",
    );

    expect(publication).not.toBeNull();

    const data = createPublicationStructuredData(publication!, "en");

    expect(data).toMatchObject({
      "@type": "Book",
      isbn: "9798186649748",
      identifier: {
        "@type": "PropertyValue",
        propertyID: "DOI",
        value: "10.5281/zenodo.25167682",
        url: "https://doi.org/10.5281/zenodo.25167682",
      },
      copyrightHolder: {
        "@type": "Organization",
        name: "Coptic Compass",
      },
      sameAs: [
        "https://doi.org/10.5281/zenodo.25167682",
        "https://www.academia.edu/184549024",
        "https://www.researchgate.net/publication/419738661",
      ],
    });
  });

  it("emits edition-aware book data for the grammar publication", () => {
    const publication = getPublicationById(
      "basisgrammatica-bohairisch-koptisch",
    );

    expect(publication).not.toBeNull();

    const data = createPublicationStructuredData(publication!, "nl");

    expect(data).toMatchObject({
      "@type": "Book",
      author: [
        {
          "@type": "Person",
          name: "Kyrillos Wannes",
          sameAs: ["https://orcid.org/0009-0006-1495-2127"],
        },
      ],
      bookEdition: "Eerste editie",
      creativeWorkStatus: "In voorbereiding",
      datePublished: "2027",
      isbn: ["9798397143721", "9798863142357"],
      publisher: {
        "@type": "Organization",
        name: "Coptic Compass",
      },
      sameAs: [
        "https://doi.org/10.5281/zenodo.25485387",
        "https://opac.kbr.be/LIBRARY/doc/SYRACUSE/22087911",
      ],
      image: [
        "https://www.copticcompass.com/publications/basisgrammatica-bohairisch-koptisch/front-cover.webp",
        "https://www.copticcompass.com/publications/basisgrammatica-bohairisch-koptisch/back-cover.webp",
        "https://www.copticcompass.com/publications/basisgrammatica-bohairisch-koptisch/mockup-paperback.webp",
      ],
    });
    expect(data).not.toHaveProperty("offers");
    expect(data.workExample).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          "@type": "Book",
          bookFormat: "https://schema.org/Paperback",
          isbn: "9798397143721",
          image: [
            "https://www.copticcompass.com/publications/basisgrammatica-bohairisch-koptisch/front-cover.webp",
            "https://www.copticcompass.com/publications/basisgrammatica-bohairisch-koptisch/back-cover.webp",
            "https://www.copticcompass.com/publications/basisgrammatica-bohairisch-koptisch/mockup-paperback.webp",
          ],
        }),
        expect.objectContaining({
          bookFormat: "https://schema.org/Hardcover",
          isbn: "9798863142357",
        }),
      ]),
    );
  });

  it("emits LearningResource structured data for non-book open-access teaching resources", () => {
    const worksheet = getPublicationById("bohairic-coptic-alphabet-worksheet")!;
    const data = createPublicationStructuredData(worksheet, "en");

    expect(data).toMatchObject({
      "@type": "LearningResource",
      name: "The Bohairic Coptic Alphabet",
      alternativeHeadline: "Handwriting and Letter-Tracing Worksheet",
      isAccessibleForFree: true,
      educationalLevel: "Beginner",
      educationalUse: "handwriting practice",
      learningResourceType: "Worksheet",
      author: [
        {
          "@type": "Person",
          name: "Kyrillos Wannes",
          sameAs: ["https://orcid.org/0009-0006-1495-2127"],
        },
      ],
      sameAs: ["https://www.academia.edu/185042051"],
      isBasedOn: [
        {
          "@id":
            "https://www.copticcompass.com/en/publications/basisgrammatica-bohairisch-koptisch#work",
          url: "https://www.copticcompass.com/en/publications/basisgrammatica-bohairisch-koptisch",
        },
        {
          "@id":
            "https://www.copticcompass.com/en/publications/parallel-paradigms-coptic#work",
          url: "https://www.copticcompass.com/en/publications/parallel-paradigms-coptic",
        },
      ],
    });
    expect(data).not.toHaveProperty("bookEdition");
    expect(data).not.toHaveProperty("workExample");
    expect(data).not.toHaveProperty("isbn");
  });

  it("omits aggregateRating and review fields when a book has no reviews", () => {
    const unreviewedBook = getPublicationById(
      "complex-verb-constructions-coptic",
    )!;
    const data = createPublicationStructuredData(unreviewedBook, "en");

    expect(data).toMatchObject({
      "@type": "Book",
      datePublished: "2026",
    });
    expect(data).not.toHaveProperty("isAccessibleForFree");
    expect(data).not.toHaveProperty("aggregateRating");
    expect(data).not.toHaveProperty("review");

    const monograph = getPublicationById(
      "coptic-compass-initiative-for-coptic-revival",
    )!;
    expect(createPublicationStructuredData(monograph, "en")).toMatchObject({
      "@type": "Book",
      isAccessibleForFree: true,
    });
  });

  it("emits aggregateRating and review records when reader reviews are present", () => {
    const pp = getPublicationById("parallel-paradigms-coptic")!;
    const data = createPublicationStructuredData(pp, "en");

    expect(data).toMatchObject({
      "@type": "Book",
      aggregateRating: {
        "@type": "AggregateRating",
        bestRating: 5,
        ratingValue: 5,
        reviewCount: 3,
        worstRating: 1,
      },
    });
    expect(data.review).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          "@type": "Review",
          author: { "@type": "Person", name: "Mark Soliman" },
          datePublished: "2026-12-20",
          name: "ⲟⲩϫⲱⲙ ⲉⲛⲉⲥⲱϥ!",
        }),
        expect.objectContaining({
          "@type": "Review",
          author: { "@type": "Person", name: "Daniel Girgis" },
          datePublished: "2026-11-17",
          name: "For a Revival of Coptic!",
        }),
        expect.objectContaining({
          "@type": "Review",
          author: { "@type": "Person", name: "Sameh Younan" },
          datePublished: "2026-11-17",
          name: "At the forefront of the revolution",
        }),
      ]),
    );
  });
});
