import "server-only";
import mammoth from "mammoth";

import { detectReadableSourceType } from "@/features/admin/lib/sourceFiles";
import {
  buildOcrTargetUrl,
  extractOcrResponseText,
  getOcrUploadFieldCandidates,
  isUnexpectedOcrUploadFieldError,
} from "@/lib/server/ocrService";

import {
  OCR_MAX_RETRIES,
  OCR_TIMEOUT_MS,
  RETRY_BASE_MS,
} from "./ragIngestionConfig";
import { delay, shouldRetryNetworkError } from "./ragIngestionUtils";

import type { SourceType } from "./ragIngestionTypes";

/**
 * Classifies uploads by MIME type first and extension second so browser-blank
 * `File.type` values still route supported source formats correctly.
 */
export function detectSourceType(file: File): SourceType | null {
  return detectReadableSourceType(file);
}

/**
 * Sends one image file through the configured OCR service with bounded retries
 * across both transient network failures and alternate multipart field names.
 */
async function runOcr(file: File): Promise<string> {
  const ocrServiceUrl = process.env.OCR_SERVICE_URL;
  if (!ocrServiceUrl) {
    return "";
  }

  const targetUrl = buildOcrTargetUrl({ ocrServiceUrl });

  const uploadFieldCandidates = getOcrUploadFieldCandidates();
  let lastError: unknown;
  let lastFailureMessage = "OCR request failed.";
  let sawSuccessfulResponse = false;

  for (const uploadField of uploadFieldCandidates) {
    for (let attempt = 1; attempt <= OCR_MAX_RETRIES; attempt += 1) {
      const controller = new AbortController();
      const timeout = setTimeout(() => {
        controller.abort();
      }, OCR_TIMEOUT_MS);

      try {
        const ocrFormData = new FormData();
        ocrFormData.append(uploadField, file, file.name);

        const response = await fetch(targetUrl.toString(), {
          method: "POST",
          body: ocrFormData,
          signal: controller.signal,
        });

        if (!response.ok) {
          const errorText = await response.text();
          lastFailureMessage = `OCR service failed: ${response.status} ${errorText}`;

          if (isUnexpectedOcrUploadFieldError(errorText)) {
            break;
          }

          if (
            attempt >= OCR_MAX_RETRIES ||
            !shouldRetryNetworkError(`OCR ${response.status}: ${errorText}`)
          ) {
            throw new Error(lastFailureMessage);
          }

          await delay(RETRY_BASE_MS * attempt);
          continue;
        }

        sawSuccessfulResponse = true;

        const extractedText = await extractOcrResponseText(response);

        if (!extractedText) {
          break;
        }

        return extractedText;
      } catch (error) {
        lastError = error;
        if (attempt >= OCR_MAX_RETRIES || !shouldRetryNetworkError(error)) {
          throw error;
        }

        await delay(RETRY_BASE_MS * attempt);
      } finally {
        clearTimeout(timeout);
      }
    }
  }

  if (sawSuccessfulResponse) {
    return "";
  }

  throw new Error(
    `${lastFailureMessage} Tried OCR upload fields: ${uploadFieldCandidates.join(", ")}. Set OCR_UPLOAD_FIELD in environment to match your OCR backend. ${
      lastError instanceof Error ? lastError.message : ""
    }`.trim(),
  );
}

async function extractDocxText(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const { value } = await mammoth.extractRawText({
    buffer: Buffer.from(arrayBuffer),
  });

  return value.trim();
}

async function extractTextFile(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const decoder = new TextDecoder("utf-8", { fatal: false });
  return decoder.decode(arrayBuffer).trim();
}

/**
 * Extracts readable source text for supported Admin RAG source types: images
 * run through OCR when enabled, and DOCX/text use deterministic local readers.
 */
export async function extractSourceText(
  file: File,
  sourceType: SourceType,
  enableOcr: boolean,
): Promise<{
  ocrUsed: boolean;
  text: string;
}> {
  if (sourceType === "image") {
    if (!enableOcr) {
      return { ocrUsed: false, text: "" };
    }

    const text = await runOcr(file);
    return { ocrUsed: Boolean(text), text };
  }

  if (sourceType === "docx") {
    return { ocrUsed: false, text: await extractDocxText(file) };
  }

  return { ocrUsed: false, text: await extractTextFile(file) };
}
