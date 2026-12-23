import { beforeEach, describe, expect, it, vi } from "vitest";

const SESSION_ID = "00000000-0000-4000-8000-000000000010";

async function loadHistoryRoute(options?: {
  messagesForSession?: unknown[];
  syncRows?: unknown[];
}) {
  vi.resetModules();

  const deleteChatMessagesByIdsMock = vi
    .fn()
    .mockResolvedValue({ error: null });
  const deleteChatSessionForUserMock = vi
    .fn()
    .mockResolvedValue({ error: null });
  const upsertChatMessagesMock = vi.fn().mockResolvedValue({ error: null });

  vi.doMock("@/lib/supabase/config", () => ({
    hasSupabaseRuntimeEnv: () => true,
  }));
  vi.doMock("@/lib/supabase/server", () => ({
    createClient: async () => ({}),
  }));
  vi.doMock("@/lib/supabase/authQueries", () => ({
    getAuthenticatedUser: async () => ({ id: "user-1" }),
  }));
  vi.doMock("./requestGuards", () => ({
    consumeShenuteHistoryRateLimit: async () => ({ ok: true }),
  }));
  vi.doMock("@/features/shenute/lib/server/chatHistory", () => ({
    deleteChatMessagesByIds: deleteChatMessagesByIdsMock,
    deleteChatSessionForUser: deleteChatSessionForUserMock,
    listChatMessageSyncRows: async () => ({
      data: options?.syncRows ?? [],
      error: null,
    }),
    listChatMessagesForSession: async () => ({
      data: options?.messagesForSession ?? [],
      error: null,
    }),
    listChatSessionsForUser: async () => ({
      data: [{ id: SESSION_ID, title: "Chat", updated_at: null }],
      error: null,
    }),
    upsertChatMessages: upsertChatMessagesMock,
    upsertChatSession: async () => ({ error: null }),
  }));

  const handlers = await import("./historyRoute");

  return {
    ...handlers,
    deleteChatMessagesByIdsMock,
    deleteChatSessionForUserMock,
    upsertChatMessagesMock,
  };
}

describe("Shenute history route handlers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loads and deduplicates restored session messages by client_message_id", async () => {
    const { handleShenuteHistoryGet } = await loadHistoryRoute({
      messagesForSession: [
        {
          client_message_id: "client-1",
          content: "Old prompt",
          id: "row-1",
          metadata: { parts: [{ text: "Old prompt", type: "text" }] },
          role: "user",
        },
        {
          client_message_id: "client-1",
          content: "Updated prompt",
          id: "row-2",
          metadata: { parts: [{ text: "Updated prompt", type: "text" }] },
          role: "user",
        },
        {
          client_message_id: "client-2",
          content: "Answer",
          id: "row-3",
          metadata: null,
          role: "assistant",
        },
      ],
    });

    const response = await handleShenuteHistoryGet(
      new Request("https://copticcompass.com/api/shenute/history"),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      messages: [
        {
          content: "Updated prompt",
          id: "client-1",
          parts: [{ text: "Updated prompt", type: "text" }],
          role: "user",
        },
        {
          content: "Answer",
          id: "client-2",
          role: "assistant",
        },
      ],
      sessionId: SESSION_ID,
      success: true,
    });
  });

  it("preserves existing created_at timestamps, prunes omitted client_message_ids, and sets Cache-Control: no-store", async () => {
    const {
      deleteChatMessagesByIdsMock,
      handleShenuteHistoryPost,
      upsertChatMessagesMock,
    } = await loadHistoryRoute({
      syncRows: [
        {
          client_message_id: "msg-user-1",
          created_at: "2026-05-01T10:00:00.000Z",
          id: "db-1",
        },
        {
          client_message_id: "msg-old-regenerated",
          created_at: "2026-05-01T10:00:05.000Z",
          id: "db-stale",
        },
      ],
    });

    const response = await handleShenuteHistoryPost(
      new Request("https://copticcompass.com/api/shenute/history", {
        body: JSON.stringify({
          messages: [
            { content: "Explain ⳳⲉⲛ", id: "msg-user-1", role: "user" },
            {
              content: "In Bohairic, ⳳⲉⲛ means in.",
              id: "msg-assistant-2",
              role: "assistant",
            },
          ],
          sessionId: SESSION_ID,
        }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("no-store");

    const upsertedRows = upsertChatMessagesMock.mock.calls[0]?.[1];
    expect(upsertedRows?.[0]).toMatchObject({
      client_message_id: "msg-user-1",
      created_at: "2026-05-01T10:00:00.000Z",
      id: "db-1",
      metadata: {},
    });
    expect(deleteChatMessagesByIdsMock).toHaveBeenCalledWith(
      {},
      {
        messageIds: ["db-stale"],
        sessionId: SESSION_ID,
      },
    );
  });

  it("skips unchanged existing rows during delta sync and omits duplicate single-part metadata", async () => {
    const { handleShenuteHistoryPost, upsertChatMessagesMock } =
      await loadHistoryRoute({
        syncRows: [
          {
            client_message_id: "msg-user-1",
            content: "Explain ⳳⲉⲛ",
            created_at: "2026-05-01T10:00:00.000Z",
            id: "db-1",
            metadata: { parts: [{ text: "Explain ⳳⲉⲛ", type: "text" }] },
            role: "user",
          },
          {
            client_message_id: "msg-assistant-1",
            content: "In Bohairic, ⳳⲉⲛ means in.",
            created_at: "2026-05-01T10:00:02.000Z",
            id: "db-2",
            metadata: {},
            role: "assistant",
          },
        ],
      });

    const response = await handleShenuteHistoryPost(
      new Request("https://copticcompass.com/api/shenute/history", {
        body: JSON.stringify({
          messages: [
            {
              content: "Explain ⳳⲉⲛ",
              id: "msg-user-1",
              parts: [{ text: "Explain ⳳⲉⲛ", type: "text" }],
              role: "user",
            },
            {
              content: "In Bohairic, ⳳⲉⲛ means in.",
              id: "msg-assistant-1",
              parts: [{ text: "In Bohairic, ⳳⲉⲛ means in.", type: "text" }],
              role: "assistant",
            },
            {
              content: "Show an example sentence.",
              id: "msg-user-2",
              parts: [{ text: "Show an example sentence.", type: "text" }],
              role: "user",
            },
          ],
          sessionId: SESSION_ID,
        }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      }),
    );

    expect(response.status).toBe(200);
    expect(upsertChatMessagesMock).toHaveBeenCalledTimes(1);
    expect(upsertChatMessagesMock.mock.calls[0]?.[1]).toEqual([
      expect.objectContaining({
        client_message_id: "msg-user-2",
        content: "Show an example sentence.",
        metadata: {},
        role: "user",
      }),
    ]);
  });

  it("skips upsertChatMessages entirely when no message rows changed", async () => {
    const { handleShenuteHistoryPost, upsertChatMessagesMock } =
      await loadHistoryRoute({
        syncRows: [
          {
            client_message_id: "msg-user-1",
            content: "Explain ⳳⲉⲛ",
            created_at: "2026-05-01T10:00:00.000Z",
            id: "db-1",
            metadata: {},
            role: "user",
          },
        ],
      });

    const response = await handleShenuteHistoryPost(
      new Request("https://copticcompass.com/api/shenute/history", {
        body: JSON.stringify({
          messages: [
            {
              content: "Explain ⳳⲉⲛ",
              id: "msg-user-1",
              parts: [{ text: "Explain ⳳⲉⲛ", type: "text" }],
              role: "user",
            },
          ],
          sessionId: SESSION_ID,
        }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      }),
    );

    expect(response.status).toBe(200);
    expect(upsertChatMessagesMock).not.toHaveBeenCalled();
  });

  it("rejects oversized history payloads with 413 before saving", async () => {
    const { handleShenuteHistoryPost, upsertChatMessagesMock } =
      await loadHistoryRoute();

    const response = await handleShenuteHistoryPost(
      new Request("https://copticcompass.com/api/shenute/history", {
        body: JSON.stringify({ messages: [] }),
        headers: { "content-length": String(256 * 1024 + 1) },
        method: "POST",
      }),
    );

    expect(response.status).toBe(413);
    await expect(response.json()).resolves.toEqual({
      error: "Shenute history payload is too large.",
      success: false,
    });
    expect(upsertChatMessagesMock).not.toHaveBeenCalled();
  });

  it("deletes a user-scoped chat session", async () => {
    const { deleteChatSessionForUserMock, handleShenuteHistoryDelete } =
      await loadHistoryRoute();

    const response = await handleShenuteHistoryDelete(
      new Request(
        `https://copticcompass.com/api/shenute/history?sessionId=${SESSION_ID}`,
        { method: "DELETE" },
      ),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      sessionId: SESSION_ID,
      success: true,
    });
    expect(deleteChatSessionForUserMock).toHaveBeenCalledWith(
      {},
      {
        sessionId: SESSION_ID,
        userId: "user-1",
      },
    );
  });
});
