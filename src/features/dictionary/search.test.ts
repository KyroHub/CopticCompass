import { describe, expect, it } from "vitest";

import {
  prepareDictionaryForSearch,
  searchPreparedDictionary,
  searchPreparedDictionaryPage,
} from "./search";

import type { DictionaryClientEntry } from "./types";

function createEntry(
  overrides: Partial<DictionaryClientEntry> &
    Pick<DictionaryClientEntry, "id" | "headword">,
): DictionaryClientEntry {
  return {
    dialects: { B: { absolute: overrides.headword } },
    etym: "Egy",
    senses: [{ grammar: { pos: "N" } }],
    ...overrides,
  };
}

function searchIds(
  query: string,
  dictionary: DictionaryClientEntry[],
  prepared = prepareDictionaryForSearch(dictionary),
  exactMatch?: boolean,
) {
  return searchPreparedDictionary(query, prepared, dictionary, exactMatch).map(
    (entry) => entry.id,
  );
}

const lordEntry = createEntry({
  id: 17,
  headword: "ϭⲱⲓⲥ",
  dialects: { B: { absolute: "ϭⲱⲓⲥ", variants: { absolute: ["⳪"] } } },
  senses: [{ grammar: { pos: "N" }, meanings: { en: ["lord"] } }],
  greekContext: { equivalents: ["κυριοσ"] },
});

const fatherEntry = createEntry({
  id: 18,
  headword: "ⲉⲓⲱⲧ",
  senses: [
    { grammar: { gender: "M", pos: "N" }, meanings: { en: ["father"] } },
  ],
});

const elderEntry = createEntry({
  id: 1673839349,
  headword: "ⳳⲉⲗⲗⲱ",
  senses: [{ grammar: { pos: "N" }, meanings: { en: ["elder"] } }],
});

const prepositionEntry = createEntry({
  id: 946,
  headword: "ⲛ-",
  dialects: { B: { nominal: "ⲛ̀-", pronominal: "ⲙ̀ⲙⲟ=" } },
  senses: [{ grammar: { pos: "PREP" }, meanings: { en: ["with, by"] } }],
});

const runEntry = createEntry({
  id: 19,
  headword: "ⲃⲱⲕ",
  dialects: { S: { absolute: "ⲃⲱⲕ" } },
  senses: [{ grammar: { pos: "V" }, meanings: { en: ["run"] } }],
});

const takeEntry = createEntry({
  id: 130,
  headword: "ϫⲓ",
  dialects: {
    B: {
      absolute: "ϭⲓ",
      nominal: "ϭⲓ-",
      pronominal: "ϭⲓⲧ=",
      stative: "ϭⲏⲟⲩ†",
      participles: ["ϭⲁⲓ~"],
      variants: { constructParticiples: ["ϭⲁⲩ~"] },
    },
  },
  senses: [{ grammar: { pos: "V" }, meanings: { en: ["take"] } }],
});

const accentedParticipleEntry = createEntry({
  id: 131,
  headword: "ϫⲓ",
  dialects: {
    S: {
      absolute: "ϫⲓ",
      nominal: "ϫⲓ-",
      pronominal: "ϫⲓⲧ=",
      stative: "ϫⲏⲩ†",
      participles: ["ϫⲁⲓ̈~"],
      variants: { constructParticiples: ["ϫⲁⲩ~"] },
    },
  },
  senses: [{ grammar: { pos: "V" }, meanings: { en: ["take"] } }],
});

const guideEntry = createEntry({
  id: 11146,
  headword: "ϭⲁⲩⲙⲱⲓⲧ",
  relations: [
    {
      targetId: takeEntry.id,
      targetEntry: {
        dialects: takeEntry.dialects,
        headword: takeEntry.headword,
        id: takeEntry.id,
      },
      type: "COMPOUND_WITH",
    },
  ],
  senses: [
    {
      grammar: { gender: "BOTH", pos: "N" },
      meanings: { en: ["guide, leader"], nl: ["gids, leider"] },
    },
  ],
});

const pluralOnlyEntry = createEntry({
  id: 1066624037,
  headword: "ϩⲁϩ",
  dialects: {},
  senses: [{ grammar: { pos: "N" }, meanings: { en: ["many, much"] } }],
  inflections: {
    feminine: { B: { default: ["ⳳⲁϩⲓ"] } },
    plural: { S: { default: ["ϩⲁϩ"] } },
  },
});

describe("dictionary search", () => {
  it("indexes absolute Bohairic variants alongside the main spelling", () => {
    const prepared = prepareDictionaryForSearch([lordEntry]);

    expect(searchIds("ϭⲱⲓⲥ", [lordEntry], prepared)).toEqual([17]);
    expect(searchIds("⳪", [lordEntry], prepared)).toEqual([17]);
  });

  it.each([
    { entry: elderEntry, exact: false, query: "\u03e7ⲉⲗⲗⲱ" },
    { entry: elderEntry, exact: false, query: "ⳳⲉⲗⲗⲱ" },
    { entry: elderEntry, exact: false, query: "\u03e6ⲈⲖⲖⲰ" },
    { entry: elderEntry, exact: false, query: "ⳲⲈⲖⲖⲰ" },
    { entry: elderEntry, exact: true, query: "ⳲⲈⲖⲖⲰ" },
    { entry: prepositionEntry, exact: false, query: "ⲙ̀ⲙⲟ=" },
    { entry: prepositionEntry, exact: false, query: "ⲙⲙⲟ=" },
    { entry: prepositionEntry, exact: false, query: "ⲛ̀-" },
    { entry: prepositionEntry, exact: false, query: "ⲛ-" },
  ])(
    "normalizes khei and jinkim search query $query (exact=$exact)",
    ({ entry, exact, query }) => {
      expect(searchIds(query, [entry], undefined, exact)).toEqual([entry.id]);
    },
  );

  it("indexes primary, variant, and accented construct participles", () => {
    const dictionary = [takeEntry, accentedParticipleEntry];
    const prepared = prepareDictionaryForSearch(dictionary);

    expect(searchIds("ϭⲁⲓ", dictionary, prepared)).toEqual([130]);
    expect(searchIds("ϭⲁⲓ~", dictionary, prepared)).toEqual([130]);
    expect(searchIds("ϭⲁⲩ", dictionary, prepared)).toEqual([130]);
    expect(searchIds("ϫⲁⲓ", dictionary, prepared)).toEqual([131]);
    expect(searchIds("ϫⲁⲓ̈~", dictionary, prepared)).toEqual([131]);
  });

  it("indexes grouped meanings", () => {
    const groupedOnlyEntry = createEntry({
      id: 1143356163,
      headword: "ϯ",
      senses: [
        {
          grammar: { pos: "V", valency: "TR" },
          meanings: { en: ["give"], nl: ["geven"] },
        },
      ],
    });
    const prepared = prepareDictionaryForSearch([groupedOnlyEntry]);

    expect(searchIds("give", [groupedOnlyEntry], prepared)).toEqual([
      1143356163,
    ]);
    expect(searchIds("geven", [groupedOnlyEntry], prepared)).toEqual([
      1143356163,
    ]);
  });

  it("pages filtered results without building the full matched list", () => {
    const dictionary = [lordEntry, fatherEntry, elderEntry, runEntry];
    const preparedDictionary = prepareDictionaryForSearch(dictionary);
    const baseQuery = {
      dictionary,
      limit: 1,
      preparedDictionary,
      query: "",
      selectedDialect: "B" as const,
      selectedPartOfSpeech: "N" as const,
    };

    expect(
      searchPreparedDictionaryPage({ ...baseQuery, offset: 0 }),
    ).toMatchObject({
      entries: [{ id: 17 }],
      hasMore: true,
      nextOffset: 1,
      totalEntries: 4,
      totalMatches: 3,
    });
    expect(
      searchPreparedDictionaryPage({ ...baseQuery, offset: 1 }),
    ).toMatchObject({
      entries: [{ id: 18 }],
      hasMore: true,
      nextOffset: 2,
      totalMatches: 3,
    });
  });

  it("filters results by advanced etymology and structured data facets", () => {
    const greekLoanEntry = createEntry({
      id: 920,
      headword: "ⲡⲁⲣⲁⲇⲓⲥⲟⲥ",
      etym: "Gr",
      greekContext: { sources: ["παραδεισος"] },
      senses: [{ grammar: { pos: "N" }, meanings: { en: ["paradise"] } }],
    });
    const latinLoanEntry = createEntry({
      id: 921,
      headword: "ⲕⲁⲥⲧⲣⲟⲛ",
      etym: "Lat",
      senses: [{ grammar: { pos: "N" }, meanings: { en: ["fort"] } }],
    });
    const inflectedEntry = createEntry({
      id: 2,
      headword: "ϯ",
      inflections: { imperative: { B: { absolute: ["ⲙⲟⲓ"] } } },
      senses: [{ grammar: { pos: "V" }, meanings: { en: ["give"] } }],
    });
    const dictionary = [
      lordEntry,
      greekLoanEntry,
      latinLoanEntry,
      inflectedEntry,
      guideEntry,
    ];
    const preparedDictionary = prepareDictionaryForSearch(dictionary);
    const pageIds = (
      overrides: Partial<Parameters<typeof searchPreparedDictionaryPage>[0]>,
    ) =>
      searchPreparedDictionaryPage({
        dictionary,
        limit: 10,
        preparedDictionary,
        ...overrides,
      }).entries.map((entry) => entry.id);

    expect(pageIds({ selectedEtymology: "Gr" })).toEqual([920]);
    expect(pageIds({ hasGreek: true })).toEqual([17, 920]);
    expect(pageIds({ hasInflections: true })).toEqual([2]);
    expect(
      pageIds({ hasRelatedEntries: true, selectedEtymology: "Egy" }),
    ).toEqual([11146]);
  });

  it("filters by every structured meaning-group grammar value", () => {
    const adjectivalNounEntry = createEntry({
      id: 2639070627,
      headword: "ⲉⲛⲉϩ",
      senses: [
        { grammar: { gender: "M", pos: "N" }, meanings: { en: ["eternity"] } },
        { grammar: { pos: "ADJ" }, meanings: { en: ["eternal"] } },
      ],
    });
    const interjectionEntry = createEntry({
      id: 1348979381,
      headword: "ⲁϩⲁ",
      senses: [{ grammar: { pos: "INTJ" }, meanings: { en: ["aha"] } }],
    });
    const dictionary = [adjectivalNounEntry, interjectionEntry, runEntry];
    const preparedDictionary = prepareDictionaryForSearch(dictionary);

    expect(
      searchPreparedDictionaryPage({
        dictionary,
        limit: 10,
        preparedDictionary,
        selectedPartOfSpeech: "ADJ",
      }),
    ).toMatchObject({ entries: [{ id: 2639070627 }], totalMatches: 1 });
    expect(
      searchPreparedDictionaryPage({
        dictionary,
        limit: 10,
        preparedDictionary,
        selectedPartOfSpeech: "INTJ",
      }),
    ).toMatchObject({ entries: [{ id: 1348979381 }], totalMatches: 1 });
  });

  it("ranks direct headword matches above meaning-only matches", () => {
    const headwordMatchEntry = createEntry({
      id: 117,
      headword: "light",
      senses: [{ grammar: { pos: "N" }, meanings: { en: ["lamp"] } }],
    });
    const meaningMatchEntry = createEntry({
      id: 118,
      headword: "ⲟⲩⲟⲉⲓⲛ",
      dialects: { B: { absolute: "ⲟⲩⲱⲓⲛⲓ" } },
      senses: [{ grammar: { pos: "N" }, meanings: { en: ["light"] } }],
    });
    const dictionary = [meaningMatchEntry, headwordMatchEntry];
    const preparedDictionary = prepareDictionaryForSearch(dictionary);

    expect(
      searchPreparedDictionaryPage({
        dictionary,
        limit: 10,
        preparedDictionary,
        query: "light",
      }).entries,
    ).toMatchObject([
      { id: 117, searchMatch: { exact: true, kind: "headword" } },
      { id: 118, searchMatch: { exact: true, kind: "meaning" } },
    ]);
  });

  it("reports inflection match metadata for inflected-form queries", () => {
    const giveEntry = createEntry({
      id: 2,
      headword: "ϯ",
      dialects: {
        B: {
          absolute: "ϯ",
          nominal: "ϯ-",
          pronominal: "ⲧⲏⲓ=",
          stative: "ⲧⲟⲓ†",
        },
      },
      senses: [{ grammar: { pos: "V" }, meanings: { en: ["give"] } }],
      inflections: { imperative: { B: { absolute: ["ⲙⲟⲓ"] } } },
    });
    const preparedDictionary = prepareDictionaryForSearch([giveEntry]);

    expect(
      searchPreparedDictionaryPage({
        dictionary: [giveEntry],
        limit: 10,
        preparedDictionary,
        query: "ⲙⲟⲓ",
      }).entries,
    ).toMatchObject([
      { id: 2, searchMatch: { exact: true, kind: "inflection" } },
    ]);
  });

  it("matches entries by structured inflected forms", () => {
    const prepared = prepareDictionaryForSearch([pluralOnlyEntry]);

    expect(searchIds("ϩⲁϩ", [pluralOnlyEntry], prepared)).toEqual([1066624037]);
    expect(searchIds("ⳳⲁϩⲓ", [pluralOnlyEntry], prepared)).toEqual([
      1066624037,
    ]);
    expect(searchIds("ⳳⲁϩⲓ", [pluralOnlyEntry], prepared, true)).toEqual([
      1066624037,
    ]);
  });

  it("matches dialect filters by structured inflected dialect coverage", () => {
    const dictionary = [pluralOnlyEntry, lordEntry];
    const preparedDictionary = prepareDictionaryForSearch(dictionary);

    expect(
      searchPreparedDictionaryPage({
        dictionary,
        limit: 10,
        preparedDictionary,
        selectedDialect: "S",
      }).entries.map((entry) => entry.id),
    ).toEqual([1066624037]);
  });

  it("matches polytonic Greek sources and equivalents with unaccented, NFC, NFD, and final-sigma queries", () => {
    const polytonicGreekEntry = createEntry({
      id: 777,
      headword: "ⲁⲅⲁⲡⲏ",
      etym: "Gr",
      senses: [{ grammar: { pos: "N" }, meanings: { en: ["love"] } }],
      greekContext: { sources: ["ἀγάπη"], equivalents: ["λόγος"] },
    });
    const dictionary = [lordEntry, polytonicGreekEntry];
    const prepared = prepareDictionaryForSearch(dictionary);

    expect(searchIds("αγαπη", dictionary, prepared)).toEqual([777]);
    expect(searchIds("λογος", dictionary, prepared)).toEqual([777]);
    expect(searchIds("λο\u0301γος", dictionary, prepared, true)).toEqual([777]);
    expect(searchIds("κύριος", dictionary, prepared, true)).toEqual([17]);
  });
});
