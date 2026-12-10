import { describe, expect, it, vi } from "vitest";

type RetrievalModuleContext = {
  createServiceRoleClientMock: ReturnType<typeof vi.fn>;
  fromMock: ReturnType<typeof vi.fn>;
  generateHFEmbeddingsMock: ReturnType<typeof vi.fn>;
  rpcMock: ReturnType<typeof vi.fn>;
  searchCopticDocuments: typeof import("./retrieval").searchCopticDocuments;
  searchVocabularyByKeywords: typeof import("./retrieval").searchVocabularyByKeywords;
};

async function loadRetrievalModule(): Promise<RetrievalModuleContext> {
  vi.resetModules();

  const rpcMock = vi.fn(function (
    this: { rest?: object },
    _fn: string,
    _args: unknown,
  ) {
    if (!this?.rest) {
      throw new TypeError(
        "Cannot read properties of undefined (reading 'rest')",
      );
    }

    return Promise.resolve({
      data: [{ content: "Dictionary chunk", metadata: { sourceName: "test" } }],
      error: null,
    });
  });

  const vocabularyLimitMock = vi.fn().mockResolvedValue({
    data: [
      { content: "Vocabulary chunk", metadata: { sourceName: "keyword" } },
    ],
    error: null,
  });
  const vocabularyInMock = vi.fn().mockReturnValue({
    limit: vocabularyLimitMock,
  });
  const vocabularyOrMock = vi.fn().mockReturnValue({
    in: vocabularyInMock,
  });
  const vocabularySelectMock = vi.fn().mockReturnValue({
    or: vocabularyOrMock,
  });
  const fromMock = vi.fn().mockReturnValue({
    select: vocabularySelectMock,
  });

  const createServiceRoleClientMock = vi.fn().mockReturnValue({
    from: fromMock,
    rest: {},
    rpc: rpcMock,
  });
  const generateHFEmbeddingsMock = vi.fn().mockResolvedValue([[0.1, 0.2, 0.3]]);

  vi.doMock("@/lib/supabase/serviceRole", () => ({
    createServiceRoleClient: createServiceRoleClientMock,
  }));
  vi.doMock("@/lib/hf", () => ({
    HF_EMBEDDING_MODEL: "hf-test-model",
    generateHFEmbeddings: generateHFEmbeddingsMock,
  }));
  vi.doMock("@/lib/openrouter", () => ({
    OPENROUTER_EMBEDDING_MODEL: "openrouter-test-model",
    generateOpenRouterEmbeddings: vi.fn(),
  }));
  vi.doMock("@/lib/gemini", () => ({
    GEMINI_EMBEDDING_MODEL: "gemini-test-model",
    getGeminiEmbeddingModel: vi.fn(),
  }));

  const retrievalModule = await import("./retrieval");

  return {
    createServiceRoleClientMock,
    fromMock,
    generateHFEmbeddingsMock,
    rpcMock,
    searchCopticDocuments: retrievalModule.searchCopticDocuments,
    searchVocabularyByKeywords: retrievalModule.searchVocabularyByKeywords,
  };
}

describe("searchCopticDocuments", () => {
  it("calls the RPC with the bound Supabase client context and clamps matchCount", async () => {
    const { createServiceRoleClientMock, searchCopticDocuments } =
      await loadRetrievalModule();

    await expect(searchCopticDocuments("father", 10_000)).resolves.toEqual([
      {
        content: "Dictionary chunk",
        metadata: { sourceName: "test" },
      },
    ]);

    expect(createServiceRoleClientMock).toHaveBeenCalledTimes(1);
    const client = createServiceRoleClientMock.mock.results[0]?.value as {
      rpc: ReturnType<typeof vi.fn>;
    };
    expect(client.rpc).toHaveBeenCalledWith(
      "match_coptic_documents",
      expect.objectContaining({
        filter_metadata: {
          embeddingModel: "hf-test-model",
        },
        match_count: 20,
        query_text: "father",
      }),
    );
  });

  it("returns empty without calling embedding providers for blank queries", async () => {
    const {
      createServiceRoleClientMock,
      generateHFEmbeddingsMock,
      searchCopticDocuments,
    } = await loadRetrievalModule();

    await expect(searchCopticDocuments("   ")).resolves.toEqual([]);
    expect(generateHFEmbeddingsMock).not.toHaveBeenCalled();
    expect(createServiceRoleClientMock).not.toHaveBeenCalled();
  });

  it("preserves legacy untagged coptic_documents rows while excluding mismatched embedding models", async () => {
    const { rpcMock, searchCopticDocuments } = await loadRetrievalModule();

    rpcMock
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({
        data: [
          {
            content: "Legacy untagged chunk",
            metadata: { sourceName: "legacy" },
          },
          {
            content: "Matching model chunk",
            metadata: {
              embeddingModel: "hf-test-model",
              sourceName: "tagged-hf",
            },
          },
          {
            content: "Incompatible model chunk",
            metadata: {
              embeddingModel: "openrouter-other-model",
              sourceName: "tagged-other",
            },
          },
        ],
        error: null,
      });

    await expect(
      searchCopticDocuments("coptic", 5, { type: "grammar" }),
    ).resolves.toEqual([
      {
        content: "Legacy untagged chunk",
        metadata: { sourceName: "legacy" },
      },
      {
        content: "Matching model chunk",
        metadata: {
          embeddingModel: "hf-test-model",
          sourceName: "tagged-hf",
        },
      },
    ]);

    expect(rpcMock).toHaveBeenNthCalledWith(
      1,
      "match_coptic_documents",
      expect.objectContaining({
        filter_metadata: {
          embeddingModel: "hf-test-model",
          type: "grammar",
        },
      }),
    );
    expect(rpcMock).toHaveBeenNthCalledWith(
      2,
      "match_coptic_documents",
      expect.objectContaining({
        filter_metadata: {
          type: "grammar",
        },
      }),
    );
  });
});

describe("searchVocabularyByKeywords", () => {
  it("keeps Coptic script while stripping punctuation and bounding keyword count", async () => {
    const { fromMock, searchVocabularyByKeywords } =
      await loadRetrievalModule();

    await expect(
      searchVocabularyByKeywords([
        "Jesus Christ!!!",
        "\u2c93\u2c8f\u2ca5??",
        "%%%ignored%%%",
      ]),
    ).resolves.toEqual([
      {
        content: "Vocabulary chunk",
        metadata: { sourceName: "keyword" },
      },
    ]);

    const vocabularyQuery = fromMock.mock.results[0]?.value as {
      select: ReturnType<typeof vi.fn>;
    };
    const selectResult = vocabularyQuery.select.mock.results[0]?.value as {
      or: ReturnType<typeof vi.fn>;
    };

    expect(selectResult.or).toHaveBeenCalledWith(
      "content.ilike.%Jesus Christ%,content.ilike.%\u2c93\u2c8f\u2ca5%,content.ilike.%ignored%",
    );
  });

  it("returns early when every keyword sanitizes to empty", async () => {
    const { fromMock, searchVocabularyByKeywords } =
      await loadRetrievalModule();

    await expect(searchVocabularyByKeywords(["!!!", "%%%"])).resolves.toEqual(
      [],
    );
    expect(fromMock).not.toHaveBeenCalled();
  });
});
