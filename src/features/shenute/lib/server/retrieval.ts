import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";

import { getDictionarySearchPage } from "@/features/dictionary/lib/dictionary";
import type { DictionaryClientEntry } from "@/features/dictionary/types";
import { generateTextEmbeddings } from "@/lib/ai/embeddings";
import { getRagVectorRuntimeConfig } from "@/lib/ai/ragRuntimeConfig";
import { getSupabaseRuntimeEnv } from "@/lib/supabase/config";
import {
  matchCopticDocuments,
  type CopticDocumentMatch,
} from "@/lib/supabase/copticDocuments";
import {
  createServiceRoleClient,
  hasSupabaseServiceRoleEnv,
} from "@/lib/supabase/serviceRole";
import {
  createVectorLiteral,
  normalizeEmbeddingDimensions,
} from "@/lib/vector";
import type { Database } from "@/types/supabase";

const {
  geminiEmbeddingOutputDimension: GEMINI_EMBEDDING_OUTPUT_DIMENSION,
  vectorDimensions: RAG_VECTOR_DIMENSIONS,
} = getRagVectorRuntimeConfig(process.env);

const embeddingFailureMessages = {
  gemini: "Gemini embedding failed",
  hf: "HF embedding failed",
  openrouter: "OpenRouter embedding failed",
} as const;

/**
 * Generates one query embedding through the selected RAG provider and rejects
 * empty provider responses before vector search reaches Supabase.
 */
async function generateQueryEmbedding(
  provider: "hf" | "gemini" | "openrouter",
  query: string,
): Promise<{ embedding: number[]; model: string }> {
  const { embeddings, model } = await generateTextEmbeddings({
    provider,
    taskType: "RETRIEVAL_QUERY",
    values: [query],
    geminiOutputDimension: GEMINI_EMBEDDING_OUTPUT_DIMENSION,
  });
  const embedding = embeddings[0];
  if (!Array.isArray(embedding) || embedding.length === 0) {
    throw new Error(embeddingFailureMessages[provider]);
  }

  return { embedding, model };
}

function sanitizeVocabularyKeyword(keyword: string): string {
  return keyword.replace(/[^\p{L}\p{M}\p{N}\s-]/gu, "").trim();
}

const MIN_RAG_MATCH_COUNT = 1;
const MAX_RAG_MATCH_COUNT = 20;
const MAX_RAG_QUERY_LENGTH = 8_000;
const MAX_RAG_KEYWORDS = 16;
const MAX_VOCABULARY_KEYWORD_MATCHES = 30;
const EXACT_MATCH_PER_KEYWORD_LIMIT = 6;
const SUBSTRING_FALLBACK_PER_KEYWORD_LIMIT = 4;

function collectUniqueNonEmpty(values: readonly (string | undefined)[]) {
  const seen = new Set<string>();
  const unique: string[] = [];

  for (const raw of values) {
    const trimmed = raw?.trim();
    if (!trimmed) {
      continue;
    }

    const key = trimmed.toLowerCase();
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    unique.push(trimmed);
  }

  return unique;
}

function formatDictionaryEntryAsRagMatch(
  entry: DictionaryClientEntry,
): CopticDocumentMatch {
  const partsOfSpeech = collectUniqueNonEmpty(
    entry.senses.map((sense) => sense.grammar.pos),
  );
  const dialectCodes = Object.keys(entry.dialects);
  const dialectSummaries = Object.entries(entry.dialects)
    .map(([dialectCode, forms]) => {
      if (!forms) {
        return "";
      }

      const formParts = [
        forms.absolute,
        forms.nominal ? `nom. ${forms.nominal}` : undefined,
        forms.pronominal ? `pron. ${forms.pronominal}` : undefined,
        forms.stative ? `stat. ${forms.stative}` : undefined,
      ].filter((value): value is string => Boolean(value));

      return formParts.length > 0
        ? `${dialectCode}: ${formParts.join(" / ")}`
        : "";
    })
    .filter(Boolean);

  const meanings = collectUniqueNonEmpty([
    ...(entry.genderedMeanings ?? []).flatMap((group) =>
      Object.values(group.meanings?.en ?? {}),
    ),
    ...entry.senses.flatMap((sense) => sense.meanings?.en ?? []),
    ...(entry.dialectMeanings ?? []).flatMap(
      (group) => group.meanings?.en ?? [],
    ),
  ]);

  const greekTerms = collectUniqueNonEmpty([
    ...(entry.greekContext?.sources ?? []),
    ...(entry.greekContext?.equivalents ?? []),
  ]);

  const contentSegments = [
    `Coptic dictionary entry (#${entry.id}): ${entry.headword}.`,
    partsOfSpeech.length > 0
      ? `Part of speech: ${partsOfSpeech.join(", ")}.`
      : "",
    dialectSummaries.length > 0
      ? `Dialects: ${dialectSummaries.join("; ")}.`
      : "",
    meanings.length > 0 ? `English meanings: ${meanings.join(", ")}.` : "",
    greekTerms.length > 0 ? `Greek: ${greekTerms.join(", ")}.` : "",
  ].filter(Boolean);

  return {
    content: contentSegments.join(" "),
    metadata: {
      dialect:
        dialectCodes.length > 0 ? dialectCodes.join(", ") : "Any dialect",
      englishTranslation: meanings.join(", "),
      entryId: entry.id,
      sourceName: "Coptic Compass Dictionary",
      type: "vocabulary",
      word: entry.headword,
    },
  };
}

function clampMatchCount(matchCount: number): number {
  if (!Number.isFinite(matchCount)) {
    return 5;
  }

  return Math.min(
    MAX_RAG_MATCH_COUNT,
    Math.max(MIN_RAG_MATCH_COUNT, Math.trunc(matchCount)),
  );
}

function isCompatibleWithEmbeddingModel(
  doc: CopticDocumentMatch,
  expectedModel: string,
): boolean {
  const rawModel = doc.metadata?.embeddingModel;
  if (typeof rawModel !== "string" || rawModel.trim().length === 0) {
    return true;
  }

  return rawModel.trim() === expectedModel;
}

function createRagReadClient() {
  if (hasSupabaseServiceRoleEnv()) {
    return createServiceRoleClient();
  }

  const runtimeEnv = getSupabaseRuntimeEnv();
  if (!runtimeEnv) {
    throw new Error("Supabase environment variables are not configured.");
  }

  return createSupabaseClient<Database>(runtimeEnv.url, runtimeEnv.anonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

/**
 * Runs semantic RAG retrieval through the `match_coptic_documents` RPC with an
 * optional metadata filter for grammar-only or source-specific searches.
 */
export async function searchCopticDocuments(
  query: string,
  matchCount: number = 5,
  metadataFilter: Record<string, unknown> = {},
  provider: "hf" | "gemini" | "openrouter" = "hf",
): Promise<CopticDocumentMatch[]> {
  if (typeof query !== "string") {
    return [];
  }

  const boundedQuery = query.trim().slice(0, MAX_RAG_QUERY_LENGTH);
  if (!boundedQuery) {
    return [];
  }

  const boundedMatchCount = clampMatchCount(matchCount);
  const { embedding: rawEmbedding, model: embeddingModel } =
    await generateQueryEmbedding(provider, boundedQuery);

  const queryEmbedding = normalizeEmbeddingDimensions(
    rawEmbedding,
    RAG_VECTOR_DIMENSIONS,
  );
  const safeMetadataFilter =
    typeof metadataFilter === "object" &&
    metadataFilter !== null &&
    !Array.isArray(metadataFilter)
      ? metadataFilter
      : {};
  const hasCallerEmbeddingModel = "embeddingModel" in safeMetadataFilter;
  const effectiveMetadataFilter = hasCallerEmbeddingModel
    ? safeMetadataFilter
    : { ...safeMetadataFilter, embeddingModel };
  const queryEmbeddingLiteral = createVectorLiteral(queryEmbedding);

  const supabase = createRagReadClient();
  const { data, error } = await matchCopticDocuments(supabase, {
    query_embedding: queryEmbeddingLiteral,
    query_text: boundedQuery,
    match_count: boundedMatchCount,
    filter_metadata: effectiveMetadataFilter,
  });

  if (error) {
    throw new Error(`Vector search failed: ${error.message}`);
  }

  if ((data?.length ?? 0) > 0 || hasCallerEmbeddingModel) {
    return data ?? [];
  }

  // Compatibility fallback when querying a database that has not yet applied
  // the legacy-exempt `embeddingModel` RPC clause: retry without the model key
  // and keep untagged legacy chunks while excluding incompatible model spaces.
  const { data: fallbackData, error: fallbackError } =
    await matchCopticDocuments(supabase, {
      query_embedding: queryEmbeddingLiteral,
      query_text: boundedQuery,
      match_count: boundedMatchCount,
      filter_metadata: safeMetadataFilter,
    });

  if (fallbackError) {
    throw new Error(`Vector search failed: ${fallbackError.message}`);
  }

  return (fallbackData ?? []).filter((doc) =>
    isCompatibleWithEmbeddingModel(doc, embeddingModel),
  );
}

/**
 * Performs an in-memory keyword lookup against the local Coptic Compass
 * Dictionary index to catch exact Coptic forms, Greek loanwords, and English
 * glosses without triggering sequential `ILIKE` scans on `coptic_documents`.
 */
export async function searchVocabularyByKeywords(
  keywords: string[],
): Promise<CopticDocumentMatch[]> {
  if (!Array.isArray(keywords) || keywords.length === 0) {
    return [];
  }

  const sanitizedKeywords = collectUniqueNonEmpty(
    keywords
      .filter((keyword): keyword is string => typeof keyword === "string")
      .map((keyword) => sanitizeVocabularyKeyword(keyword))
      .filter(Boolean),
  ).slice(0, MAX_RAG_KEYWORDS);

  if (sanitizedKeywords.length === 0) {
    return [];
  }

  const matchedById = new Map<number, DictionaryClientEntry>();

  for (const keyword of sanitizedKeywords) {
    if (matchedById.size >= MAX_VOCABULARY_KEYWORD_MATCHES) {
      break;
    }

    const exactMatches = getDictionarySearchPage({
      exactMatch: true,
      limit: EXACT_MATCH_PER_KEYWORD_LIMIT,
      query: keyword,
    }).entries;

    const candidates =
      exactMatches.length > 0 || [...keyword].length < 3
        ? exactMatches
        : getDictionarySearchPage({
            exactMatch: false,
            limit: SUBSTRING_FALLBACK_PER_KEYWORD_LIMIT,
            query: keyword,
          }).entries;

    for (const entry of candidates) {
      if (!matchedById.has(entry.id)) {
        matchedById.set(entry.id, entry);
        if (matchedById.size >= MAX_VOCABULARY_KEYWORD_MATCHES) {
          break;
        }
      }
    }
  }

  return Array.from(matchedById.values(), formatDictionaryEntryAsRagMatch);
}
