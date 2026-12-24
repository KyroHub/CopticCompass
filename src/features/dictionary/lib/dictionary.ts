import {
  prepareDictionaryForSearch,
  searchPreparedDictionaryPage,
  type DictionarySearchPage,
  type DictionarySearchPageOptions,
} from "@/features/dictionary/search";
import type {
  DictionaryClientEntry,
  DictionaryEntryReference,
  DictionaryRelationReference,
  LexicalEntry,
} from "@/features/dictionary/types";
import { assertServerOnly } from "@/lib/server/assertServerOnly.ts";
import { readProjectJsonFile } from "@/lib/server/projectFiles";

assertServerOnly("src/features/dictionary/lib/dictionary.ts");

const DICTIONARY_JSON_PATH = "public/data/dictionary.json";

type DictionaryLookupIndex = {
  byId: Map<number, LexicalEntry>;
  entryIds: readonly number[];
};

const dictionaryLookupIndexCache = new WeakMap<
  readonly LexicalEntry[],
  DictionaryLookupIndex
>();

type DictionaryProcessSnapshot = {
  clientEntries: DictionaryClientEntry[] | null;
  entries: LexicalEntry[];
  lookupIndex: DictionaryLookupIndex;
  preparedSearchEntries: ReturnType<typeof prepareDictionaryForSearch> | null;
};

let cachedDictionarySnapshot: DictionaryProcessSnapshot | null = null;

/**
 * Builds the cached lookup maps used by server-only dictionary consumers so
 * repeated id lookups do not require full-array scans.
 */
function buildDictionaryLookupIndex(
  dictionary: readonly LexicalEntry[],
): DictionaryLookupIndex {
  const cachedIndex = dictionaryLookupIndexCache.get(dictionary);
  if (cachedIndex) {
    return cachedIndex;
  }

  const byId = new Map<number, LexicalEntry>();

  for (const entry of dictionary) {
    byId.set(entry.id, entry);
  }

  const lookupIndex = {
    byId,
    entryIds: dictionary.map((entry) => entry.id),
  } satisfies DictionaryLookupIndex;

  dictionaryLookupIndexCache.set(dictionary, lookupIndex);
  return lookupIndex;
}

/**
 * Reads the generated dictionary snapshot via the shared `projectFiles` JSON
 * cache (avoiding duplicate 3.9 MB parses alongside `site.ts`) and defers
 * building reduced client entries and Unicode search indexes until a search or
 * analytics caller actually requests them.
 */
function loadDictionarySnapshot(): DictionaryProcessSnapshot | null {
  const entries = readProjectJsonFile<LexicalEntry[]>(DICTIONARY_JSON_PATH);
  if (!entries) {
    cachedDictionarySnapshot = null;
    return null;
  }

  if (cachedDictionarySnapshot?.entries === entries) {
    return cachedDictionarySnapshot;
  }

  const lookupIndex = buildDictionaryLookupIndex(entries);

  cachedDictionarySnapshot = {
    clientEntries: null,
    entries,
    lookupIndex,
    preparedSearchEntries: null,
  };

  return cachedDictionarySnapshot;
}

function ensureClientEntries(
  snapshot: DictionaryProcessSnapshot,
): DictionaryClientEntry[] {
  if (!snapshot.clientEntries) {
    snapshot.clientEntries = snapshot.entries.map((entry) =>
      toDictionaryClientEntry(entry, snapshot.lookupIndex.byId),
    );
  }

  return snapshot.clientEntries;
}

function ensurePreparedSearchEntries(
  snapshot: DictionaryProcessSnapshot,
): ReturnType<typeof prepareDictionaryForSearch> {
  if (!snapshot.preparedSearchEntries) {
    snapshot.preparedSearchEntries = prepareDictionaryForSearch(
      ensureClientEntries(snapshot),
    );
  }

  return snapshot.preparedSearchEntries;
}

/**
 * Returns the cached dictionary snapshot used by server routes and metadata
 * helpers that need dictionary access without a database round trip.
 */
function getDictionary(): LexicalEntry[] {
  return loadDictionarySnapshot()?.entries ?? [];
}

function getDictionaryLookupIndex(
  dictionary?: readonly LexicalEntry[],
): DictionaryLookupIndex {
  if (!dictionary) {
    const snapshot = loadDictionarySnapshot();
    if (snapshot) {
      return snapshot.lookupIndex;
    }
  }

  return buildDictionaryLookupIndex(dictionary ?? getDictionary());
}

function toDictionaryEntryReference(
  entry: LexicalEntry,
): DictionaryEntryReference {
  return {
    dialects: entry.dialects,
    headword: entry.headword,
    id: entry.id,
  };
}

function toDictionaryRelationReference(
  relation: NonNullable<LexicalEntry["relations"]>[number],
  entryLookup?: ReadonlyMap<number, LexicalEntry>,
): DictionaryRelationReference {
  const targetEntry = entryLookup?.get(relation.targetId);

  return {
    ...relation,
    ...(targetEntry
      ? { targetEntry: toDictionaryEntryReference(targetEntry) }
      : {}),
  };
}

/**
 * Keeps client search and analytics views on the smaller transport payload
 * they need instead of shipping entry-detail-only fields.
 */
export function toDictionaryClientEntry(
  entry: LexicalEntry,
  entryLookup?: ReadonlyMap<number, LexicalEntry>,
): DictionaryClientEntry {
  const clientEntry: DictionaryClientEntry = {
    dialects: entry.dialects,
    dialectMeanings: entry.dialectMeanings,
    etym: entry.etym,
    genderedMeanings: entry.genderedMeanings,
    headword: entry.headword,
    id: entry.id,
    inflections: entry.inflections,
    relations: entry.relations?.map((relation) =>
      toDictionaryRelationReference(relation, entryLookup),
    ),
    senses: entry.senses,
  };

  if (entry.greekContext !== undefined) {
    clientEntry.greekContext = entry.greekContext;
  }

  return clientEntry;
}

/**
 * Returns the cached reduced dictionary payload used by client search and
 * analytics drilldowns.
 */
export function getDictionaryClientEntries(): DictionaryClientEntry[] {
  const snapshot = loadDictionarySnapshot();
  return snapshot ? ensureClientEntries(snapshot) : [];
}

/**
 * Returns the cached full dictionary snapshot for server-only features that
 * need entry detail fields beyond the reduced client-search payload.
 */
export function listDictionaryEntries(): LexicalEntry[] {
  return getDictionary();
}

/**
 * Returns the cached ordered list of dictionary entry ids used by sitemap and
 * static-param generation without requiring callers to keep the full entry
 * objects in memory.
 */
export function listDictionaryEntryIds(dictionary?: readonly LexicalEntry[]) {
  return getDictionaryLookupIndex(dictionary).entryIds;
}

/**
 * Runs paginated dictionary search against the cached reduced dictionary
 * snapshot so public routes can stream only the current result page.
 */
export function getDictionarySearchPage(
  options: DictionarySearchPageOptions,
): DictionarySearchPage {
  const snapshot = loadDictionarySnapshot();

  return searchPreparedDictionaryPage({
    dictionary: snapshot ? ensureClientEntries(snapshot) : [],
    preparedDictionary: snapshot ? ensurePreparedSearchEntries(snapshot) : [],
    ...options,
  });
}

/**
 * Resolves one entry by id from a provided dictionary snapshot, defaulting to
 * the cached JSON export when callers do not already have a list in memory.
 */
export function getDictionaryEntryById(
  id: number | string,
  dictionary?: readonly LexicalEntry[],
) {
  const numericId = typeof id === "string" ? parseInt(id, 10) : id;
  return getDictionaryLookupIndex(dictionary).byId.get(numericId) ?? null;
}
