import { describe, expect, it } from "vitest";

import {
  buildAdminRagFileIngestionResponse,
  buildAdminRagJsonSourcesIngestionResponse,
  parseAdminRagLogsQuery,
} from "./ragIngestionRouteResponses";

describe("admin RAG ingestion route response helpers", () => {
  it("parses RAG logs query parameters and rejects missing ingestId with 400", () => {
    expect(
      parseAdminRagLogsQuery(
        "https://example.test/api/admin/rag/logs?ingestId=%20file-1%20&prefix=1",
      ),
    ).toEqual({
      success: true,
      ingestId: "file-1",
      prefix: true,
    });
    expect(
      parseAdminRagLogsQuery(
        "https://example.test/api/admin/rag/logs?ingestId=file-1&prefix=0",
      ),
    ).toEqual({
      success: true,
      ingestId: "file-1",
      prefix: false,
    });
    expect(
      parseAdminRagLogsQuery("https://example.test/api/admin/rag/logs"),
    ).toEqual({
      success: false,
      response: {
        init: { status: 400 },
        payload: {
          success: false,
          error: "Missing ingestId query parameter.",
        },
      },
    });
  });

  it("maps file ingestion results to 200 success or 400 failure responses", () => {
    expect(
      buildAdminRagFileIngestionResponse({
        embeddingProvider: "hf",
        ingestId: "file-1",
        result: {
          success: true,
          chunksInserted: 5,
          message: "Ingested 5 chunks.",
          sourceName: "lexicon.docx",
        },
      }),
    ).toEqual({
      payload: {
        success: true,
        chunksInserted: 5,
        embeddingProvider: "hf",
        ingestId: "file-1",
        message: "Ingested 5 chunks.",
        sourceName: "lexicon.docx",
      },
    });

    expect(
      buildAdminRagFileIngestionResponse({
        embeddingProvider: "openrouter",
        ingestId: "file-2",
        result: {
          success: false,
          error: "Could not extract enough text.",
        },
      }),
    ).toEqual({
      init: { status: 400 },
      payload: {
        success: false,
        embeddingProvider: "openrouter",
        error: "Could not extract enough text.",
        ingestId: "file-2",
      },
    });
  });

  it("maps bulk JSON source ingestion results to partial 200 or all-failed 500 responses", () => {
    expect(
      buildAdminRagJsonSourcesIngestionResponse({
        chunksInserted: 8,
        embeddingProvider: "gemini",
        filesDiscovered: 2,
        ingestId: "bulk-1",
        results: [
          {
            success: true,
            chunksInserted: 8,
            sourcePath: "dictionary.json",
          },
          {
            success: false,
            error: "File is empty.",
            sourcePath: "grammar.json",
          },
        ],
      }),
    ).toEqual({
      payload: {
        success: true,
        chunksInserted: 8,
        embeddingProvider: "gemini",
        filesDiscovered: 2,
        filesFailed: 1,
        filesSucceeded: 1,
        ingestId: "bulk-1",
        message: "Ingested 8 chunks from 1/2 JSON sources. 1 failed.",
        results: [
          {
            success: true,
            chunksInserted: 8,
            sourcePath: "dictionary.json",
          },
          {
            success: false,
            error: "File is empty.",
            sourcePath: "grammar.json",
          },
        ],
      },
    });

    expect(
      buildAdminRagJsonSourcesIngestionResponse({
        chunksInserted: 0,
        embeddingProvider: "hf",
        filesDiscovered: 1,
        ingestId: "bulk-2",
        results: [
          {
            success: false,
            error: "File is empty.",
            sourcePath: "dictionary.json",
          },
        ],
      }),
    ).toMatchObject({
      init: { status: 500 },
      payload: {
        success: false,
        filesFailed: 1,
        filesSucceeded: 0,
        message: "Ingested 0 chunks from 0/1 JSON sources. 1 failed.",
      },
    });
  });
});
