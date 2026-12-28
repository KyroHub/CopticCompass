import { getLocalizedPath } from "@/lib/locale";
import type { Language } from "@/types/i18n";

export type LanguageBadge = "COP" | "NL" | "EN";
export type PublicationKind = "book" | "teaching-resource";
export type PublicationStatus = "published" | "forthcoming";
type PublicationAvailabilityTag = "blocked";
export type PublicationSortOrder = "popular" | "title";
export type PublicationContributorRole =
  | "author"
  | "editor"
  | "compiler"
  | "illustrator"
  | "foreword"
  | "cover-design"
  | "typesetting"
  | "translator";
export type PublicationBinding =
  | "paperback"
  | "hardcover"
  | "ebook"
  | "digital"
  | "pdf";
export type PublicationLinkKind = "purchase" | "reference";
export type PublicationRepositoryPlatform =
  | "academia"
  | "zenodo"
  | "researchgate";
export type PublicationImageRole =
  | "front-cover"
  | "mockup-3d"
  | "back-cover"
  | "interior";

export type LocalizedPublicationText = Partial<Record<Language, string>>;

export interface PublicationContributor {
  name: string;
  role: PublicationContributorRole;
  entityType?: "Person" | "Organization";
  orcid?: string;
  description?: LocalizedPublicationText;
}

interface PublicationPlace {
  city: LocalizedPublicationText;
  country: LocalizedPublicationText;
}

export interface PublicationPublisher {
  name: string;
  url?: string;
  location?: PublicationPlace;
}

export interface PublicationLink {
  kind: PublicationLinkKind;
  url: string;
  retailer?: string;
  market?: string;
  unavailable?: boolean;
}

interface PublicationAvailabilityNotice {
  tag: PublicationAvailabilityTag;
  note: Record<Language, string>;
}

export interface PublicationRepositoryLink {
  platform: PublicationRepositoryPlatform;
  url: string;
}

interface PublicationDimensions {
  width: number;
  thickness?: number;
  height: number;
  unit: "mm";
}

interface PublicationFormat {
  id: string;
  binding: PublicationBinding;
  isbn13?: string;
  pageCount?: number;
  dimensions?: PublicationDimensions;
  links?: PublicationLink[];
}

export interface PublicationEdition {
  id: string;
  editionNumber?: number;
  statement: LocalizedPublicationText;
  publicationDate?: string;
  publicationPlace?: PublicationPlace;
  formats: PublicationFormat[];
}

export interface PublicationCatalogRecord {
  authority: string;
  url: string;
  identifier?: string;
  recordedAt?: string;
  label?: LocalizedPublicationText;
}

export interface PublicationRights {
  copyrightYear: number;
  holder: string;
  holderType?: "Person" | "Organization";
  usageStatement?: LocalizedPublicationText;
  notice?: LocalizedPublicationText;
  permissionsContact?: {
    email?: string;
    url?: string;
  };
}

export interface PublicationImage {
  id: string;
  role: PublicationImageRole;
  src: string;
  alt: LocalizedPublicationText;
  label?: LocalizedPublicationText;
  width: number;
  height: number;
  editionId?: string;
  formatId?: string;
}

export type PublicationReviewBlock =
  | { type: "paragraph"; text: string }
  | { type: "list"; items: readonly string[] };

export interface PublicationReview {
  id: string;
  author: string;
  countryCode: string;
  rating: 1 | 2 | 3 | 4 | 5;
  title: string;
  date: string;
  lang: "en" | "nl" | "cop";
  blocks: readonly PublicationReviewBlock[];
}

export interface Publication {
  id: string;
  kind?: PublicationKind;
  popularityRank: number;
  title: string;
  subtitle?: string;
  lang: LanguageBadge;
  images?: PublicationImage[];
  status: PublicationStatus;
  openAccess?: boolean;
  description: Record<Language, string>;
  doi?: string;
  relatedIds?: readonly string[];
  contributors?: PublicationContributor[];
  publisher?: PublicationPublisher;
  series?: {
    title?: string;
    volumeNumber?: string;
    numberOfVolumes?: number;
  };
  editions?: PublicationEdition[];
  links?: PublicationLink[];
  repositories?: PublicationRepositoryLink[];
  catalogRecords?: PublicationCatalogRecord[];
  availabilityNotice?: PublicationAvailabilityNotice;
  reviews?: PublicationReview[];
  rights?: PublicationRights;
}

interface PublicationPurchaseLink {
  binding?: PublicationBinding;
  edition?: PublicationEdition;
  format?: PublicationFormat;
  link: PublicationLink;
}

const KYRILLOS_WANNES = {
  entityType: "Person",
  name: "Kyrillos Wannes",
  orcid: "0009-0006-1495-2127",
} as const;

const ANTWERP_BELGIUM: PublicationPlace = {
  city: { en: "Antwerp", nl: "Antwerpen" },
  country: { en: "Belgium", nl: "België" },
};

const COPTIC_COMPASS: PublicationPublisher = {
  name: "Coptic Compass",
  url: "https://www.copticcompass.com",
  location: ANTWERP_BELGIUM,
};

export const publications: Publication[] = [
  {
    id: "holy-bible-coptic",
    popularityRank: 5,
    title: "The Holy Bible in Bohairic Coptic",
    subtitle:
      "Old and New Testaments According to the Canon of the Coptic Orthodox Church",
    lang: "COP",
    status: "published",
    doi: "10.5281/zenodo.24224755",
    images: [
      {
        id: "front-cover-paperback",
        role: "front-cover",
        src: "/publications/holy-bible-coptic/front-cover.webp",
        alt: {
          en: "Front cover of The Holy Bible in Bohairic Coptic",
          nl: "Voorkant van The Holy Bible in Bohairic Coptic",
        },
        width: 1200,
        height: 1800,
        editionId: "first-edition",
        formatId: "paperback",
      },
      {
        id: "back-cover-paperback",
        role: "back-cover",
        src: "/publications/holy-bible-coptic/back-cover.webp",
        alt: {
          en: "Back cover of The Holy Bible in Bohairic Coptic",
          nl: "Achterkant van The Holy Bible in Bohairic Coptic",
        },
        width: 1200,
        height: 1800,
        editionId: "first-edition",
        formatId: "paperback",
      },
      {
        id: "mockup-paperback",
        role: "mockup-3d",
        src: "/publications/holy-bible-coptic/mockup-paperback.webp",
        alt: {
          en: "Three-dimensional paperback mockup of The Holy Bible in Bohairic Coptic",
          nl: "Driedimensionale paperbackmock-up van The Holy Bible in Bohairic Coptic",
        },
        width: 1800,
        height: 1726,
        editionId: "first-edition",
        formatId: "paperback",
      },
    ],
    description: {
      en: "A landmark single-volume reader’s edition of the surviving Bohairic Coptic Scriptures across the seventy-four-book canon of the Coptic Orthodox Church, complete with textual reference appendices and clear Bohairic typesetting.",
      nl: "Een baanbrekende eendelige lezerseditie van de overgeleverde Bohairisch-Koptische Schrift volgens de vierenzeventigdelige canon van de Koptisch-Orthodoxe Kerk, compleet met tekstkritische bijlagen en helder Bohairisch zetwerk.",
    },
    contributors: [
      {
        entityType: "Organization",
        name: "SSACS",
        role: "editor",
      },
      {
        entityType: "Organization",
        name: "Coptic Compass",
        role: "editor",
      },
      {
        entityType: "Organization",
        name: "Coptic Compass",
        role: "cover-design",
      },
      {
        entityType: "Organization",
        name: "Coptic Compass",
        role: "typesetting",
      },
    ],
    publisher: COPTIC_COMPASS,
    editions: [
      {
        id: "first-edition",
        editionNumber: 1,
        statement: { en: "First edition", nl: "Eerste editie" },
        publicationDate: "2026",
        publicationPlace: ANTWERP_BELGIUM,
        formats: [
          {
            id: "paperback",
            binding: "paperback",
            isbn13: "9798166351128",
            dimensions: {
              width: 155.96,
              thickness: 46.86,
              height: 233.93,
              unit: "mm",
            },
            links: [
              {
                kind: "purchase",
                market: "US",
                retailer: "Amazon.com",
                unavailable: true,
                url: "https://www.amazon.com/dp/B0HPR3PM7N",
              },
            ],
          },
        ],
      },
    ],
    repositories: [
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
    ],
    availabilityNotice: {
      tag: "blocked",
      note: {
        en: "The Amazon print listing remained live for roughly two weeks after release before being blocked: because Amazon does not support Coptic as a publication language, the edition had to be registered under English metadata even though the volume—aside from its bibliography—is almost entirely in Bohairic Coptic.",
        nl: "De gedrukte uitgave op Amazon bleef na verschijning ongeveer twee weken beschikbaar voordat zij werd geblokkeerd: omdat Amazon het Koptisch niet als publicatietaal ondersteunt, moest het werk onder Engelse metadata worden geregistreerd, hoewel het boek—op de bibliografie na—nagenoeg volledig in het Bohairisch Koptisch is gesteld.",
      },
    },
  },
  {
    id: "basisgrammatica-bohairisch-koptisch",
    popularityRank: 7,
    title: "Inleiding tot het Bohairisch Koptisch",
    subtitle: "Basisgrammatica",
    lang: "NL",
    status: "forthcoming",
    doi: "10.5281/zenodo.25485387",
    relatedIds: [
      "bohairic-coptic-alphabet-worksheet",
      "bohairisch-nederlands-woordenboek",
    ],
    images: [
      {
        id: "front-cover-paperback",
        role: "front-cover",
        src: "/publications/basisgrammatica-bohairisch-koptisch/front-cover.webp",
        alt: {
          en: "Front cover of Inleiding tot het Bohairisch Koptisch: Basisgrammatica",
          nl: "Voorkant van Inleiding tot het Bohairisch Koptisch: Basisgrammatica",
        },
        width: 1391,
        height: 1800,
        editionId: "first-edition",
        formatId: "paperback",
      },
      {
        id: "back-cover-paperback",
        role: "back-cover",
        src: "/publications/basisgrammatica-bohairisch-koptisch/back-cover.webp",
        alt: {
          en: "Back cover of Inleiding tot het Bohairisch Koptisch: Basisgrammatica",
          nl: "Achterkant van Inleiding tot het Bohairisch Koptisch: Basisgrammatica",
        },
        width: 1392,
        height: 1800,
        editionId: "first-edition",
        formatId: "paperback",
      },
      {
        id: "mockup-paperback",
        role: "mockup-3d",
        src: "/publications/basisgrammatica-bohairisch-koptisch/mockup-paperback.webp",
        alt: {
          en: "Three-dimensional paperback mockup of Inleiding tot het Bohairisch Koptisch: Basisgrammatica",
          nl: "Driedimensionale paperbackmock-up van Inleiding tot het Bohairisch Koptisch: Basisgrammatica",
        },
        width: 1800,
        height: 1726,
        editionId: "first-edition",
        formatId: "paperback",
      },
    ],
    description: {
      en: "A foundational Dutch-language coursebook guiding learners through twelve progressive lessons with exercises, a complete answer key, grammar summary tables, and a Bohairic–Dutch dictionary.",
      nl: "Een fundamenteel Nederlandstalig leer- en werkboek dat studenten door twaalf opbouwende lessen leidt met oefeningen, een volledige antwoordsleutel, grammaticale overzichtstabellen en een Bohairisch-Nederlands woordenboek.",
    },
    contributors: [
      { ...KYRILLOS_WANNES, role: "author" },
      {
        entityType: "Person",
        name: "Jacques van der Vliet",
        role: "editor",
      },
      {
        entityType: "Person",
        name: "Mina Anton",
        role: "illustrator",
      },
      {
        description: {
          en: "Bishop of the Netherlands and Flanders",
          nl: "Bisschop van Nederland en Vlaanderen",
        },
        entityType: "Person",
        name: "Apa Arseny",
        role: "foreword",
      },
      {
        entityType: "Organization",
        name: "Coptic Compass",
        role: "cover-design",
      },
    ],
    publisher: COPTIC_COMPASS,
    series: {
      volumeNumber: "I",
    },
    editions: [
      {
        id: "first-edition",
        editionNumber: 1,
        statement: { en: "First edition", nl: "Eerste editie" },
        publicationDate: "2027",
        publicationPlace: ANTWERP_BELGIUM,
        formats: [
          {
            id: "paperback",
            binding: "paperback",
            isbn13: "9798397143721",
            dimensions: {
              width: 215.9,
              thickness: 22.19,
              height: 279.4,
              unit: "mm",
            },
          },
          {
            id: "hardcover",
            binding: "hardcover",
            isbn13: "9798863142357",
            dimensions: {
              width: 209.55,
              thickness: 26.99,
              height: 279.4,
              unit: "mm",
            },
          },
        ],
      },
    ],
    catalogRecords: [
      {
        authority: "Koninklijke Bibliotheek van België",
        identifier: "SYRACUSE/22087911",
        label: {
          en: "Registration (January 2024)",
          nl: "Aangifte (januari 2024)",
        },
        recordedAt: "2024-01",
        url: "https://opac.kbr.be/LIBRARY/doc/SYRACUSE/22087911",
      },
    ],
    rights: {
      copyrightYear: 2026,
      holder: "Kyrillos Wannes",
      permissionsContact: {
        url: "/contact",
      },
    },
  },
  {
    id: "bohairisch-nederlands-woordenboek",
    popularityRank: 8,
    title: "Bohairisch–Nederlands Woordenboek",
    subtitle: "Een Beknopt Lexicon van het Koptisch",
    lang: "NL",
    status: "forthcoming",
    images: [
      {
        id: "front-cover-provisional",
        role: "front-cover",
        src: "/publications/bohairisch-nederlands-woordenboek/front-cover.webp",
        alt: {
          en: "Provisional front cover of Bohairisch–Nederlands Woordenboek: Een Beknopt Lexicon van het Koptisch",
          nl: "Voorlopig voorplat van Bohairisch–Nederlands Woordenboek: Een Beknopt Lexicon van het Koptisch",
        },
        width: 1253,
        height: 1800,
      },
    ],
    description: {
      en: "A forthcoming concise Bohairic-to-Dutch lexicon focused on practical reference use for students and researchers of Coptic.",
      nl: "Een aankomend beknopt Bohairisch-Nederlands lexicon, gericht op praktisch naslagwerk voor studenten en onderzoekers van het Koptisch.",
    },
    contributors: [{ ...KYRILLOS_WANNES, role: "author" }],
  },
  {
    id: "complex-verb-constructions-coptic",
    popularityRank: 2,
    title: "Complex Verb Constructions in Coptic",
    subtitle:
      "Lexical and Morphological Perspectives from Bohairic and Sahidic",
    lang: "EN",
    status: "published",
    doi: "10.5281/zenodo.24942013",
    images: [
      {
        id: "front-cover-paperback",
        role: "front-cover",
        src: "/publications/complex-verb-constructions-coptic/front-cover.webp",
        alt: {
          en: "Front cover of Complex Verb Constructions in Coptic",
          nl: "Voorkant van Complex Verb Constructions in Coptic",
        },
        width: 1253,
        height: 1800,
        editionId: "first-edition",
        formatId: "paperback",
      },
      {
        id: "back-cover-paperback",
        role: "back-cover",
        src: "/publications/complex-verb-constructions-coptic/back-cover.webp",
        alt: {
          en: "Back cover of Complex Verb Constructions in Coptic",
          nl: "Achterkant van Complex Verb Constructions in Coptic",
        },
        width: 1253,
        height: 1800,
        editionId: "first-edition",
        formatId: "paperback",
      },
      {
        id: "mockup-paperback",
        role: "mockup-3d",
        src: "/publications/complex-verb-constructions-coptic/mockup-paperback.webp",
        alt: {
          en: "Three-dimensional paperback mockup of Complex Verb Constructions in Coptic",
          nl: "Driedimensionale paperbackmock-up van Complex Verb Constructions in Coptic",
        },
        width: 1800,
        height: 1726,
        editionId: "first-edition",
        formatId: "paperback",
      },
    ],
    description: {
      en: "A typological study of Coptic verbal states, ablaut classes, and the fourteen primary help-verbs in Bohairic and Sahidic, with appendices on construct participles, compounds, lexicon design, and pronunciation.",
      nl: "Een typologische studie van Koptische werkwoordstoestanden, ablautklassen en de veertien primaire hulpwerkwoorden in het Bohairisch en Sahidisch, met bijlagen over constructparticipia, samenstellingen, lexiconontwerp en uitspraak.",
    },
    contributors: [
      { ...KYRILLOS_WANNES, role: "author" },
      {
        entityType: "Organization",
        name: "Coptic Compass",
        role: "cover-design",
      },
      {
        entityType: "Organization",
        name: "Coptic Compass",
        role: "typesetting",
      },
    ],
    publisher: COPTIC_COMPASS,
    editions: [
      {
        id: "first-edition",
        editionNumber: 1,
        statement: { en: "First edition", nl: "Eerste editie" },
        publicationDate: "2026",
        publicationPlace: ANTWERP_BELGIUM,
        formats: [
          {
            id: "paperback",
            binding: "paperback",
            isbn13: "9798857492116",
            dimensions: {
              width: 169.9,
              thickness: 11.21,
              height: 244.1,
              unit: "mm",
            },
            links: [
              {
                kind: "purchase",
                market: "US",
                retailer: "Amazon.com",
                url: "https://www.amazon.com/dp/B0HP24MGHM",
              },
            ],
          },
          {
            id: "hardcover",
            binding: "hardcover",
            isbn13: "9798162327233",
            dimensions: {
              width: 177.8,
              thickness: 13.12,
              height: 254,
              unit: "mm",
            },
            links: [
              {
                kind: "purchase",
                market: "US",
                retailer: "Amazon.com",
                url: "https://www.amazon.com/dp/B0HP5JCKLP",
              },
            ],
          },
        ],
      },
    ],
    repositories: [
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
    ],
    rights: {
      copyrightYear: 2026,
      holder: "Kyrillos Wannes",
      permissionsContact: {
        email: "copticcompass.app@gmail.com",
        url: "/contact",
      },
    },
  },
  {
    id: "parallel-paradigms-coptic",
    popularityRank: 1,
    title: "Parallel Paradigms of Bohairic and Sahidic Coptic",
    lang: "EN",
    status: "published",
    doi: "10.5281/zenodo.24220084",
    images: [
      {
        id: "front-cover-paperback",
        role: "front-cover",
        src: "/publications/parallel-paradigms-coptic/front-cover.webp",
        alt: {
          en: "Front cover of Parallel Paradigms of Bohairic and Sahidic Coptic",
          nl: "Voorkant van Parallel Paradigms of Bohairic and Sahidic Coptic",
        },
        width: 1253,
        height: 1800,
        editionId: "first-edition",
        formatId: "paperback",
      },
      {
        id: "back-cover-paperback",
        role: "back-cover",
        src: "/publications/parallel-paradigms-coptic/back-cover.webp",
        alt: {
          en: "Back cover of Parallel Paradigms of Bohairic and Sahidic Coptic",
          nl: "Achterkant van Parallel Paradigms of Bohairic and Sahidic Coptic",
        },
        width: 1228,
        height: 1800,
        editionId: "first-edition",
        formatId: "paperback",
      },
      {
        id: "mockup-paperback",
        role: "mockup-3d",
        src: "/publications/parallel-paradigms-coptic/mockup-paperback.webp",
        alt: {
          en: "Three-dimensional paperback mockup of Parallel Paradigms of Bohairic and Sahidic Coptic",
          nl: "Driedimensionale paperbackmock-up van Parallel Paradigms of Bohairic and Sahidic Coptic",
        },
        width: 1800,
        height: 1726,
        editionId: "first-edition",
        formatId: "paperback",
      },
    ],
    description: {
      en: "Side-by-side reference tables mapping phonological correspondences and the complete nominal, pronominal, and verbal systems of Bohairic and Sahidic Coptic, crowned by a dual-dialect chrestomathy.",
      nl: "Overzichtelijke vergelijkingstabellen met fonologische correspondenties en het volledige nominale, pronominale en verbale systeem van het Bohairisch en Sahidisch Koptisch, bekroond met een tweetalige chrestomathie.",
    },
    contributors: [
      { ...KYRILLOS_WANNES, role: "author" },
      {
        entityType: "Organization",
        name: "Coptic Compass",
        role: "cover-design",
      },
      {
        entityType: "Organization",
        name: "Coptic Compass",
        role: "typesetting",
      },
    ],
    publisher: COPTIC_COMPASS,
    editions: [
      {
        id: "first-edition",
        editionNumber: 1,
        statement: { en: "First edition", nl: "Eerste editie" },
        publicationDate: "2026",
        publicationPlace: ANTWERP_BELGIUM,
        formats: [
          {
            id: "paperback",
            binding: "paperback",
            isbn13: "9798184913094",
            dimensions: {
              width: 169.9,
              thickness: 9.27,
              height: 244.1,
              unit: "mm",
            },
            links: [
              {
                kind: "purchase",
                market: "US",
                retailer: "Amazon.com",
                url: "https://www.amazon.com/dp/B0H882L1T2",
              },
            ],
          },
          {
            id: "hardcover",
            binding: "hardcover",
            isbn13: "9798194045839",
            dimensions: {
              width: 177.8,
              thickness: 11.18,
              height: 254,
              unit: "mm",
            },
            links: [
              {
                kind: "purchase",
                market: "US",
                retailer: "Amazon.com",
                url: "https://www.amazon.com/dp/B0HGBSNDPS",
              },
            ],
          },
        ],
      },
    ],
    repositories: [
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
    ],
    reviews: [
      {
        id: "mark-soliman-2026-12-20",
        author: "Mark Soliman",
        countryCode: "US",
        rating: 5,
        title: "ⲟⲩϫⲱⲙ ⲉⲛⲉⲥⲱϥ!",
        date: "2026-12-20",
        lang: "en",
        blocks: [
          {
            type: "paragraph",
            text: "Incredibly useful reference! Great for someone looking to learn both the Bohairic and Sahidic dialects",
          },
        ],
      },
      {
        id: "daniel-girgis-2026-11-17",
        author: "Daniel Girgis",
        countryCode: "US",
        rating: 5,
        title: "For a Revival of Coptic!",
        date: "2026-11-17",
        lang: "en",
        blocks: [
          {
            type: "paragraph",
            text: "Parallel Paradigms has proven to be a great resource for me as a Coptic enthusiast and researcher. The side by side comparisons make it easy to follow the innate thought process and developments of this ancient language; the gathering of the comparative reading exercises is of significant value. Charts are the way to go!",
          },
          {
            type: "list",
            items: [
              "I appreciate the distinction made between Greek ⲩ and Coptic ⲟⲩ for the purposes of this work! (Would have liked to see the Coptic names for the letters in the alphabet though)",
              "I personally prefer an older/less complex use of the ϫⲓⲛⲕⲓⲙ",
              "Section on numbers is quite helpful, especially with the epact symbols included!",
              "Charts are comprehensive and clear!",
            ],
          },
          {
            type: "paragraph",
            text: "Most importantly, I'd like to acknowledge the author's passion for the growth and revival of our ancestral language. As a people, and as a Church, the Copts are in dire need of embodying the tradition of their fathers—knowing their language is step one in unlocking their mind, their understanding, their literature, their music, and ultimately their worship!",
          },
        ],
      },
      {
        id: "sameh-younan-2026-11-17",
        author: "Sameh Younan",
        countryCode: "AU",
        rating: 5,
        title: "At the forefront of the revolution",
        date: "2026-11-17",
        lang: "en",
        blocks: [
          {
            type: "paragraph",
            text: "Let's be frank: if we were to think of academia as the Milky Way, Coptic grammar would be just a small star in the bottom-left corner that no one pays much attention to. And yet, over the last few years, we've seen a quietly growing number of exceptionally talented Copts producing groundbreaking print and digital resources that are making it increasingly easy for the study of Coptic to flourish.",
          },
          {
            type: "paragraph",
            text: "One of these people is Kyrillos Wannes. Kyrillos brings a unique combination of talents that has placed him at the forefront of this quiet revolution. For a start, Kyrillos is a polyglot. English may not be his first language, but he isn't merely fluent in it; he also appears to command the precise academic linguistic English that Ariel Shisha-Halevy employs in his books. Beyond that, Kyrillos is highly proficient in IT and AI, as we can see from his Coptic Compass.",
          },
          {
            type: "paragraph",
            text: "Perhaps most importantly, however, he possesses a remarkable ability to network with both leading academics and the general laity. In many ways, he acts as the user interface between the back end of heavyweight Coptic academia and the front end of ordinary people who are just beginning to develop an interest in the language.",
          },
          {
            type: "paragraph",
            text: 'And so, we come to the first of Kyrillos\' books. This volume presents a concise, side-by-side comparison of grammatical constructions, featuring Bohairic on one side and Sahidic on the other. I really have to emphasize the word concise, as it highlights another of Kyrillos\' talents: graphic design. He makes it remarkably easy to spot the differences between Sahidic and Bohairic without even needing to turn the page. This makes it much easier for someone like myself—who is far more familiar with Bohairic and still experiences that "this looks really weird" reaction (or, as Kyrillos would put it, "cognitive friction") when looking at Sahidic—to make sense of Sahidic grammar.',
          },
          {
            type: "paragraph",
            text: "Furthermore, Kyrillos is up to date with the latest academic terminology for Coptic grammatical constructions. As a result, his book occupies a unique space: it is academically rigorous while remaining entirely accessible to the laity.",
          },
          {
            type: "paragraph",
            text: "Overall, this is a most welcome addition to the quiet Coptic revolution. I suspect many learners will develop a sentimental fondness for it as they deepen their appreciation and understanding of the language, and that it will forever keep a special place in the Coptic Grammar section of their bookshelves.",
          },
        ],
      },
    ],
    rights: {
      copyrightYear: 2026,
      holder: "Kyrillos Wannes",
      permissionsContact: {
        email: "copticcompass.app@gmail.com",
        url: "/contact",
      },
    },
  },
  {
    id: "tales-and-legends-reader",
    popularityRank: 6,
    title: "Coptic Tales and Legends",
    subtitle: "A Parallel Bohairic–English Reader",
    lang: "EN",
    status: "forthcoming",
    doi: "10.5281/zenodo.24336006",
    images: [
      {
        id: "front-cover-paperback",
        role: "front-cover",
        src: "/publications/tales-and-legends-reader/front-cover.webp",
        alt: {
          en: "Front cover of Coptic Tales and Legends: A Parallel Bohairic–English Reader, Volume I",
          nl: "Voorkant van Coptic Tales and Legends: A Parallel Bohairic–English Reader, Volume I",
        },
        width: 1253,
        height: 1800,
        editionId: "first-edition",
        formatId: "paperback",
      },
      {
        id: "back-cover-paperback",
        role: "back-cover",
        src: "/publications/tales-and-legends-reader/back-cover.webp",
        alt: {
          en: "Back cover of Coptic Tales and Legends: A Parallel Bohairic–English Reader, Volume I",
          nl: "Achterkant van Coptic Tales and Legends: A Parallel Bohairic–English Reader, Volume I",
        },
        width: 1253,
        height: 1800,
        editionId: "first-edition",
        formatId: "paperback",
      },
      {
        id: "mockup-paperback",
        role: "mockup-3d",
        src: "/publications/tales-and-legends-reader/mockup-paperback.webp",
        alt: {
          en: "Three-dimensional paperback mockup of Coptic Tales and Legends: A Parallel Bohairic–English Reader, Volume I",
          nl: "Driedimensionale paperbackmock-up van Coptic Tales and Legends: A Parallel Bohairic–English Reader, Volume I",
        },
        width: 1800,
        height: 1726,
        editionId: "first-edition",
        formatId: "paperback",
      },
    ],
    description: {
      en: "Freshly re-edited Bohairic martyr acts —Apa Isaac of Tiphre, Apa Lakarōn of Tjeli, and Apa Anub of Naēsi— paired with synchronized facing-page English translations, critical and scriptural apparatus, a full Bohairic–English dictionary, and regional maps.",
      nl: "Nieuw uitgegeven Bohairische martelaarsakten —Apa Isaak van Tiphre, Apa Lakarōn van Tjeli en Apa Anub van Naēsi— voorzien van gesynchroniseerde Engelse vertalingen op tegenoverliggende pagina’s, een tekstkritisch en bijbels apparaat, een volledig Bohairisch-Engels woordenboek en regionale kaarten.",
    },
    contributors: [
      { ...KYRILLOS_WANNES, role: "editor" },
      { ...KYRILLOS_WANNES, role: "translator" },
      {
        entityType: "Organization",
        name: "Coptic Compass",
        role: "cover-design",
      },
      {
        entityType: "Organization",
        name: "Coptic Compass",
        role: "typesetting",
      },
    ],
    publisher: COPTIC_COMPASS,
    series: {
      volumeNumber: "I",
    },
    editions: [
      {
        id: "first-edition",
        editionNumber: 1,
        statement: { en: "First edition", nl: "Eerste editie" },
        publicationDate: "2027",
        publicationPlace: ANTWERP_BELGIUM,
        formats: [
          {
            id: "paperback",
            binding: "paperback",
            isbn13: "9798143779433",
            dimensions: {
              width: 169.9,
              thickness: 13.21,
              height: 244.1,
              unit: "mm",
            },
          },
          {
            id: "hardcover",
            binding: "hardcover",
            isbn13: "9798146653204",
          },
        ],
      },
    ],
    rights: {
      copyrightYear: 2027,
      holder: "Kyrillos Wannes",
      permissionsContact: {
        email: "copticcompass.app@gmail.com",
        url: "/contact",
      },
    },
  },
  {
    id: "coptic-compass-initiative-for-coptic-revival",
    popularityRank: 3,
    title: "Coptic Compass",
    subtitle: "An Initiative for Coptic Revival",
    lang: "EN",
    status: "published",
    openAccess: true,
    doi: "10.5281/zenodo.25167682",
    images: [
      {
        id: "front-cover-paperback",
        role: "front-cover",
        src: "/publications/coptic-compass-initiative-for-coptic-revival/front-cover.webp",
        alt: {
          en: "Front cover of Coptic Compass: An Initiative for Coptic Revival",
          nl: "Voorkant van Coptic Compass: An Initiative for Coptic Revival",
        },
        width: 1800,
        height: 1800,
        editionId: "first-edition",
        formatId: "paperback",
      },
      {
        id: "back-cover-paperback",
        role: "back-cover",
        src: "/publications/coptic-compass-initiative-for-coptic-revival/back-cover.webp",
        alt: {
          en: "Back cover of Coptic Compass: An Initiative for Coptic Revival",
          nl: "Achterkant van Coptic Compass: An Initiative for Coptic Revival",
        },
        width: 1800,
        height: 1800,
        editionId: "first-edition",
        formatId: "paperback",
      },
      {
        id: "mockup-paperback",
        role: "mockup-3d",
        src: "/publications/coptic-compass-initiative-for-coptic-revival/mockup-paperback.webp",
        alt: {
          en: "Three-dimensional paperback mockup of Coptic Compass: An Initiative for Coptic Revival",
          nl: "Driedimensionale paperbackmock-up van Coptic Compass: An Initiative for Coptic Revival",
        },
        width: 1800,
        height: 1726,
        editionId: "first-edition",
        formatId: "paperback",
      },
    ],
    description: {
      en: "An illustrated philological, editorial, and visual monograph introducing Coptic Compass: five millennia of the Egyptian–Coptic language, conversational Bohairic, our five-volume publishing imprint, Shenute AI, symbolic brand architecture, and scholarly apparatus.",
      nl: "Een geïllustreerde filologische, redactionele en visuele monografie over Coptic Compass: vijf millennia Egyptisch-Koptische taalgeschiedenis, gesproken Bohairisch, onze vijfdelige boekenreeks, Shenute AI, symbolische merkarchitectuur en wetenschappelijk apparaat.",
    },
    contributors: [
      { ...KYRILLOS_WANNES, role: "author" },
      {
        entityType: "Person",
        name: "Mina Anton",
        role: "illustrator",
      },
      {
        entityType: "Organization",
        name: "Coptic Compass",
        role: "cover-design",
      },
      {
        entityType: "Organization",
        name: "Coptic Compass",
        role: "typesetting",
      },
    ],
    publisher: COPTIC_COMPASS,
    editions: [
      {
        id: "first-edition",
        editionNumber: 1,
        statement: { en: "First edition", nl: "Eerste editie" },
        publicationDate: "2026",
        publicationPlace: ANTWERP_BELGIUM,
        formats: [
          {
            id: "paperback",
            binding: "paperback",
            isbn13: "9798186649748",
            dimensions: {
              width: 215.9,
              thickness: 4.29,
              height: 215.9,
              unit: "mm",
            },
            links: [
              {
                kind: "purchase",
                market: "US",
                retailer: "Amazon.com",
                url: "https://www.amazon.com/dp/B0HX9298HC",
              },
            ],
          },
          {
            id: "ebook",
            binding: "ebook",
          },
        ],
      },
    ],
    repositories: [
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
    ],
    rights: {
      copyrightYear: 2026,
      holder: "Coptic Compass",
      holderType: "Organization",
      permissionsContact: {
        email: "copticcompass.app@gmail.com",
        url: "/contact",
      },
    },
  },
  {
    id: "bohairic-coptic-alphabet-worksheet",
    kind: "teaching-resource",
    popularityRank: 4,
    title: "The Bohairic Coptic Alphabet",
    subtitle: "Handwriting and Letter-Tracing Worksheet",
    lang: "EN",
    status: "published",
    openAccess: true,
    relatedIds: [
      "basisgrammatica-bohairisch-koptisch",
      "parallel-paradigms-coptic",
    ],
    images: [
      {
        id: "page-1-a4",
        role: "front-cover",
        label: {
          en: "Page 1 (Ⲁ–Ⲟⲩ)",
          nl: "Pagina 1 (Ⲁ–Ⲟⲩ)",
        },
        src: "/publications/bohairic-coptic-alphabet-worksheet/front-cover.webp",
        alt: {
          en: "Page 1 of The Bohairic Coptic Alphabet: Handwriting and Letter-Tracing Worksheet (letters Alpha to Ou)",
          nl: "Pagina 1 van The Bohairic Coptic Alphabet: Handwriting and Letter-Tracing Worksheet (letters Alpha tot en met Ou)",
        },
        width: 1800,
        height: 2546,
        editionId: "first-edition",
        formatId: "pdf-a4",
      },
      {
        id: "page-2-a4",
        role: "interior",
        label: {
          en: "Page 2 (Ⲡ–Ϯ)",
          nl: "Pagina 2 (Ⲡ–Ϯ)",
        },
        src: "/publications/bohairic-coptic-alphabet-worksheet/page-2.webp",
        alt: {
          en: "Page 2 of The Bohairic Coptic Alphabet: Handwriting and Letter-Tracing Worksheet (letters Pi to Ti)",
          nl: "Pagina 2 van The Bohairic Coptic Alphabet: Handwriting and Letter-Tracing Worksheet (letters Pi tot en met Ti)",
        },
        width: 1800,
        height: 2546,
        editionId: "first-edition",
        formatId: "pdf-a4",
      },
    ],
    description: {
      en: "An open-access, two-page A4 handwriting and letter-tracing worksheet for beginning learners of Bohairic Coptic. All 32 letters, in majuscule and minuscule form and including the ⲞⲨ ⲟⲩ (Ou/Waw) ligature, are set on a five-line visual guide with stroke-order arrows that follow the letterforms of the Antinoou typeface, followed by two rows of dotted tracing and a free-writing row. Each letter is given with its English name as attested in Parallel Paradigms of Bohairic and Sahidic Coptic (Wannes 2026), its modern liturgical Bohairic pronunciation, and an example word with English gloss. Adapted from pp. 10–11 of Wannes, Inleiding tot het Bohairisch Koptisch: Basisgrammatica, Deel I (forthcoming, ed. J. van der Vliet). Published by Coptic Compass; free for personal and classroom study.",
      nl: "Een vrij toegankelijk (open-access) A4-schrijf- en overtrekwerkblad van twee pagina’s voor beginnende leerders van het Bohairisch Koptisch. Alle 32 letters, in majuskel- en minuskelvorm en inclusief de ligatuur ⲞⲨ ⲟⲩ (Ou/Waw), staan op een vijflijnig visueel schrijfraster met schrijfrichtingspijlen volgens de lettervormen van het lettertype Antinoou, gevolgd door twee rijen stippellijnen om over te trekken en een rij om vrij te schrijven. Elke letter wordt weergegeven met haar Engelse naam zoals geattesteerd in Parallel Paradigms of Bohairic and Sahidic Coptic (Wannes 2026), haar moderne liturgisch-Bohairische uitspraak en een voorbeeldwoord met Engelse vertaling. Bewerkt naar p. 10–11 van Wannes, Inleiding tot het Bohairisch Koptisch: Basisgrammatica, Deel I (te verschijnen, red. J. van der Vliet). Uitgegeven door Coptic Compass; vrij voor persoonlijk gebruik en onderwijs.",
    },
    contributors: [
      { ...KYRILLOS_WANNES, role: "author" },
      {
        entityType: "Organization",
        name: "Coptic Compass",
        role: "typesetting",
      },
    ],
    publisher: COPTIC_COMPASS,
    editions: [
      {
        id: "first-edition",
        editionNumber: 1,
        statement: { en: "First edition", nl: "Eerste editie" },
        publicationDate: "2026",
        publicationPlace: ANTWERP_BELGIUM,
        formats: [
          {
            id: "pdf-a4",
            binding: "pdf",
            pageCount: 2,
            dimensions: {
              width: 210,
              height: 297,
              unit: "mm",
            },
          },
        ],
      },
    ],
    repositories: [
      {
        platform: "academia",
        url: "https://www.academia.edu/185042051",
      },
    ],
    rights: {
      copyrightYear: 2026,
      holder: "Kyrillos Wannes",
      usageStatement: {
        en: "Open access — free for personal and classroom study",
        nl: "Open access — vrij voor persoonlijk gebruik en onderwijs",
      },
      permissionsContact: {
        email: "copticcompass.app@gmail.com",
        url: "/contact",
      },
    },
  },
  {
    id: "speak-with-us-coptic-curriculum",
    popularityRank: 9,
    title: "Speak with Us",
    subtitle: "A Bohairic Coptic Curriculum",
    lang: "EN",
    status: "forthcoming",
    images: [
      {
        id: "front-cover-provisional",
        role: "front-cover",
        src: "/publications/speak-with-us-coptic-curriculum/front-cover.webp",
        alt: {
          en: "Provisional front cover of Speak with Us: A Bohairic Coptic Curriculum",
          nl: "Voorlopig voorplat van Speak with Us: A Bohairic Coptic Curriculum",
        },
        width: 1253,
        height: 1800,
      },
    ],
    description: {
      en: "A forthcoming Bohairic Coptic curriculum in translation, created to support guided language learning and classroom use.",
      nl: "Een aankomend vertaald curriculum voor het Bohairisch Koptisch, bedoeld om begeleid taalonderwijs en klassikaal gebruik te ondersteunen.",
    },
    contributors: [{ ...KYRILLOS_WANNES, role: "translator" }],
  },
];

/**
 * Returns the localized publications route for a publication id.
 */
export function getPublicationPath(id: string, locale?: Language) {
  const path = `/publications/${id}`;
  return locale ? getLocalizedPath(locale, path) : path;
}

/**
 * Returns the canonical HTTPS resolver URL for a bare DOI identifier.
 */
export function getPublicationDoiUrl(doi: string) {
  return `https://doi.org/${doi}`;
}

/**
 * Returns the canonical HTTPS profile URL for a bare ORCID iD.
 */
export function getOrcidUrl(orcid: string) {
  return `https://orcid.org/${orcid}`;
}

/**
 * Resolves the normalized work kind for a publication, defaulting to `"book"`.
 */
export function getPublicationKind(publication: Publication): PublicationKind {
  return publication.kind ?? "book";
}

/**
 * Returns the localized singular category label for a publication kind.
 */
export function getPublicationKindLabel(
  kind: PublicationKind,
  language: Language,
) {
  const labels: Record<PublicationKind, Record<Language, string>> = {
    book: { en: "Book", nl: "Boek" },
    "teaching-resource": { en: "Teaching resource", nl: "Lesmateriaal" },
  };
  return labels[kind][language];
}

/**
 * Returns the human-readable brand label for a scholarly repository platform.
 */
export function getPublicationRepositoryLabel(
  platform: PublicationRepositoryPlatform,
) {
  const labels: Record<PublicationRepositoryPlatform, string> = {
    academia: "Academia.edu",
    zenodo: "Zenodo",
    researchgate: "ResearchGate",
  };
  return labels[platform];
}

/**
 * Loads one publication definition from the in-repo publications catalog.
 */
export function getPublicationById(id: string) {
  return publications.find((publication) => publication.id === id) ?? null;
}

/**
 * Resolves localized publication metadata while retaining the work's source
 * language as the first fallback.
 */
export function getLocalizedPublicationText(
  text: LocalizedPublicationText | undefined,
  locale: Language,
  sourceLanguage?: LanguageBadge,
) {
  if (!text) {
    return "";
  }

  const sourceLocale = sourceLanguage === "NL" ? "nl" : "en";
  return text[locale] ?? text[sourceLocale] ?? text.en ?? text.nl ?? "";
}

/**
 * Returns contributors assigned to one bibliographic role.
 */
export function getPublicationContributorsByRole(
  publication: Publication,
  role: PublicationContributorRole,
) {
  return (publication.contributors ?? []).filter(
    (contributor) => contributor.role === role,
  );
}

/**
 * Returns the primary contributor used for concise catalog attribution.
 */
export function getPublicationPrimaryContributor(publication: Publication) {
  const roles: PublicationContributorRole[] = [
    "author",
    "editor",
    "compiler",
    "translator",
  ];

  for (const role of roles) {
    const contributor = getPublicationContributorsByRole(publication, role)[0];
    if (contributor) {
      return contributor;
    }
  }

  return null;
}

/**
 * Returns the comma-joined names of all contributors sharing the work's
 * primary attribution role.
 */
export function getPublicationPrimaryContributorNames(
  publication: Publication,
) {
  const primaryContributor = getPublicationPrimaryContributor(publication);
  if (!primaryContributor) {
    return null;
  }

  return getPublicationContributorsByRole(publication, primaryContributor.role)
    .map((contributor) => contributor.name)
    .join(", ");
}

/**
 * Returns the localized human-readable language name for a publication language
 * badge.
 */
export function getPublicationLanguageLabel(
  lang: LanguageBadge,
  language: Language,
) {
  const labels: Record<LanguageBadge, Record<Language, string>> = {
    COP: { en: "Coptic", nl: "Koptisch" },
    NL: { en: "Dutch", nl: "Nederlands" },
    EN: { en: "English", nl: "Engels" },
  };
  return labels[lang][language];
}

function joinLocalizedRoleLabels(labels: readonly string[]) {
  if (labels.length <= 1) {
    return labels[0] ?? "";
  }

  return `${labels.slice(0, -1).join(", ")} & ${labels[labels.length - 1]}`;
}

interface PublicationAttributionGroup {
  contributors: Array<{ name: string; orcid?: string }>;
  descriptions: string[];
  label: string;
  names: string;
  roles: PublicationContributorRole[];
}

const PRIMARY_ATTRIBUTION_ROLES: readonly PublicationContributorRole[] = [
  "author",
  "editor",
  "compiler",
  "translator",
];

const HERO_SECONDARY_ROLES: readonly PublicationContributorRole[] = [
  "editor",
  "compiler",
  "translator",
  "foreword",
  "illustrator",
];

/**
 * Builds the merged primary attribution line for a publication, combining any
 * additional primary roles held by the same primary contributor(s) (e.g.
 * "Editor & translator · Kyrillos Wannes").
 */
export function getPublicationPrimaryAttribution(
  publication: Publication,
  language: Language,
): PublicationAttributionGroup | null {
  const primaryContributor = getPublicationPrimaryContributor(publication);
  if (!primaryContributor) {
    return null;
  }

  const primaryContributors = getPublicationContributorsByRole(
    publication,
    primaryContributor.role,
  );
  const primaryNameSet = new Set(
    primaryContributors.map((contributor) => contributor.name),
  );
  const allContributors = publication.contributors ?? [];
  const mergedRoles: PublicationContributorRole[] = [primaryContributor.role];

  if (primaryNameSet.size === 1) {
    for (const role of PRIMARY_ATTRIBUTION_ROLES) {
      if (mergedRoles.includes(role)) {
        continue;
      }
      const roleHolders = getPublicationContributorsByRole(publication, role);
      if (roleHolders.length === 1 && primaryNameSet.has(roleHolders[0].name)) {
        mergedRoles.push(role);
      }
    }
  }

  const descriptions = Array.from(
    new Set(
      allContributors
        .filter(
          (contributor) =>
            primaryNameSet.has(contributor.name) &&
            mergedRoles.includes(contributor.role),
        )
        .map((contributor) =>
          getLocalizedPublicationText(
            contributor.description,
            language,
            publication.lang,
          ),
        )
        .filter(Boolean),
    ),
  );

  return {
    contributors: primaryContributors.map((contributor) => ({
      name: contributor.name,
      ...(contributor.orcid ? { orcid: contributor.orcid } : {}),
    })),
    descriptions,
    label: joinLocalizedRoleLabels(
      mergedRoles.map((role, index) => {
        const label = getPublicationContributorRoleLabel(role, language);
        return index === 0 ? label : label.toLocaleLowerCase(language);
      }),
    ),
    names: primaryContributors
      .map((contributor) => contributor.name)
      .join(", "),
    roles: mergedRoles,
  };
}

/**
 * Returns notable human secondary credits (such as academic editors, foreword
 * authors, and illustrators) for prominent display above the fold, excluding
 * roles already merged into the primary attribution and organizational
 * production credits.
 */
export function getPublicationHeroSecondaryCredits(
  publication: Publication,
  language: Language,
): Array<{
  description: string;
  key: string;
  name: string;
  orcid?: string;
  roleLabel: string;
}> {
  const primaryAttribution = getPublicationPrimaryAttribution(
    publication,
    language,
  );
  const primaryNames = new Set(
    primaryAttribution
      ? primaryAttribution.contributors.map((contributor) => contributor.name)
      : [],
  );
  const primaryRoleSet = new Set(primaryAttribution?.roles ?? []);

  const secondary = (publication.contributors ?? []).filter((contributor) => {
    if (contributor.entityType === "Organization") {
      return false;
    }
    if (!HERO_SECONDARY_ROLES.includes(contributor.role)) {
      return false;
    }
    if (
      primaryNames.has(contributor.name) &&
      primaryRoleSet.has(contributor.role)
    ) {
      return false;
    }
    return true;
  });

  const grouped = new Map<
    string,
    {
      description: string;
      name: string;
      orcid?: string;
      roles: PublicationContributorRole[];
    }
  >();

  for (const contributor of secondary) {
    const description = getLocalizedPublicationText(
      contributor.description,
      language,
      publication.lang,
    );
    const existing = grouped.get(contributor.name);
    if (existing) {
      if (!existing.roles.includes(contributor.role)) {
        existing.roles.push(contributor.role);
      }
      if (!existing.description && description) {
        existing.description = description;
      }
      if (!existing.orcid && contributor.orcid) {
        existing.orcid = contributor.orcid;
      }
    } else {
      grouped.set(contributor.name, {
        description,
        name: contributor.name,
        ...(contributor.orcid ? { orcid: contributor.orcid } : {}),
        roles: [contributor.role],
      });
    }
  }

  return Array.from(grouped.values()).map((entry) => ({
    description: entry.description,
    key: `${entry.name}-${entry.roles.join("-")}`,
    name: entry.name,
    ...(entry.orcid ? { orcid: entry.orcid } : {}),
    roleLabel: joinLocalizedRoleLabels(
      entry.roles.map((role, index) => {
        const label = getPublicationContributorRoleLabel(role, language);
        return index === 0 ? label : label.toLocaleLowerCase(language);
      }),
    ),
  }));
}

/**
 * Returns the localized bibliographic role label used in compact attribution
 * rows and publication headers.
 */
function getPublicationContributorRoleLabel(
  role: PublicationContributorRole,
  language: Language,
) {
  const labels: Record<PublicationContributorRole, Record<Language, string>> = {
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
  return labels[role][language];
}

/**
 * Returns publication images in their editorial display order, optionally
 * limited to one semantic image role.
 */
export function getPublicationImages(
  publication: Publication,
  role?: PublicationImageRole,
) {
  const images = publication.images ?? [];
  return role ? images.filter((image) => image.role === role) : images;
}

/**
 * Selects the best image for a role, preferring a requested physical format
 * and then a format-neutral asset before falling back to the first match.
 */
export function getPublicationImage(
  publication: Publication,
  role: PublicationImageRole,
  formatId?: string,
) {
  const images = getPublicationImages(publication, role);

  if (formatId) {
    const formatImage = images.find((image) => image.formatId === formatId);
    if (formatImage) {
      return formatImage;
    }
  }

  return images.find((image) => !image.formatId) ?? images[0] ?? null;
}

/**
 * Returns the localized label used by publication-gallery controls.
 */
export function getPublicationImageRoleLabel(
  role: PublicationImageRole,
  language: Language,
) {
  const labels: Record<PublicationImageRole, Record<Language, string>> = {
    "front-cover": { en: "Front", nl: "Voorkant" },
    "mockup-3d": { en: "3D", nl: "3D" },
    "back-cover": { en: "Back", nl: "Achterkant" },
    interior: { en: "Interior", nl: "Binnenwerk" },
  };
  return labels[role][language];
}

/**
 * Flattens format-specific and work-level purchase links for one publication.
 */
export function getPublicationPurchaseLinks(
  publication: Publication,
): PublicationPurchaseLink[] {
  const editionLinks = (publication.editions ?? []).flatMap((edition) =>
    edition.formats.flatMap((format) =>
      (format.links ?? [])
        .filter((link) => link.kind === "purchase")
        .map((link) => ({
          binding: format.binding,
          edition,
          format,
          link,
        })),
    ),
  );
  const workLinks = (publication.links ?? [])
    .filter((link) => link.kind === "purchase")
    .map((link) => ({ link }));

  return [...editionLinks, ...workLinks];
}

/**
 * Returns the distinct bindings represented by all known editions.
 */
export function getPublicationBindings(publication: Publication) {
  return Array.from(
    new Set(
      (publication.editions ?? []).flatMap((edition) =>
        edition.formats.map((format) => format.binding),
      ),
    ),
  );
}

/**
 * Returns the first known publication year from edition metadata.
 */
export function getPublicationYear(publication: Publication) {
  const datedEdition = (publication.editions ?? []).find(
    (edition) => edition.publicationDate,
  );
  return datedEdition?.publicationDate?.slice(0, 4) ?? null;
}

/**
 * Returns the localized compact label for a publication's explicit series
 * volume metadata.
 */
export function getPublicationVolumeLabel(
  publication: Publication,
  language: Language,
) {
  const volumeNumber = publication.series?.volumeNumber;
  if (!volumeNumber) {
    return null;
  }

  return `${language === "nl" ? "Deel" : "Vol."} ${volumeNumber}`;
}

/**
 * Returns a locale-aware date label for full or partial ISO dates.
 */
export function formatPublicationDate(value: string, locale: Language) {
  const parts = value.split("-");
  const year = Number(parts[0]);
  const month = parts[1] ? Number(parts[1]) : null;
  const day = parts[2] ? Number(parts[2]) : null;

  if (!Number.isFinite(year) || !month) {
    return value;
  }

  const localeTag = locale === "nl" ? "nl-BE" : "en-GB";
  if (day && Number.isFinite(day)) {
    return new Intl.DateTimeFormat(localeTag, {
      day: "numeric",
      month: "long",
      timeZone: "UTC",
      year: "numeric",
    }).format(new Date(Date.UTC(year, month - 1, day)));
  }

  return new Intl.DateTimeFormat(localeTag, {
    month: "long",
    timeZone: "UTC",
    year: "numeric",
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

/**
 * Resolves an ISO 3166-1 alpha-2 country code into a localized country name.
 */
export function formatPublicationCountry(
  countryCode: string,
  locale: Language,
) {
  try {
    return (
      new Intl.DisplayNames([locale === "nl" ? "nl-BE" : "en-GB"], {
        type: "region",
      }).of(countryCode) ?? countryCode
    );
  } catch {
    return countryCode;
  }
}

/**
 * Flattens structured review blocks into clean plain text for structured data.
 */
export function getPublicationReviewPlainText(review: PublicationReview) {
  return review.blocks
    .map((block) =>
      block.type === "paragraph"
        ? block.text
        : block.items.map((item) => `- ${item}`).join("\n"),
    )
    .join("\n\n");
}

/**
 * Returns the localized publication-place label used in bibliographic rows.
 */
export function getPublicationPlaceLabel(
  place: PublicationPlace,
  locale: Language,
  sourceLanguage?: LanguageBadge,
) {
  const city = getLocalizedPublicationText(place.city, locale, sourceLanguage);
  const country = getLocalizedPublicationText(
    place.country,
    locale,
    sourceLanguage,
  );
  return [city, country].filter(Boolean).join(", ");
}

/**
 * Returns the localized binding label used by cards and edition panels.
 */
export function getPublicationBindingLabel(
  binding: PublicationBinding,
  language: Language,
) {
  const labels: Record<PublicationBinding, Record<Language, string>> = {
    paperback: { en: "Paperback", nl: "Paperback" },
    hardcover: { en: "Hardcover", nl: "Hardcover" },
    ebook: { en: "Ebook", nl: "E-book" },
    digital: { en: "Digital", nl: "Digitaal" },
    pdf: { en: "PDF (A4)", nl: "PDF (A4)" },
  };
  return labels[binding][language];
}

/**
 * Formats millimetre dimensions in the documented width × thickness × height
 * order for bound volumes, or width × height for flat sheet resources, without
 * losing supplied decimal precision.
 */
export function formatPublicationDimensions(
  dimensions: PublicationDimensions,
  language: Language,
) {
  const formatter = new Intl.NumberFormat(
    language === "nl" ? "nl-BE" : "en-GB",
    { maximumFractionDigits: 2 },
  );
  const values =
    dimensions.thickness !== undefined
      ? [dimensions.width, dimensions.thickness, dimensions.height]
      : [dimensions.width, dimensions.height];
  return values
    .map((value) => formatter.format(value))
    .join(" × ")
    .concat(` ${dimensions.unit}`);
}

/**
 * Orders catalog entries either by explicit popularity rank (default) or by
 * public availability followed by localized title collation, without mutating
 * the source catalog.
 */
export function sortPublicationsForCatalog(
  catalog: readonly Publication[],
  language: Language,
  sortOrder: PublicationSortOrder = "popular",
) {
  const collator = new Intl.Collator(language === "nl" ? "nl-BE" : "en-GB", {
    numeric: true,
    sensitivity: "base",
  });

  if (sortOrder === "popular") {
    return [...catalog].sort((left, right) => {
      const rankDifference = left.popularityRank - right.popularityRank;
      if (rankDifference !== 0) {
        return rankDifference;
      }

      return collator.compare(left.title, right.title);
    });
  }

  const statusRank: Record<PublicationStatus, number> = {
    published: 0,
    forthcoming: 1,
  };

  return [...catalog].sort((left, right) => {
    const statusDifference = statusRank[left.status] - statusRank[right.status];

    if (statusDifference !== 0) {
      return statusDifference;
    }

    return collator.compare(left.title, right.title);
  });
}

/**
 * Returns related publications by scoring shared language, shared human
 * contributors, and shared series metadata before breaking ties by popularity
 * rank and truncating to the requested limit.
 */
export function getRelatedPublications(id: string, limit = 3) {
  const currentPublication = getPublicationById(id);

  if (!currentPublication) {
    return [];
  }

  const explicitOrder = new Map(
    (currentPublication.relatedIds ?? []).map(
      (relatedId, index) => [relatedId, index] as const,
    ),
  );
  const currentHumanContributors = new Set(
    (currentPublication.contributors ?? [])
      .filter((contributor) => contributor.entityType !== "Organization")
      .map((contributor) => contributor.name),
  );

  return publications
    .filter((publication) => publication.id !== id)
    .sort((left, right) => {
      const scorePublication = (candidate: Publication) => {
        let score = 0;
        const explicitIndex = explicitOrder.get(candidate.id);
        if (explicitIndex !== undefined) {
          score += 100 - explicitIndex * 10;
        } else if (candidate.relatedIds?.includes(currentPublication.id)) {
          score += 50;
        }
        if (candidate.lang === currentPublication.lang) {
          score += 3;
        }
        if (
          Boolean(candidate.series?.volumeNumber) &&
          Boolean(currentPublication.series?.volumeNumber)
        ) {
          score += 1;
        }
        const sharesHumanContributor = (candidate.contributors ?? []).some(
          (contributor) =>
            contributor.entityType !== "Organization" &&
            currentHumanContributors.has(contributor.name),
        );
        if (sharesHumanContributor) {
          score += 1;
        }
        return score;
      };

      const leftScore = scorePublication(left);
      const rightScore = scorePublication(right);

      if (rightScore !== leftScore) {
        return rightScore - leftScore;
      }

      const leftExplicitIndex = explicitOrder.get(left.id);
      const rightExplicitIndex = explicitOrder.get(right.id);
      if (
        leftExplicitIndex !== undefined &&
        rightExplicitIndex !== undefined &&
        leftExplicitIndex !== rightExplicitIndex
      ) {
        return leftExplicitIndex - rightExplicitIndex;
      }

      return left.popularityRank - right.popularityRank;
    })
    .slice(0, limit);
}

/**
 * Builds the display title used across metadata and publication detail views.
 */
export function buildPublicationTitle(
  publication: Publication,
  locale?: Language,
) {
  const baseTitle = publication.subtitle
    ? `${publication.title} — ${publication.subtitle}`
    : publication.title;
  const resolvedLocale = locale ?? (publication.lang === "NL" ? "nl" : "en");
  const volumeLabel = getPublicationVolumeLabel(publication, resolvedLocale);

  return volumeLabel ? `${baseTitle} · ${volumeLabel}` : baseTitle;
}

/**
 * Builds the localized publication description used by metadata and share
 * surfaces from the summary, format, availability, and contributor details.
 */
export function buildPublicationDescription(
  publication: Publication,
  locale: Language = "en",
) {
  const kind = getPublicationKind(publication);
  const baseKindLabel = getPublicationKindLabel(kind, locale);
  const formatLabel = publication.openAccess
    ? `Open-access ${baseKindLabel.toLocaleLowerCase(locale)}`
    : baseKindLabel;
  let availabilityLabel =
    locale === "nl" ? "Binnenkort beschikbaar." : "Forthcoming.";

  if (publication.status === "published") {
    availabilityLabel = locale === "nl" ? "Nu beschikbaar." : "Available now.";
  }
  const platformLabel =
    locale === "nl" ? "via Coptic Compass" : "through Coptic Compass";
  const primaryContributor = getPublicationPrimaryContributor(publication);
  let attribution = "";

  if (primaryContributor) {
    const names = getPublicationContributorsByRole(
      publication,
      primaryContributor.role,
    )
      .map((contributor) => contributor.name)
      .join(", ");

    if (primaryContributor.role === "translator") {
      attribution = `${locale === "nl" ? "Vertaald door" : "Translated by"} ${names}.`;
    } else if (primaryContributor.role === "compiler") {
      attribution = `${
        locale === "nl"
          ? "Redactie en samenstelling door"
          : "Edited and compiled by"
      } ${names}.`;
    } else if (primaryContributor.role === "editor") {
      attribution = `${locale === "nl" ? "Redactie door" : "Edited by"} ${names}.`;
    } else {
      attribution = `${locale === "nl" ? "Door" : "By"} ${names}.`;
    }
  }

  return [
    `${buildPublicationTitle(publication, locale)}.`,
    publication.description[locale],
    availabilityLabel,
    `${formatLabel} ${platformLabel}.`,
    attribution,
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * Builds the complete localized search corpus for a publication record.
 */
export function buildPublicationSearchText(
  publication: Publication,
  locale: Language,
) {
  const editionText = (publication.editions ?? []).flatMap((edition) => [
    getLocalizedPublicationText(edition.statement, locale, publication.lang),
    edition.publicationDate,
    edition.publicationPlace
      ? getPublicationPlaceLabel(
          edition.publicationPlace,
          locale,
          publication.lang,
        )
      : "",
    ...edition.formats.flatMap((format) => [
      getPublicationBindingLabel(format.binding, locale),
      format.isbn13,
      format.pageCount ? `${format.pageCount} pp` : "",
      format.dimensions
        ? formatPublicationDimensions(format.dimensions, locale)
        : "",
      ...(format.links ?? []).flatMap((link) => [link.retailer, link.market]),
    ]),
  ]);
  const contributorText = (publication.contributors ?? []).flatMap(
    (contributor) => [
      contributor.name,
      contributor.role,
      contributor.orcid,
      contributor.orcid ? `orcid ${getOrcidUrl(contributor.orcid)}` : "",
      getLocalizedPublicationText(
        contributor.description,
        locale,
        publication.lang,
      ),
    ],
  );
  const repositoryText = (publication.repositories ?? []).flatMap(
    (repository) => [
      repository.platform,
      getPublicationRepositoryLabel(repository.platform),
      repository.url,
    ],
  );
  const catalogText = (publication.catalogRecords ?? []).flatMap((record) => [
    record.authority,
    record.identifier,
    record.recordedAt,
    getLocalizedPublicationText(record.label, locale, publication.lang),
  ]);
  const kind = getPublicationKind(publication);
  const kindLabel = getPublicationKindLabel(kind, locale);
  let openAccessText = "";
  if (publication.openAccess) {
    const hasEbookBinding =
      getPublicationBindings(publication).includes("ebook");
    const ebookTokens = hasEbookBinding ? " free ebook gratis e-book" : "";
    openAccessText = `open access open-access free gratis${ebookTokens}`;
  }

  return [
    publication.title,
    publication.subtitle,
    publication.lang,
    publication.status,
    kind,
    kindLabel,
    openAccessText,
    publication.availabilityNotice?.tag,
    publication.availabilityNotice?.note[locale],
    publication.description[locale],
    publication.doi,
    publication.doi ? getPublicationDoiUrl(publication.doi) : "",
    publication.publisher?.name,
    publication.series?.title,
    publication.series?.volumeNumber,
    ...contributorText,
    ...editionText,
    ...repositoryText,
    ...catalogText,
  ]
    .filter(Boolean)
    .join(" ")
    .toLocaleLowerCase(locale);
}
