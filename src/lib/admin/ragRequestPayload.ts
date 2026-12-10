import {
  detectReadableSourceType,
  isPdfSourceFile,
  MAX_ADMIN_RAG_FILE_BYTES,
} from "@/lib/sourceFiles";

export type AdminRagEmbeddingProvider = "gemini" | "hf" | "openrouter";

export type AdminRagIngestFormFailureReason =
  | "empty_file"
  | "file_too_large"
  | "missing_file"
  | "pdf_disabled"
  | "unsupported_file_type";

export type AdminRagIngestFormPayload =
  | {
      embeddingProvider: AdminRagEmbeddingProvider;
      enableOcr: boolean;
      file: File;
      requestId: string;
      sourceTitle: string;
      success: true;
    }
  | {
      reason: AdminRagIngestFormFailureReason;
      requestId: string;
      success: false;
    };

type AdminRagJsonSourcesRequestPayload = {
  embeddingProvider: AdminRagEmbeddingProvider;
  ingestId: string;
};

function toTrimmedString(value: unknown) {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : undefined;
}

export function toAdminRagEmbeddingProvider(
  value: unknown,
): AdminRagEmbeddingProvider {
  if (value === "gemini") {
    return "gemini";
  }

  if (value === "openrouter") {
    return "openrouter";
  }

  return "hf";
}

export function toAdminRagBoolean(value: unknown) {
  return value === "on" || value === "true";
}

export function getAdminRagIngestFailureResponse(
  reason: AdminRagIngestFormFailureReason,
): { message: string; status: number } {
  switch (reason) {
    case "missing_file":
      return {
        message: "Upload a file to ingest.",
        status: 400,
      };
    case "empty_file":
      return {
        message: "The uploaded file is empty.",
        status: 400,
      };
    case "file_too_large":
      return {
        message: "File exceeds the 15 MB Admin RAG upload limit.",
        status: 413,
      };
    case "pdf_disabled":
      return {
        message:
          "PDF ingestion is disabled in Admin RAG. Upload a DOCX, image (OCR), or plain-text file.",
        status: 400,
      };
    case "unsupported_file_type":
      return {
        message:
          "Unsupported file type. Upload a DOCX, image (OCR), or plain-text file (txt/md/csv/json/xml/html/yaml).",
        status: 400,
      };
  }
}

export function parseAdminRagIngestForm(
  formData: FormData,
  fallbackRequestId: string,
): AdminRagIngestFormPayload {
  const requestId =
    toTrimmedString(formData.get("ingest_id")) ?? fallbackRequestId;
  const fileValue = formData.get("file") ?? formData.get("pdf");

  if (!(fileValue instanceof File)) {
    return {
      reason: "missing_file",
      requestId,
      success: false,
    };
  }

  if (fileValue.size <= 0) {
    return {
      reason: "empty_file",
      requestId,
      success: false,
    };
  }

  if (fileValue.size > MAX_ADMIN_RAG_FILE_BYTES) {
    return {
      reason: "file_too_large",
      requestId,
      success: false,
    };
  }

  if (isPdfSourceFile(fileValue)) {
    return {
      reason: "pdf_disabled",
      requestId,
      success: false,
    };
  }

  if (!detectReadableSourceType(fileValue)) {
    return {
      reason: "unsupported_file_type",
      requestId,
      success: false,
    };
  }

  return {
    embeddingProvider: toAdminRagEmbeddingProvider(
      formData.get("embedding_provider"),
    ),
    enableOcr: toAdminRagBoolean(formData.get("enable_ocr")),
    file: fileValue,
    requestId,
    sourceTitle:
      toTrimmedString(formData.get("source_title")) ?? fileValue.name,
    success: true,
  };
}

export function parseAdminRagJsonSourcesRequest(
  value: unknown,
  fallbackIngestId: string,
): AdminRagJsonSourcesRequestPayload {
  const body =
    value !== null && typeof value === "object"
      ? (value as Record<string, unknown>)
      : {};

  return {
    embeddingProvider: toAdminRagEmbeddingProvider(body.embeddingProvider),
    ingestId: toTrimmedString(body.ingestId) ?? fallbackIngestId,
  };
}
