import fs from "fs";
import path from "path";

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

assertServerOnly("src/features/dictionary/lib/dictionary.ts");

type DictionaryLookupIndex = {
  byId: Map<number, LexicalEntry>;
  entryIds: readonly number[];
};

const dictionaryLookupIndexCache = new WeakMap<
  readonly LexicalEntry[],
  DictionaryLookupIndex
>();

type DictionaryProcessSnapshot = {
  clientEntries: DictionaryClientEntry[];
  entries: LexicalEntry[];
  lookupIndex: DictionaryLookupIndex;
  mtimeMs: number;
  preparedSearchEntries: ReturnType<typeof prepareDictionaryForSearch>;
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
 * Reads the generated dictionary snapshot and derived search indexes from the
 * public data bundle, memoizing them across requests for the lifetime of the
 * server process while refreshing automatically if the file mtime changes.
 */
function loadDictionarySnapshot(): DictionaryProcessSnapshot | null {
  const filePath = path.join(process.cwd(), "public/data/dictionary.json");
  if (!fs.existsSync(filePath)) {
    cachedDictionarySnapshot = null;
    return null;
  }

  const { mtimeMs } = fs.statSync(filePath);
  if (
    cachedDictionarySnapshot &&
    cachedDictionarySnapshot.mtimeMs === mtimeMs
  ) {
    return cachedDictionarySnapshot;
  }

  const entries = JSON.parse(
    fs.readFileSync(filePath, "utf8"),
  ) as LexicalEntry[];
  const lookupIndex = buildDictionaryLookupIndex(entries);
  const clientEntries = entries.map((entry) =>
    toDictionaryClientEntry(entry, lookupIndex.byId),
  );
  const preparedSearchEntries = prepareDictionaryForSearch(clientEntries);

  cachedDictionarySnapshot = {
    clientEntries,
    entries,
    lookupIndex,
    mtimeMs,
    preparedSearchEntries,
  };

  return cachedDictionarySnapshot;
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
  return loadDictionarySnapshot()?.clientEntries ?? [];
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
    dictionary: snapshot?.clientEntries ?? [],
    preparedDictionary: snapshot?.preparedSearchEntries ?? [],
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
