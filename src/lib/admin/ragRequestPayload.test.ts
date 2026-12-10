import { describe, expect, it } from "vitest";

import { MAX_ADMIN_RAG_FILE_BYTES } from "@/lib/sourceFiles";

import {
  getAdminRagIngestFailureResponse,
  parseAdminRagIngestForm,
  parseAdminRagJsonSourcesRequest,
  toAdminRagBoolean,
  toAdminRagEmbeddingProvider,
} from "./ragRequestPayload";

describe("admin RAG request payload primitives", () => {
  it("normalizes supported embedding providers and defaults to HF", () => {
    expect(toAdminRagEmbeddingProvider("gemini")).toBe("gemini");
    expect(toAdminRagEmbeddingProvider("openrouter")).toBe("openrouter");
    expect(toAdminRagEmbeddingProvider("hf")).toBe("hf");
    expect(toAdminRagEmbeddingProvider("unknown")).toBe("hf");
    expect(toAdminRagEmbeddingProvider(null)).toBe("hf");
  });

  it("normalizes form checkbox values", () => {
    expect(toAdminRagBoolean("on")).toBe(true);
    expect(toAdminRagBoolean("true")).toBe(true);
    expect(toAdminRagBoolean("false")).toBe(false);
    expect(toAdminRagBoolean(undefined)).toBe(false);
  });

  it("parses an admin RAG ingest form for supported DOCX, image, and text files", () => {
    const file = new File(["content"], "source.docx", {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
    const formData = new FormData();
    formData.set("ingest_id", " ingest-123 ");
    formData.set("file", file);
    formData.set("source_title", " Source Title ");
    formData.set("enable_ocr", "on");
    formData.set("embedding_provider", "openrouter");

    expect(parseAdminRagIngestForm(formData, "fallback-id")).toEqual({
      embeddingProvider: "openrouter",
      enableOcr: true,
      file,
      requestId: "ingest-123",
      sourceTitle: "Source Title",
      success: true,
    });
  });

  it("rejects PDF files explicitly while PDF ingestion is disabled", () => {
    const file = new File(["%PDF-1.4"], "legacy.pdf", {
      type: "application/pdf",
    });
    const formData = new FormData();
    formData.set("file", file);

    expect(parseAdminRagIngestForm(formData, "fallback-id")).toEqual({
      reason: "pdf_disabled",
      requestId: "fallback-id",
      success: false,
    });
    expect(getAdminRagIngestFailureResponse("pdf_disabled")).toEqual({
      message:
        "PDF ingestion is disabled in Admin RAG. Upload a DOCX, image (OCR), or plain-text file.",
      status: 400,
    });
  });

  it("rejects missing, empty, oversized, and unsupported files with typed reasons", () => {
    const missingForm = new FormData();
    missingForm.set("ingest_id", " ingest-123 ");
    expect(parseAdminRagIngestForm(missingForm, "fallback-id")).toEqual({
      reason: "missing_file",
      requestId: "ingest-123",
      success: false,
    });

    const emptyForm = new FormData();
    emptyForm.set("file", new File([], "empty.txt", { type: "text/plain" }));
    expect(parseAdminRagIngestForm(emptyForm, "fallback-id")).toEqual({
      reason: "empty_file",
      requestId: "fallback-id",
      success: false,
    });

    const oversizedFile = new File(["x"], "huge.txt", { type: "text/plain" });
    Object.defineProperty(oversizedFile, "size", {
      value: MAX_ADMIN_RAG_FILE_BYTES + 1,
    });
    const oversizedForm = new FormData();
    oversizedForm.set("file", oversizedFile);
    expect(parseAdminRagIngestForm(oversizedForm, "fallback-id")).toEqual({
      reason: "file_too_large",
      requestId: "fallback-id",
      success: false,
    });
    expect(getAdminRagIngestFailureResponse("file_too_large").status).toBe(413);

    const unsupportedForm = new FormData();
    unsupportedForm.set(
      "file",
      new File(["binary"], "archive.zip", { type: "application/zip" }),
    );
    expect(parseAdminRagIngestForm(unsupportedForm, "fallback-id")).toEqual({
      reason: "unsupported_file_type",
      requestId: "fallback-id",
      success: false,
    });
  });

  it("parses JSON source ingestion request bodies", () => {
    expect(
      parseAdminRagJsonSourcesRequest(
        {
          embeddingProvider: "gemini",
          ingestId: " json-ingest ",
        },
        "fallback-id",
      ),
    ).toEqual({
      embeddingProvider: "gemini",
      ingestId: "json-ingest",
    });
  });

  it("falls back for invalid JSON source request bodies", () => {
    expect(parseAdminRagJsonSourcesRequest(null, "fallback-id")).toEqual({
      embeddingProvider: "hf",
      ingestId: "fallback-id",
    });
    expect(
      parseAdminRagJsonSourcesRequest(
        { embeddingProvider: "bad", ingestId: "   " },
        "fallback-id",
      ),
    ).toEqual({
      embeddingProvider: "hf",
      ingestId: "fallback-id",
    });
  });
});
