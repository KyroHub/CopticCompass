import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AppSupabaseClient } from "@/lib/supabase/queryTypes";

import {
  checkExistingRagDocumentSource,
  insertRagDocumentChunks,
  sweepSupersededRagDocumentChunks,
} from "./ragPersistence";

const {
  deleteCopticDocumentsByIngestionIdMock,
  deleteStaleCopticDocumentsBySourceNameMock,
  insertCopticDocumentRowsMock,
  listCopticDocumentMetadataBySourceNameMock,
} = vi.hoisted(() => ({
  deleteCopticDocumentsByIngestionIdMock: vi.fn(),
  deleteStaleCopticDocumentsBySourceNameMock: vi.fn(),
  insertCopticDocumentRowsMock: vi.fn(),
  listCopticDocumentMetadataBySourceNameMock: vi.fn(),
}));

vi.mock("@/lib/supabase/copticDocuments", () => ({
  deleteCopticDocumentsByIngestionId: deleteCopticDocumentsByIngestionIdMock,
  deleteStaleCopticDocumentsBySourceName:
    deleteStaleCopticDocumentsBySourceNameMock,
  insertCopticDocumentRows: insertCopticDocumentRowsMock,
  listCopticDocumentMetadataBySourceName:
    listCopticDocumentMetadataBySourceNameMock,
}));

const fakeSupabase = {} as AppSupabaseClient;

describe("ragPersistence non-destructive staged swap", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("detects existing sources without deleting prior chunks up front or locking out retries", async () => {
    listCopticDocumentMetadataBySourceNameMock.mockResolvedValue({
      data: [{ metadata: { uploadedAt: new Date().toISOString() } }],
      error: null,
    });

    const result = await checkExistingRagDocumentSource({
      ingestionId: "ingest-1",
      logs: [],
      sourceTitle: "Bohairic Lexicon",
      supabase: fakeSupabase,
    });

    expect(result).toEqual({ isUpdate: true });
    expect(deleteStaleCopticDocumentsBySourceNameMock).not.toHaveBeenCalled();
    expect(deleteCopticDocumentsByIngestionIdMock).not.toHaveBeenCalled();
  });

  it("tags inserted rows with metadata.ingestionId and sweeps superseded chunks only after persistence succeeds", async () => {
    insertCopticDocumentRowsMock.mockResolvedValue({ error: null });
    deleteStaleCopticDocumentsBySourceNameMock.mockResolvedValue({
      error: null,
    });

    const file = new File(["content"], "lexicon.txt", { type: "text/plain" });
    const { rowsInserted } = await insertRagDocumentChunks({
      chunks: [{ content: "Ⳳⲉⲛ ⲫ̀ⲛⲟⲩϯ", metadata: { type: "vocabulary" } }],
      embeddingModelName: "intfloat/multilingual-e5-large",
      embeddings: [[0.1, 0.2, 0.3]],
      file,
      ingestionId: "ingest-42",
      logs: [],
      ocrUsed: false,
      sourceDimensions: 3,
      sourceTitle: "Bohairic Lexicon",
      sourceType: "text",
      supabase: fakeSupabase,
      uploadedAt: "2026-12-10T12:00:00.000Z",
      userId: "admin-1",
    });

    expect(rowsInserted).toBe(1);
    expect(insertCopticDocumentRowsMock).toHaveBeenCalledWith(fakeSupabase, [
      expect.objectContaining({
        content: "Ⳳⲉⲛ ⲫ̀ⲛⲟⲩϯ",
        metadata: expect.objectContaining({
          ingestionId: "ingest-42",
          sourceName: "Bohairic Lexicon",
          sourceType: "text",
        }),
      }),
    ]);

    await sweepSupersededRagDocumentChunks({
      ingestionId: "ingest-42",
      isUpdate: true,
      logs: [],
      sourceTitle: "Bohairic Lexicon",
      supabase: fakeSupabase,
    });

    expect(deleteStaleCopticDocumentsBySourceNameMock).toHaveBeenCalledWith(
      fakeSupabase,
      "Bohairic Lexicon",
      "ingest-42",
    );
  });

  it("rolls back only newly staged ingestionId rows when a later batch fails, preserving prior source chunks", async () => {
    insertCopticDocumentRowsMock
      .mockResolvedValueOnce({ error: null })
      .mockResolvedValue({
        error: { message: "permanent constraint failure" },
      });
    deleteCopticDocumentsByIngestionIdMock.mockResolvedValue({ error: null });

    const chunks = Array.from({ length: 55 }, (_, index) => ({
      content: `chunk-${index}`,
      metadata: {},
    }));
    const embeddings = Array.from({ length: 55 }, () => [0.25, 0.5, 0.75]);

    await expect(
      insertRagDocumentChunks({
        chunks,
        embeddingModelName: "intfloat/multilingual-e5-large",
        embeddings,
        file: new File(["content"], "grammar.txt", { type: "text/plain" }),
        ingestionId: "ingest-partial-fail",
        logs: [],
        ocrUsed: false,
        sourceDimensions: 3,
        sourceTitle: "Bohairic Grammar",
        sourceType: "text",
        supabase: fakeSupabase,
        uploadedAt: "2026-12-10T12:00:00.000Z",
        userId: "admin-1",
      }),
    ).rejects.toThrow(
      "Failed to insert document chunks: permanent constraint failure",
    );

    expect(deleteCopticDocumentsByIngestionIdMock).toHaveBeenCalledWith(
      fakeSupabase,
      "ingest-partial-fail",
    );
    expect(deleteStaleCopticDocumentsBySourceNameMock).not.toHaveBeenCalled();
  });
});
