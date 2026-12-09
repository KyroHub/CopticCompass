import "server-only";

import { generateTextEmbeddings } from "@/lib/ai/embeddings";
import { getRagVectorRuntimeConfig } from "@/lib/ai/ragRuntimeConfig";
import {
  matchCopticDocuments,
  searchCopticVocabularyDocumentsByContentFilters,
  type CopticDocumentMatch,
} from "@/lib/supabase/copticDocuments";
import { createServiceRoleClient } from "@/lib/supabase/serviceRole";
import {
  createVectorLiteral,
  normalizeEmbeddingDimensions,
} from "@/lib/vector";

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

function sanitizeKeywordForIlike(keyword: string): string {
  return keyword.replace(/[^\p{L}\p{N}\s-]/gu, "").trim();
}

const MIN_RAG_MATCH_COUNT = 1;
const MAX_RAG_MATCH_COUNT = 20;
const MAX_RAG_QUERY_LENGTH = 8_000;
const MAX_RAG_KEYWORDS = 16;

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

  const supabase = createServiceRoleClient();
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
 * Performs a metadata/content keyword lookup against vocabulary chunks to catch
 * exact dictionary terms that vector search can miss.
 */
export async function searchVocabularyByKeywords(
  keywords: string[],
): Promise<CopticDocumentMatch[]> {
  if (!Array.isArray(keywords) || keywords.length === 0) {
    return [];
  }

  const sanitizedKeywords = keywords
    .filter((keyword): keyword is string => typeof keyword === "string")
    .slice(0, MAX_RAG_KEYWORDS)
    .map((keyword) => sanitizeKeywordForIlike(keyword))
    .filter(Boolean);
  if (sanitizedKeywords.length === 0) {
    return [];
  }

  const supabase = createServiceRoleClient();

  const orFilters = sanitizedKeywords
    .map((keyword) => `content.ilike.%${keyword}%`)
    .join(",");

  const { data, error } = await searchCopticVocabularyDocumentsByContentFilters(
    supabase,
    orFilters,
  );

  if (error) {
    console.error(
      "Failed to search vocabulary chunks by keyword:",
      error.message,
    );
    return [];
  }

  return data ?? [];
}
