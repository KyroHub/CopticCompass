import "server-only";
import {
  deleteCopticDocumentsByIngestionId,
  deleteStaleCopticDocumentsBySourceName,
  insertCopticDocumentRows,
  listCopticDocumentMetadataBySourceName,
  type CopticDocumentInsertRow,
} from "@/lib/supabase/copticDocuments";
import type { AppSupabaseClient } from "@/lib/supabase/queryTypes";
import {
  createVectorLiteral,
  normalizeEmbeddingDimensions,
} from "@/lib/vector";

import {
  DB_INSERT_MAX_RETRIES,
  INSERT_BATCH_SIZE,
  RAG_VECTOR_DIMENSIONS,
  RETRY_BASE_MS,
} from "./ragIngestionConfig";
import { logIngestion } from "./ragIngestionLogging";
import { delay, shouldRetryNetworkError } from "./ragIngestionUtils";

import type {
  RagChunkWithMetadata,
  RagIngestionLogEntry,
  SourceType,
} from "./ragIngestionTypes";

function isMissingCopticDocumentsTable(error: { message: string }) {
  const normalized = error.message.toLowerCase();
  return (
    normalized.includes("could not find the table") &&
    normalized.includes("coptic_documents")
  );
}

function buildMissingCopticDocumentsTableError() {
  return [
    "Missing Supabase table: public.coptic_documents.",
    "Run migration 20260410000000_coptic_documents_pgvector.sql (or apply supabase/setup.sql) on your active Supabase project, then retry ingestion.",
  ].join(" ");
}

/**
 * Extracts the pgvector width from Supabase insert errors so ingestion can
 * adapt to deployed schemas whose vector dimensions differ from local config.
 */
function getExpectedVectorDimensionsFromInsertError(message: string) {
  const match = message.match(/expected\s+(\d+)\s+dimensions?,\s*not\s+\d+/i);
  if (!match) {
    return null;
  }

  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Checks whether an active corpus version already exists for `sourceTitle`
 * without deleting existing chunks up front, so failed re-ingestions preserve
 * the previously indexed version intact.
 */
export async function checkExistingRagDocumentSource(options: {
  ingestionId: string;
  logs: RagIngestionLogEntry[];
  sourceTitle: string;
  supabase: AppSupabaseClient;
}) {
  logIngestion(
    options.ingestionId,
    `Checking for existing records for "${options.sourceTitle}"...`,
    options.logs,
  );

  const { data: existingDocs, error } =
    await listCopticDocumentMetadataBySourceName(
      options.supabase,
      options.sourceTitle,
    );

  if (error && !isMissingCopticDocumentsTable(error as { message: string })) {
    throw new Error(
      `Failed to inspect existing records for "${options.sourceTitle}": ${error.message}`,
    );
  }

  return {
    isUpdate: Boolean(existingDocs && existingDocs.length > 0),
  };
}

/**
 * Sweeps superseded chunks for `sourceTitle` only after all replacement batches
 * tagged with `ingestionId` have been persisted cleanly.
 */
export async function sweepSupersededRagDocumentChunks(options: {
  ingestionId: string;
  isUpdate: boolean;
  logs: RagIngestionLogEntry[];
  sourceTitle: string;
  supabase: AppSupabaseClient;
}) {
  if (!options.isUpdate) {
    return;
  }

  logIngestion(
    options.ingestionId,
    `Sweeping superseded records for "${options.sourceTitle}"...`,
    options.logs,
  );

  const { error: sweepError } = await deleteStaleCopticDocumentsBySourceName(
    options.supabase,
    options.sourceTitle,
    options.ingestionId,
  );

  if (
    sweepError &&
    !isMissingCopticDocumentsTable(sweepError as { message: string })
  ) {
    throw new Error(
      `Inserted replacement chunks, but failed to sweep superseded version of "${options.sourceTitle}": ${sweepError.message}`,
    );
  }
}

async function rollbackStagedIngestionRows(options: {
  insertedAnyBatch: boolean;
  ingestionId: string;
  logs: RagIngestionLogEntry[];
  supabase: AppSupabaseClient;
}) {
  if (!options.insertedAnyBatch) {
    return;
  }

  logIngestion(
    options.ingestionId,
    "Rolling back partially staged chunks to preserve previous corpus state...",
    options.logs,
  );

  const { error } = await deleteCopticDocumentsByIngestionId(
    options.supabase,
    options.ingestionId,
  );

  if (error && !isMissingCopticDocumentsTable(error as { message: string })) {
    logIngestion(
      options.ingestionId,
      `Warning: could not roll back staged chunks for ${options.ingestionId}: ${error.message}`,
      options.logs,
    );
  }
}

/**
 * Inserts RAG chunks tagged with `metadata.ingestionId` in retryable batches,
 * rolling back staged batches if a later batch fails so prior versions of the
 * same source remain intact.
 */
export async function insertRagDocumentChunks(options: {
  chunks: RagChunkWithMetadata[];
  embeddingModelName: string;
  embeddings: number[][];
  file: File;
  ingestionId: string;
  logs: RagIngestionLogEntry[];
  ocrUsed: boolean;
  sourceDimensions: number;
  sourceTitle: string;
  sourceType: SourceType;
  supabase: AppSupabaseClient;
  uploadedAt: string;
  userId: string;
}) {
  function buildRows(targetDimensions: number): CopticDocumentInsertRow[] {
    const normalizedEmbeddings = options.embeddings.map((embedding) =>
      normalizeEmbeddingDimensions(embedding, targetDimensions),
    );

    return options.chunks.map((chunk, index) => ({
      content: chunk.content,
      embedding: createVectorLiteral(normalizedEmbeddings[index]),
      metadata: {
        ...chunk.metadata,
        chunkIndex: index,
        embeddingDimensions: targetDimensions,
        embeddingModel: options.embeddingModelName,
        fileName: options.file.name,
        ingestionId: options.ingestionId,
        mimeType: options.file.type || "application/octet-stream",
        ocrUsed: options.ocrUsed,
        sourceEmbeddingDimensions: options.sourceDimensions,
        sourceName: options.sourceTitle,
        sourceType: options.sourceType,
        totalChunks: options.chunks.length,
        uploadedAt: options.uploadedAt,
        uploadedBy: options.userId,
      },
    }));
  }

  let activeVectorDimensions = RAG_VECTOR_DIMENSIONS;
  if (options.sourceDimensions !== activeVectorDimensions) {
    logIngestion(
      options.ingestionId,
      `Embedding dimension reconciliation applied: source=${options.sourceDimensions}, target=${activeVectorDimensions}.`,
      options.logs,
    );
  }

  let rows: CopticDocumentInsertRow[] = buildRows(activeVectorDimensions);
  let insertedAnyBatch = false;
  const insertStartMs = Date.now();

  try {
    for (let start = 0; start < rows.length; start += INSERT_BATCH_SIZE) {
      const batchNumber = Math.floor(start / INSERT_BATCH_SIZE) + 1;
      const batchStartMs = Date.now();
      logIngestion(
        options.ingestionId,
        `Inserting database batch ${batchNumber} with ${Math.min(INSERT_BATCH_SIZE, rows.length - start)} rows...`,
        options.logs,
      );

      let inserted = false;
      for (let attempt = 1; attempt <= DB_INSERT_MAX_RETRIES; attempt += 1) {
        const batch = rows.slice(start, start + INSERT_BATCH_SIZE);
        const { error } = await insertCopticDocumentRows(
          options.supabase,
          batch,
        );

        if (!error) {
          inserted = true;
          insertedAnyBatch = true;
          break;
        }

        if (isMissingCopticDocumentsTable(error)) {
          throw new Error(buildMissingCopticDocumentsTableError());
        }

        const expectedDimensions = getExpectedVectorDimensionsFromInsertError(
          error.message,
        );
        if (
          expectedDimensions &&
          expectedDimensions !== activeVectorDimensions
        ) {
          activeVectorDimensions = expectedDimensions;
          rows = buildRows(activeVectorDimensions);
          logIngestion(
            options.ingestionId,
            `Database expects vector(${expectedDimensions}). Rebuilding embeddings for remaining batches with target=${expectedDimensions}.`,
            options.logs,
          );
          continue;
        }

        if (
          attempt >= DB_INSERT_MAX_RETRIES ||
          !shouldRetryNetworkError(error)
        ) {
          throw new Error(`Failed to insert document chunks: ${error.message}`);
        }

        logIngestion(
          options.ingestionId,
          `Retrying database batch ${batchNumber} after transient error: ${error.message}`,
          options.logs,
        );
        await delay(RETRY_BASE_MS * attempt);
      }

      if (!inserted) {
        throw new Error(
          `Failed to insert document batch ${batchNumber} after retries.`,
        );
      }

      logIngestion(
        options.ingestionId,
        `Completed database batch ${batchNumber} in ${Date.now() - batchStartMs} ms.`,
        options.logs,
      );
    }
  } catch (error) {
    await rollbackStagedIngestionRows({
      insertedAnyBatch,
      ingestionId: options.ingestionId,
      logs: options.logs,
      supabase: options.supabase,
    });
    throw error;
  }

  logIngestion(
    options.ingestionId,
    `Database insertion finished in ${Date.now() - insertStartMs} ms.`,
    options.logs,
  );

  return { rowsInserted: rows.length };
}
