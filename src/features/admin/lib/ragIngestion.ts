import "server-only";
import {
  isPdfSourceFile,
  MAX_ADMIN_RAG_FILE_BYTES,
} from "@/features/admin/lib/sourceFiles";
import { createServiceRoleClient } from "@/lib/supabase/serviceRole";
import { normalizeWhitespace } from "@/lib/text";

import {
  buildChunkStats,
  proofcheckChunksWithThoth,
  splitIntoChunks,
} from "./ragChunking";
import { generateEmbeddings, getEmbeddingModelName } from "./ragEmbeddings";
import {
  getRagIngestionLogs,
  logIngestion,
  markLiveIngestionDone,
} from "./ragIngestionLogging";
import {
  checkExistingRagDocumentSource,
  insertRagDocumentChunks,
  sweepSupersededRagDocumentChunks,
} from "./ragPersistence";
import { detectSourceType, extractSourceText } from "./ragSourceReaders";

import type {
  IngestRagFileOptions,
  RagIngestionLogEntry,
  RagIngestionResult,
} from "./ragIngestionTypes";

export { getRagIngestionLogs };

/**
 * Runs the full admin RAG ingestion pipeline for one uploaded source: validate
 * upload contract before DB mutation, extract text, chunk/proofcheck, embed,
 * stage new chunks by `ingestionId`, and sweep superseded versions only after
 * replacement chunks succeed.
 */
export async function ingestRagFile({
  embeddingProvider = "hf",
  enableOcr,
  file,
  ingestId,
  jsonChunkMode = "default",
  skipThothEnrichment = false,
  skipThothProofcheck = false,
  sourceTitle,
  userId,
}: IngestRagFileOptions): Promise<RagIngestionResult> {
  const ingestionId = ingestId ?? crypto.randomUUID();
  const startMs = Date.now();
  const logs: RagIngestionLogEntry[] = [];
  logIngestion(
    ingestionId,
    `Started ingestion for ${file.name} with provider=${embeddingProvider}, OCR=${enableOcr}.`,
    logs,
  );

  try {
    if (file.size <= 0) {
      logIngestion(ingestionId, "Rejected empty file upload.", logs);
      return {
        success: false,
        error: "The uploaded file is empty.",
        logs,
      };
    }

    if (file.size > MAX_ADMIN_RAG_FILE_BYTES) {
      logIngestion(
        ingestionId,
        `Rejected oversized file (${file.size} bytes).`,
        logs,
      );
      return {
        success: false,
        error: "File exceeds the 15 MB Admin RAG upload limit.",
        logs,
      };
    }

    if (isPdfSourceFile(file)) {
      logIngestion(
        ingestionId,
        `Rejected disabled PDF upload: ${file.name}.`,
        logs,
      );
      return {
        success: false,
        error:
          "PDF ingestion is disabled in Admin RAG. Upload a DOCX, image (OCR), or plain-text file.",
        logs,
      };
    }

    const sourceType = detectSourceType(file);
    if (!sourceType) {
      logIngestion(
        ingestionId,
        `Rejected unsupported file type: ${file.type || "unknown"}.`,
        logs,
      );
      return {
        success: false,
        error:
          "Unsupported file type. Upload a DOCX, image (OCR), or plain-text file (txt/md/csv/json/xml/html/yaml).",
        logs,
      };
    }

    const serviceRoleClient = createServiceRoleClient();
    const { isUpdate } = await checkExistingRagDocumentSource({
      ingestionId,
      logs,
      sourceTitle,
      supabase: serviceRoleClient,
    });

    const extractStartMs = Date.now();
    logIngestion(
      ingestionId,
      `Extracting text from ${sourceType} source...`,
      logs,
    );
    const { ocrUsed, text } = await extractSourceText(
      file,
      sourceType,
      enableOcr,
    );
    logIngestion(
      ingestionId,
      `Text extraction finished in ${Date.now() - extractStartMs} ms (${text.length} chars, OCR used=${ocrUsed}).`,
      logs,
    );

    if (normalizeWhitespace(text).length < 60) {
      logIngestion(
        ingestionId,
        "Extraction produced insufficient text content.",
        logs,
      );
      return {
        success: false,
        error:
          sourceType === "image" && !enableOcr
            ? "Enable OCR for image uploads before ingesting."
            : "Could not extract enough text from this file. Try a clearer file or enable OCR for images.",
        logs,
      };
    }

    const chunkStartMs = Date.now();
    const baseChunks = await splitIntoChunks(text, file.name, {
      ingestId: ingestionId,
      jsonChunkMode,
      skipThothEnrichment,
      userId,
    });
    const normalizedSourceTextChars = normalizeWhitespace(text).length;
    logIngestion(
      ingestionId,
      `Chunking finished in ${Date.now() - chunkStartMs} ms (${baseChunks.length} chunks).`,
      logs,
    );

    if (baseChunks.length === 0) {
      return {
        success: false,
        error: "No chunks were produced from this file.",
        logs,
      };
    }

    const proofcheckStartMs = Date.now();
    const chunks = await proofcheckChunksWithThoth({
      chunks: baseChunks,
      fileName: file.name,
      ingestId: ingestionId,
      logs,
      skipProofcheck: skipThothProofcheck,
      userId,
    });
    logIngestion(
      ingestionId,
      `Proofcheck stage finished in ${Date.now() - proofcheckStartMs} ms.`,
      logs,
    );

    const chunkStats = buildChunkStats(chunks, normalizedSourceTextChars);
    logIngestion(
      ingestionId,
      `Chunk stats: min=${chunkStats.minChunkChars}, max=${chunkStats.maxChunkChars}, avg=${chunkStats.avgChunkChars}, avgWords=${chunkStats.avgChunkWords}, target=${chunkStats.chunkSizeTarget}, overlap=${chunkStats.chunkOverlap}, overhead=${chunkStats.overlapOverheadPct}%.`,
      logs,
    );

    const embeddingStartMs = Date.now();
    const embeddings = await generateEmbeddings(
      chunks,
      embeddingProvider,
      ingestionId,
      logs,
    );
    logIngestion(
      ingestionId,
      `Generated ${embeddings.length} embeddings in ${Date.now() - embeddingStartMs} ms.`,
      logs,
    );

    if (embeddings.length !== chunks.length) {
      logIngestion(
        ingestionId,
        `Embedding mismatch: expected ${chunks.length}, got ${embeddings.length}.`,
        logs,
      );
      return {
        success: false,
        error: "Embedding generation returned an unexpected result length.",
        logs,
      };
    }

    const sourceDimensions = embeddings[0]?.length ?? 0;
    const uploadedAt = new Date().toISOString();
    const { rowsInserted } = await insertRagDocumentChunks({
      chunks,
      embeddingModelName: getEmbeddingModelName(embeddingProvider),
      embeddings,
      file,
      ingestionId,
      logs,
      ocrUsed,
      sourceDimensions,
      sourceTitle,
      sourceType,
      supabase: serviceRoleClient,
      uploadedAt,
      userId,
    });

    await sweepSupersededRagDocumentChunks({
      ingestionId,
      isUpdate,
      logs,
      sourceTitle,
      supabase: serviceRoleClient,
    });

    const totalMs = Date.now() - startMs;
    logIngestion(ingestionId, `Ingestion complete in ${totalMs} ms.`, logs);
    markLiveIngestionDone(ingestionId);

    return {
      success: true,
      chunkStats,
      chunksInserted: rowsInserted,
      logs,
      message: `${isUpdate ? "Re-ingested and updated" : "Ingested"} ${rowsInserted} chunks from ${sourceTitle} in ${
        Math.round(totalMs / 100) / 10
      }s.`,
      ocrUsed,
      sourceName: sourceTitle,
      sourceType,
    };
  } catch (error) {
    const errorMessage =
      error instanceof Error
        ? error.message
        : "Could not ingest this file into the RAG index.";
    logIngestion(ingestionId, `Ingestion failed: ${errorMessage}`, logs);
    markLiveIngestionDone(ingestionId, errorMessage);

    return {
      success: false,
      error: errorMessage,
      logs,
      sourceName: sourceTitle,
    };
  }
}
