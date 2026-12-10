import { beforeEach, describe, expect, it, vi } from "vitest";

const SESSION_ID = "00000000-0000-4000-8000-000000000010";

describe("handleShenuteHistoryPost", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it("preserves existing created_at timestamps, prunes omitted client_message_ids, and sets Cache-Control: no-store", async () => {
    const upsertChatMessagesMock = vi.fn().mockResolvedValue({ error: null });
    const deleteChatMessagesByIdsMock = vi
      .fn()
      .mockResolvedValue({ error: null });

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
      deleteChatSessionForUser: vi.fn(),
      listChatMessageSyncRows: async () => ({
        data: [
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
        error: null,
      }),
      listChatMessagesForSession: vi.fn(),
      listChatSessionsForUser: async () => ({
        data: [{ id: SESSION_ID, title: "Chat", updated_at: null }],
        error: null,
      }),
      upsertChatMessages: upsertChatMessagesMock,
      upsertChatSession: async () => ({ error: null }),
    }));

    const { handleShenuteHistoryPost } = await import("./historyRoute");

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
    });
    expect(deleteChatMessagesByIdsMock).toHaveBeenCalledWith(
      {},
      {
        messageIds: ["db-stale"],
        sessionId: SESSION_ID,
      },
    );
  });
});
