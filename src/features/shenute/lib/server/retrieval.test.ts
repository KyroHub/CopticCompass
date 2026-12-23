import { describe, expect, it, vi } from "vitest";

type RetrievalModuleContext = {
  createServiceRoleClientMock: ReturnType<typeof vi.fn>;
  createSupabaseClientMock: ReturnType<typeof vi.fn>;
  generateHFEmbeddingsMock: ReturnType<typeof vi.fn>;
  getDictionarySearchPageMock: ReturnType<typeof vi.fn>;
  hasSupabaseServiceRoleEnvMock: ReturnType<typeof vi.fn>;
  rpcMock: ReturnType<typeof vi.fn>;
  searchCopticDocuments: typeof import("./retrieval").searchCopticDocuments;
  searchVocabularyByKeywords: typeof import("./retrieval").searchVocabularyByKeywords;
};

async function loadRetrievalModule(options?: {
  hasServiceRole?: boolean;
}): Promise<RetrievalModuleContext> {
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

  const createServiceRoleClientMock = vi.fn().mockReturnValue({
    rest: {},
    rpc: rpcMock,
  });
  const createSupabaseClientMock = vi.fn().mockReturnValue({
    rest: {},
    rpc: rpcMock,
  });
  const hasSupabaseServiceRoleEnvMock = vi
    .fn()
    .mockReturnValue(options?.hasServiceRole ?? true);
  const generateHFEmbeddingsMock = vi.fn().mockResolvedValue([[0.1, 0.2, 0.3]]);
  const getDictionarySearchPageMock = vi.fn().mockReturnValue({
    entries: [
      {
        dialects: {
          B: { absolute: "ⲓⲱⲧ" },
          S: { absolute: "ⲉⲓⲱⲧ", pronominal: "ⲉⲓⲱⲧ=" },
        },
        etym: "Egy",
        greekContext: { equivalents: ["πατήρ"] },
        headword: "ⲓⲱⲧ",
        id: 42,
        senses: [
          {
            grammar: { pos: "N" },
            meanings: { en: ["father", "parent"] },
          },
        ],
      },
    ],
    hasMore: false,
    limit: 6,
    nextOffset: null,
    offset: 0,
    totalEntries: 1,
    totalMatches: 1,
  });

  vi.doMock("@supabase/supabase-js", () => ({
    createClient: createSupabaseClientMock,
  }));
  vi.doMock("@/lib/supabase/config", () => ({
    getSupabaseRuntimeEnv: () => ({
      anonKey: "anon-test-key",
      url: "https://example.supabase.co",
    }),
  }));
  vi.doMock("@/features/dictionary/lib/dictionary", () => ({
    getDictionarySearchPage: getDictionarySearchPageMock,
  }));
  vi.doMock("@/lib/supabase/serviceRole", () => ({
    createServiceRoleClient: createServiceRoleClientMock,
    hasSupabaseServiceRoleEnv: hasSupabaseServiceRoleEnvMock,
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
    createSupabaseClientMock,
    generateHFEmbeddingsMock,
    getDictionarySearchPageMock,
    hasSupabaseServiceRoleEnvMock,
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

  it("falls back to the public anon Supabase client when SUPABASE_SERVICE_ROLE_KEY is omitted in collaborator dev setups", async () => {
    const {
      createServiceRoleClientMock,
      createSupabaseClientMock,
      searchCopticDocuments,
    } = await loadRetrievalModule({ hasServiceRole: false });

    await expect(searchCopticDocuments("father", 5)).resolves.toEqual([
      {
        content: "Dictionary chunk",
        metadata: { sourceName: "test" },
      },
    ]);

    expect(createServiceRoleClientMock).not.toHaveBeenCalled();
    expect(createSupabaseClientMock).toHaveBeenCalledWith(
      "https://example.supabase.co",
      "anon-test-key",
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      },
    );
  });
});

describe("searchVocabularyByKeywords", () => {
  it("queries the local in-memory dictionary without touching Supabase and deduplicates entries", async () => {
    const {
      createServiceRoleClientMock,
      getDictionarySearchPageMock,
      searchVocabularyByKeywords,
    } = await loadRetrievalModule();

    await expect(
      searchVocabularyByKeywords([
        "father!!!",
        "ⲓⲱⲧ??",
        "FATHER",
        "%%%ignored%%%",
      ]),
    ).resolves.toEqual([
      {
        content:
          "Coptic dictionary entry (#42): ⲓⲱⲧ. Part of speech: N. Dialects: B: ⲓⲱⲧ; S: ⲉⲓⲱⲧ / pron. ⲉⲓⲱⲧ=. English meanings: father, parent. Greek: πατήρ.",
        metadata: {
          dialect: "B, S",
          englishTranslation: "father, parent",
          entryId: 42,
          sourceName: "Coptic Compass Dictionary",
          type: "vocabulary",
          word: "ⲓⲱⲧ",
        },
      },
    ]);

    expect(createServiceRoleClientMock).not.toHaveBeenCalled();
    expect(getDictionarySearchPageMock).toHaveBeenCalledTimes(3);
    expect(getDictionarySearchPageMock).toHaveBeenNthCalledWith(1, {
      exactMatch: true,
      limit: 6,
      query: "father",
    });
    expect(getDictionarySearchPageMock).toHaveBeenNthCalledWith(2, {
      exactMatch: true,
      limit: 6,
      query: "ⲓⲱⲧ",
    });
    expect(getDictionarySearchPageMock).toHaveBeenNthCalledWith(3, {
      exactMatch: true,
      limit: 6,
      query: "ignored",
    });
  });

  it("falls back to substring lookup for 3+ char keywords when exact match returns empty", async () => {
    const { getDictionarySearchPageMock, searchVocabularyByKeywords } =
      await loadRetrievalModule();

    getDictionarySearchPageMock
      .mockReturnValueOnce({ entries: [] })
      .mockReturnValueOnce({
        entries: [
          {
            dialects: { B: { absolute: "ⲙⲉⲧⲓⲱⲧ" } },
            etym: "Egy",
            headword: "ⲙⲉⲧⲓⲱⲧ",
            id: 99,
            senses: [
              {
                grammar: { pos: "N" },
                meanings: { en: ["fatherhood"] },
              },
            ],
          },
        ],
      })
      .mockReturnValueOnce({ entries: [] });

    await expect(searchVocabularyByKeywords(["ⲙⲉⲧ", "in"])).resolves.toEqual([
      expect.objectContaining({
        metadata: expect.objectContaining({
          entryId: 99,
          word: "ⲙⲉⲧⲓⲱⲧ",
        }),
      }),
    ]);

    expect(getDictionarySearchPageMock).toHaveBeenNthCalledWith(1, {
      exactMatch: true,
      limit: 6,
      query: "ⲙⲉⲧ",
    });
    expect(getDictionarySearchPageMock).toHaveBeenNthCalledWith(2, {
      exactMatch: false,
      limit: 4,
      query: "ⲙⲉⲧ",
    });
    expect(getDictionarySearchPageMock).toHaveBeenNthCalledWith(3, {
      exactMatch: true,
      limit: 6,
      query: "in",
    });
    expect(getDictionarySearchPageMock).toHaveBeenCalledTimes(3);
  });

  it("returns early when every keyword sanitizes to empty", async () => {
    const {
      createServiceRoleClientMock,
      getDictionarySearchPageMock,
      searchVocabularyByKeywords,
    } = await loadRetrievalModule();

    await expect(searchVocabularyByKeywords(["!!!", "%%%"])).resolves.toEqual(
      [],
    );
    expect(getDictionarySearchPageMock).not.toHaveBeenCalled();
    expect(createServiceRoleClientMock).not.toHaveBeenCalled();
  });
});
