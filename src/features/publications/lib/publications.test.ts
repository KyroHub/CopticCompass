import { access } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";
import { describe, expect, it } from "vitest";

import {
  buildPublicationCitation,
  buildPublicationShareLinks,
  buildPublicationSharePayload,
} from "@/features/publications/lib/publicationCitation";
import {
  buildPublicationDescription,
  buildPublicationSearchText,
  buildPublicationTitle,
  formatPublicationCountry,
  formatPublicationDate,
  formatPublicationDimensions,
  getOrcidUrl,
  getPublicationBindings,
  getPublicationById,
  getPublicationDoiUrl,
  getPublicationHeroSecondaryCredits,
  getPublicationImage,
  getPublicationImages,
  getPublicationKind,
  getPublicationKindLabel,
  getPublicationLanguageLabel,
  getPublicationPrimaryAttribution,
  getPublicationPrimaryContributor,
  getPublicationPrimaryContributorNames,
  getPublicationPurchaseLinks,
  getPublicationVolumeLabel,
  getPublicationYear,
  getRelatedPublications,
  publications,
  sortPublicationsForCatalog,
  type Publication,
} from "@/features/publications/lib/publications";
import {
  computePublicationsFacetCounts,
  filterAndSortPublications,
  parsePublicationsUrlSearchParams,
  serializePublicationsUrlSearchParams,
} from "@/features/publications/lib/publicationsCatalogState";
import { validatePublications } from "@/features/publications/lib/publicationsValidation";

describe("publication descriptions", () => {
  it("describes publications in the Coptic Compass catalog with recorded contributor roles", () => {
    const bible = getPublicationById("holy-bible-coptic")!;
    const monograph = getPublicationById(
      "coptic-compass-initiative-for-coptic-revival",
    )!;
    const worksheet = getPublicationById("bohairic-coptic-alphabet-worksheet")!;
    const curriculum = getPublicationById("speak-with-us-coptic-curriculum")!;
    const lexicon = getPublicationById("bohairisch-nederlands-woordenboek")!;

    expect(buildPublicationDescription(bible, "en")).toContain(
      "Edited by SSACS, Coptic Compass.",
    );
    expect(getPublicationPrimaryContributor(bible)).toMatchObject({
      name: "SSACS",
      role: "editor",
    });
    expect(getPublicationPrimaryContributorNames(bible)).toBe(
      "SSACS, Coptic Compass",
    );
    expect(getPublicationBindings(bible)).toEqual(["paperback"]);
    expect(getPublicationYear(bible)).toBe("2026");
    expect(bible.doi).toBe("10.5281/zenodo.24224755");
    expect(getPublicationDoiUrl(bible.doi!)).toBe(
      "https://doi.org/10.5281/zenodo.24224755",
    );
    expect(
      getPublicationPurchaseLinks(bible).map(({ link }) => [
        link.url,
        link.unavailable,
      ]),
    ).toEqual([["https://www.amazon.com/dp/B0HPR3PM7N", true]]);
    expect(bible.repositories).toEqual([
      {
        platform: "academia",
        url: "https://www.academia.edu/179979438",
      },
      {
        platform: "zenodo",
        url: "https://doi.org/10.5281/zenodo.24224755",
      },
      {
        platform: "researchgate",
        url: "https://www.researchgate.net/publication/418991127",
      },
    ]);
    expect(bible.availabilityNotice?.tag).toBe("blocked");

    expect(monograph.status).toBe("published");
    expect(monograph.openAccess).toBe(true);
    expect(getPublicationKind(monograph)).toBe("book");
    expect(getPublicationImages(monograph).map((image) => image.role)).toEqual([
      "front-cover",
      "back-cover",
      "mockup-3d",
    ]);
    expect(buildPublicationSearchText(monograph, "en")).toContain(
      "open access",
    );
    expect(buildPublicationSearchText(monograph, "en")).toContain("free ebook");
    expect(buildPublicationSearchText(monograph, "nl")).toContain(
      "gratis e-book",
    );
    expect(monograph.doi).toBe("10.5281/zenodo.25167682");
    expect(getPublicationBindings(monograph)).toEqual(["paperback", "ebook"]);
    expect(
      getPublicationPurchaseLinks(monograph).map(({ link }) => link.url),
    ).toEqual(["https://www.amazon.com/dp/B0HX9298HC"]);
    expect(monograph.repositories).toEqual([
      {
        platform: "academia",
        url: "https://www.academia.edu/184549024",
      },
      {
        platform: "zenodo",
        url: "https://doi.org/10.5281/zenodo.25167682",
      },
      {
        platform: "researchgate",
        url: "https://www.researchgate.net/publication/419738661",
      },
    ]);

    expect(getPublicationKind(worksheet)).toBe("teaching-resource");
    expect(getPublicationKindLabel("teaching-resource", "en")).toBe(
      "Teaching resource",
    );
    expect(getPublicationKindLabel("teaching-resource", "nl")).toBe(
      "Lesmateriaal",
    );
    expect(worksheet.openAccess).toBe(true);
    expect(worksheet.popularityRank).toBe(4);
    expect(getPublicationBindings(worksheet)).toEqual(["pdf"]);
    expect(
      formatPublicationDimensions(
        worksheet.editions![0]!.formats[0]!.dimensions!,
        "en",
      ),
    ).toBe("210 × 297 mm");
    expect(worksheet.editions?.[0]?.formats[0]?.pageCount).toBe(2);
    expect(worksheet.repositories).toEqual([
      {
        platform: "academia",
        url: "https://www.academia.edu/185042051",
      },
    ]);
    expect(buildPublicationDescription(worksheet, "en")).toContain(
      "Open-access teaching resource through Coptic Compass.",
    );
    expect(buildPublicationDescription(worksheet, "nl")).toContain(
      "Open-access lesmateriaal via Coptic Compass.",
    );
    expect(getPublicationPrimaryContributor(worksheet)).toMatchObject({
      name: "Kyrillos Wannes",
      orcid: "0009-0006-1495-2127",
      role: "author",
    });
    expect(getOrcidUrl("0009-0006-1495-2127")).toBe(
      "https://orcid.org/0009-0006-1495-2127",
    );
    expect(
      getRelatedPublications("bohairic-coptic-alphabet-worksheet").map(
        (item) => item.id,
      ),
    ).toEqual([
      "basisgrammatica-bohairisch-koptisch",
      "parallel-paradigms-coptic",
      "complex-verb-constructions-coptic",
    ]);

    expect(lexicon.status).toBe("forthcoming");
    expect(curriculum.status).toBe("forthcoming");
    expect(buildPublicationDescription(curriculum, "en")).toContain(
      "Translated by Kyrillos Wannes.",
    );
  });

  it("validates the complete publication catalog", () => {
    expect(validatePublications(publications)).toEqual([]);
  });

  it("rejects unsafe URLs, invalid ISBN checksums, and impossible dates", () => {
    const invalidPublication: Publication = {
      id: "invalid-publication",
      popularityRank: 0,
      title: "Invalid publication",
      lang: "EN",
      status: "forthcoming",
      doi: "https://doi.org/not-a-bare-doi",
      description: { en: "Invalid test record", nl: "" },
      publisher: {
        name: "Unsafe publisher",
        url: "javascript:alert(1)",
      },
      contributors: [
        {
          name: "Invalid ORCID Author",
          orcid: "0009-0006-1495-2128",
          role: "author",
        },
      ],
      relatedIds: ["invalid-publication", "missing-related-work"],
      editions: [
        {
          id: "invalid-edition",
          statement: { en: "Invalid edition" },
          publicationDate: "2026-02-31",
          formats: [
            {
              id: "paperback",
              binding: "paperback",
              isbn13: "9798397143722",
              links: [
                {
                  kind: "purchase",
                  url: "http://example.com/book",
                },
              ],
            },
          ],
        },
      ],
      catalogRecords: [
        {
          authority: "Unsafe catalog",
          url: "ftp://example.com/catalog",
        },
      ],
      repositories: [
        {
          platform: "academia",
          url: "http://academia.edu/insecure",
        },
        {
          platform: "academia",
          url: "https://www.academia.edu/duplicate",
        },
      ],
      rights: {
        copyrightYear: 2026,
        holder: "Test holder",
        permissionsContact: {
          email: "not-an-email",
          url: "//example.com/contact",
        },
      },
    };

    expect(validatePublications([invalidPublication])).toEqual(
      expect.arrayContaining([
        expect.stringContaining("popularityRank must be a positive integer"),
        expect.stringContaining("English and Dutch descriptions are required"),
        expect.stringContaining("invalid DOI"),
        expect.stringContaining("invalid publisher URL"),
        expect.stringContaining("invalid ORCID 0009-0006-1495-2128"),
        expect.stringContaining("relatedIds cannot reference itself"),
        expect.stringContaining(
          "unknown related publication id missing-related-work",
        ),
        expect.stringContaining("invalid permissions URL"),
        expect.stringContaining("invalid permissions email"),
        expect.stringContaining("invalid publication date"),
        expect.stringContaining("invalid ISBN-13"),
        expect.stringContaining("invalid URL http://example.com/book"),
        expect.stringContaining("invalid repository URL"),
        expect.stringContaining("duplicate repository platform academia"),
        expect.stringContaining("invalid catalog URL"),
      ]),
    );
  });

  it("rejects duplicate DOIs and popularity ranks across publications", () => {
    const first: Publication = {
      id: "doi-first",
      popularityRank: 1,
      title: "First DOI work",
      lang: "EN",
      status: "forthcoming",
      doi: "10.5281/zenodo.25167682",
      description: { en: "First", nl: "Eerste" },
    };
    const second: Publication = {
      ...first,
      id: "doi-second",
      title: "Second DOI work",
    };

    expect(validatePublications([first, second])).toEqual(
      expect.arrayContaining([
        "Duplicate popularityRank 1: doi-first and doi-second",
        "Duplicate DOI 10.5281/zenodo.25167682: doi-first and doi-second",
      ]),
    );
  });

  it("keeps declared publication images present and dimensionally accurate", async () => {
    for (const publication of publications) {
      for (const image of getPublicationImages(publication)) {
        const filePath = path.join(
          process.cwd(),
          "public",
          image.src.replace(/^\/+/, ""),
        );
        await access(filePath);
        const metadata = await sharp(filePath).metadata();

        expect(metadata.width, image.src).toBe(image.width);
        expect(metadata.height, image.src).toBe(image.height);
      }
    }
  });

  it("represents paperback and hardcover bindings across multi-format volumes", () => {
    const expectedStatuses = {
      "basisgrammatica-bohairisch-koptisch": "forthcoming",
      "complex-verb-constructions-coptic": "published",
      "parallel-paradigms-coptic": "published",
      "tales-and-legends-reader": "forthcoming",
    } as const;

    for (const [id, expectedStatus] of Object.entries(expectedStatuses)) {
      const work = getPublicationById(id)!;
      expect(work.status, id).toBe(expectedStatus);
      expect(getPublicationBindings(work), id).toEqual([
        "paperback",
        "hardcover",
      ]);
      expect(
        getPublicationImages(work).map((image) => image.role),
        id,
      ).toEqual(["front-cover", "back-cover", "mockup-3d"]);
    }

    const cvcc = getPublicationById("complex-verb-constructions-coptic")!;
    expect(
      getPublicationPurchaseLinks(cvcc).map(({ binding, link }) => [
        binding,
        link.url,
      ]),
    ).toEqual([
      ["paperback", "https://www.amazon.com/dp/B0HP24MGHM"],
      ["hardcover", "https://www.amazon.com/dp/B0HP5JCKLP"],
    ]);
    expect(cvcc.repositories).toEqual([
      {
        platform: "academia",
        url: "https://www.academia.edu/183148762",
      },
      {
        platform: "zenodo",
        url: "https://doi.org/10.5281/zenodo.24942013",
      },
      {
        platform: "researchgate",
        url: "https://www.researchgate.net/publication/418990391",
      },
    ]);

    const pp = getPublicationById("parallel-paradigms-coptic")!;
    expect(pp.editions?.[0]?.publicationDate).toBe("2026");
    expect(
      pp.reviews?.map((review) => [review.author, review.countryCode]),
    ).toEqual([
      ["Mark Soliman", "US"],
      ["Daniel Girgis", "US"],
      ["Sameh Younan", "AU"],
    ]);
    expect(formatPublicationCountry("US", "en")).toBe("United States");
    expect(formatPublicationCountry("US", "nl")).toBe("Verenigde Staten");
    expect(formatPublicationCountry("AU", "en")).toBe("Australia");
    expect(formatPublicationCountry("AU", "nl")).toBe("Australië");
    expect(formatPublicationDate("2026-12-20", "en")).toBe("20 December 2026");
    expect(formatPublicationDate("2026-12-20", "nl")).toBe("20 december 2026");
    expect(
      getPublicationPurchaseLinks(pp).map(({ binding, link }) => [
        binding,
        link.url,
      ]),
    ).toEqual([
      ["paperback", "https://www.amazon.com/dp/B0H882L1T2"],
      ["hardcover", "https://www.amazon.com/dp/B0HGBSNDPS"],
    ]);
    expect(pp.repositories).toEqual([
      {
        platform: "academia",
        url: "https://www.academia.edu/172769265",
      },
      {
        platform: "zenodo",
        url: "https://doi.org/10.5281/zenodo.24220084",
      },
      {
        platform: "researchgate",
        url: "https://www.researchgate.net/publication/418991228",
      },
    ]);

    const publication = getPublicationById(
      "basisgrammatica-bohairisch-koptisch",
    )!;
    expect(getPublicationYear(publication)).toBe("2027");
    expect(getPublicationImage(publication, "front-cover")?.src).toBe(
      "/publications/basisgrammatica-bohairisch-koptisch/front-cover.webp",
    );
    expect(
      getPublicationImage(publication, "mockup-3d", "paperback")?.src,
    ).toBe(
      "/publications/basisgrammatica-bohairisch-koptisch/mockup-paperback.webp",
    );
  });

  it("indexes contributors, ISBNs, DOIs, publishers, and catalog identifiers", () => {
    const publication = getPublicationById(
      "basisgrammatica-bohairisch-koptisch",
    );
    const searchText = buildPublicationSearchText(publication!, "nl");

    expect(searchText).toContain("jacques van der vliet");
    expect(searchText).toContain("0009-0006-1495-2127");
    expect(searchText).toContain("9798397143721");
    expect(searchText).toContain("10.5281/zenodo.25485387");
    expect(searchText).toContain("coptic compass");
    expect(searchText).toContain("syracuse/22087911");
  });

  it("sorts by explicit popularity rank by default and supports A-Z title sort", () => {
    expect(
      sortPublicationsForCatalog(publications, "en").map((item) => item.id),
    ).toEqual([
      "parallel-paradigms-coptic",
      "complex-verb-constructions-coptic",
      "coptic-compass-initiative-for-coptic-revival",
      "bohairic-coptic-alphabet-worksheet",
      "holy-bible-coptic",
      "tales-and-legends-reader",
      "basisgrammatica-bohairisch-koptisch",
      "bohairisch-nederlands-woordenboek",
      "speak-with-us-coptic-curriculum",
    ]);

    const sample = (
      [
        ["forthcoming-a", "Alpha Reader", "forthcoming", 3],
        ["published-z", "Zeta Grammar", "published", 2],
        ["published-b", "Beta Lexicon", "published", 1],
      ] as const
    ).map(
      ([id, title, status, popularityRank]): Publication => ({
        description: { en: title, nl: title },
        id,
        lang: "EN",
        popularityRank,
        status,
        title,
      }),
    );

    expect(
      sortPublicationsForCatalog(sample, "en", "title").map((item) => item.id),
    ).toEqual(["published-b", "published-z", "forthcoming-a"]);
  });

  it("builds localized volume badges from explicit series metadata", () => {
    const grammar = getPublicationById("basisgrammatica-bohairisch-koptisch");
    const reader = getPublicationById("tales-and-legends-reader");

    expect(getPublicationVolumeLabel(grammar!, "nl")).toBe("Deel I");
    expect(getPublicationVolumeLabel(grammar!, "en")).toBe("Vol. I");
    expect(getPublicationVolumeLabel(reader!, "nl")).toBe("Deel I");
    expect(buildPublicationTitle(grammar!, "nl")).toBe(
      "Inleiding tot het Bohairisch Koptisch — Basisgrammatica · Deel I",
    );
    expect(buildPublicationTitle(reader!, "en")).toBe(
      "Coptic Tales and Legends — A Parallel Bohairic–English Reader · Vol. I",
    );
    expect(getPublicationPurchaseLinks(grammar!)).toEqual([]);
  });

  it("merges multi-role primary attribution and surfaces notable human secondary credits", () => {
    const reader = getPublicationById("tales-and-legends-reader")!;
    expect(getPublicationPrimaryAttribution(reader, "en")).toMatchObject({
      label: "Editor & translator",
      names: "Kyrillos Wannes",
      roles: ["editor", "translator"],
    });
    expect(getPublicationPrimaryAttribution(reader, "nl")).toMatchObject({
      label: "Redacteur & vertaler",
      names: "Kyrillos Wannes",
    });
    expect(getPublicationHeroSecondaryCredits(reader, "en")).toEqual([]);

    const grammar = getPublicationById("basisgrammatica-bohairisch-koptisch")!;
    expect(
      getPublicationHeroSecondaryCredits(grammar, "nl").map((item) => [
        item.roleLabel,
        item.name,
        item.description,
      ]),
    ).toEqual([
      ["Redacteur", "Jacques van der Vliet", ""],
      ["Illustrator", "Mina Anton", ""],
      ["Voorwoord", "Apa Arseny", "Bisschop van Nederland en Vlaanderen"],
    ]);

    expect(getPublicationLanguageLabel("COP", "nl")).toBe("Koptisch");
    expect(getPublicationLanguageLabel("NL", "en")).toBe("Dutch");
  });

  it("parses, serializes, and counts catalog URL filter state cleanly", () => {
    const parsed = parsePublicationsUrlSearchParams(
      "?q=zenodo&type=teaching-resource&lang=EN&status=published&sort=title",
    );
    expect(parsed).toEqual({
      query: "zenodo",
      selectedKind: "teaching-resource",
      selectedLanguage: "EN",
      selectedSort: "title",
      selectedStatus: "published",
    });
    expect(serializePublicationsUrlSearchParams("", parsed)).toBe(
      "q=zenodo&type=teaching-resource&lang=EN&status=published&sort=title",
    );
    expect(
      serializePublicationsUrlSearchParams("?q=old&type=book&lang=NL", {
        query: "",
        selectedKind: "ALL",
        selectedLanguage: "ALL",
        selectedSort: "popular",
        selectedStatus: "ALL",
      }),
    ).toBe("");

    const counts = computePublicationsFacetCounts(
      publications,
      {
        query: "",
        selectedKind: "ALL",
        selectedLanguage: "ALL",
        selectedStatus: "ALL",
      },
      "en",
    );
    expect(counts.kindCounts).toEqual({
      ALL: 9,
      book: 8,
      "teaching-resource": 1,
    });
    expect(counts.statusCounts).toEqual({
      ALL: 9,
      forthcoming: 4,
      published: 5,
    });
    expect(counts.languageCounts).toEqual({
      ALL: 9,
      COP: 1,
      EN: 6,
      NL: 2,
    });
    expect(
      filterAndSortPublications(
        publications,
        {
          query: "",
          selectedKind: "teaching-resource",
          selectedLanguage: "ALL",
          selectedSort: "popular",
          selectedStatus: "ALL",
        },
        "en",
      ).map((item) => item.id),
    ).toEqual(["bohairic-coptic-alphabet-worksheet"]);
    expect(
      filterAndSortPublications(
        publications,
        {
          query: "",
          selectedKind: "ALL",
          selectedLanguage: "NL",
          selectedSort: "popular",
          selectedStatus: "ALL",
        },
        "nl",
      ).map((item) => item.id),
    ).toEqual([
      "basisgrammatica-bohairisch-koptisch",
      "bohairisch-nederlands-woordenboek",
    ]);
  });

  it("generates APA, Chicago, and BibTeX citations plus share links", () => {
    const pp = getPublicationById("parallel-paradigms-coptic")!;
    expect(buildPublicationCitation(pp, "apa", "en")).toContain(
      "Wannes, K. (2026). Parallel Paradigms of Bohairic and Sahidic Coptic. Coptic Compass. https://doi.org/10.5281/zenodo.24220084",
    );
    expect(buildPublicationCitation(pp, "chicago", "en")).toContain(
      "Wannes, Kyrillos. Parallel Paradigms of Bohairic and Sahidic Coptic. Antwerp, Belgium: Coptic Compass, 2026.",
    );
    expect(buildPublicationCitation(pp, "bibtex", "en")).toContain(
      "@book{wannes2026parallel,",
    );

    const worksheet = getPublicationById("bohairic-coptic-alphabet-worksheet")!;
    const worksheetBibtex = buildPublicationCitation(worksheet, "bibtex", "en");
    expect(worksheetBibtex).toContain("@misc{wannes2026bohairic,");
    expect(worksheetBibtex).toContain(
      "note = {Open-access teaching resource, 2 pp.},",
    );

    const payload = buildPublicationSharePayload(pp, "en");
    expect(payload.url).toBe(
      "https://www.copticcompass.com/en/publications/parallel-paradigms-coptic",
    );
    expect(buildPublicationShareLinks(payload).x).toContain(
      encodeURIComponent(payload.url),
    );
  });

  it("validates curated reader reviews on publications", () => {
    const sample: Publication = {
      id: "reviewed-work",
      popularityRank: 1,
      title: "Reviewed Work",
      lang: "EN",
      status: "published",
      description: { en: "Description", nl: "Beschrijving" },
      images: [
        {
          id: "front",
          role: "front-cover",
          src: "/publications/reviewed-work/front-cover.webp",
          alt: { en: "Front", nl: "Voor" },
          width: 100,
          height: 150,
        },
      ],
      reviews: [
        {
          id: "dup",
          author: "",
          countryCode: "usa",
          rating: 5,
          title: "",
          date: "2026-02-30",
          lang: "en",
          blocks: [],
        },
        {
          id: "dup",
          author: "Reader",
          countryCode: "US",
          rating: 5,
          title: "Valid title",
          date: "2026-11-17",
          lang: "en",
          blocks: [{ type: "list", items: [""] }],
        },
      ],
    };

    expect(validatePublications([sample])).toEqual(
      expect.arrayContaining([
        expect.stringContaining("duplicate review id dup"),
        expect.stringContaining("review author is required"),
        expect.stringContaining("invalid review country code usa"),
        expect.stringContaining("review title is required"),
        expect.stringContaining("invalid review date 2026-02-30"),
        expect.stringContaining(
          "review must contain at least one content block",
        ),
        expect.stringContaining("review list must contain non-empty items"),
      ]),
    );
  });
});
