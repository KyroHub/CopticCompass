import { afterEach, describe, expect, it, vi } from "vitest";

import type { ChatMessageLike } from "@/features/shenute/shared";

import {
  deleteShenuteSessionOnline,
  loadShenuteHistoryOnline,
  loadShenuteSessionOnline,
  saveChatHistoryOnline,
  submitShenuteFeedbackOnline,
} from "./shenuteClientApi";

function createJsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    headers: {
      "Content-Type": "application/json",
    },
    status,
  });
}

describe("Shenute client API", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("forwards AbortSignal and parses payloads for history and encoded session loaders", async () => {
    const controller = new AbortController();
    const payload = {
      messages: [{ content: "ⲡⲉ", id: "message-1", role: "user" }],
      sessionId: "session / 1",
      sessions: [],
      success: true,
    };
    const fetcher = vi.fn(async () => createJsonResponse(payload));

    await expect(
      loadShenuteHistoryOnline(
        fetcher as unknown as typeof fetch,
        controller.signal,
      ),
    ).resolves.toEqual({ ok: true, payload });
    await expect(
      loadShenuteSessionOnline(
        "session / 1",
        fetcher as unknown as typeof fetch,
        controller.signal,
      ),
    ).resolves.toEqual({ ok: true, payload });

    expect(fetcher).toHaveBeenNthCalledWith(1, "/api/shenute/history", {
      signal: controller.signal,
    });
    expect(fetcher).toHaveBeenNthCalledWith(
      2,
      "/api/shenute/history?sessionId=session%20%2F%201",
      { signal: controller.signal },
    );
  });

  it("deletes a selected history session", async () => {
    const fetcher = vi.fn(async () => new Response(null, { status: 204 }));

    await expect(
      deleteShenuteSessionOnline(
        "session / 1",
        fetcher as unknown as typeof fetch,
      ),
    ).resolves.toBe(true);
    expect(fetcher).toHaveBeenCalledWith(
      "/api/shenute/history?sessionId=session%20%2F%201",
      { method: "DELETE" },
    );
  });

  it("serializes chat messages before saving history", async () => {
    vi.stubGlobal("window", {});
    const payload = {
      sessionId: "session-1",
      sessions: [],
      success: true,
    };
    const fetcher = vi.fn(async () => createJsonResponse(payload));
    const messages: ChatMessageLike[] = [
      {
        content: "  direct content  ",
        id: "user-1",
        parts: [
          { text: "part text", type: "text" },
          { value: "ignored", type: "tool" },
        ],
        role: "user",
      },
      {
        id: "assistant-1",
        parts: [
          { text: "first", type: "text" },
          { text: "second", type: "text" },
        ],
        role: "assistant",
      },
    ];

    await expect(
      saveChatHistoryOnline(
        messages,
        "session-1",
        fetcher as unknown as typeof fetch,
      ),
    ).resolves.toEqual(payload);
    expect(fetcher).toHaveBeenCalledWith("/api/shenute/history", {
      body: JSON.stringify({
        messages: [
          {
            content: "direct content",
            id: "user-1",
            parts: [{ text: "part text", type: "text" }],
            role: "user",
          },
          {
            content: "first\nsecond",
            id: "assistant-1",
            parts: [
              { text: "first", type: "text" },
              { text: "second", type: "text" },
            ],
            role: "assistant",
          },
        ],
        sessionId: "session-1",
      }),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    });
  });

  it("does not attempt to save browser history on the server", async () => {
    vi.stubGlobal("window", undefined);
    const fetcher = vi.fn();

    await expect(
      saveChatHistoryOnline(
        [],
        "session-1",
        fetcher as unknown as typeof fetch,
      ),
    ).resolves.toEqual({ success: false });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("posts Shenute feedback JSON and falls back cleanly on non-JSON failures", async () => {
    const feedback = {
      assistantMessageId: "assistant-1",
      assistantResponse: "A response",
      feedbackText: "Add this correction",
      inferenceProvider: "gemini_nmt" as const,
      prompt: "A prompt",
      shenuteSessionId: "session-1",
      signal: "admin_feedback" as const,
      userMessageId: "user-1",
    };
    const okFetcher = vi.fn(async () =>
      createJsonResponse({ ragIngested: true, success: true }),
    );

    await expect(
      submitShenuteFeedbackOnline(
        feedback,
        okFetcher as unknown as typeof fetch,
      ),
    ).resolves.toEqual({
      ok: true,
      payload: { ragIngested: true, success: true },
    });
    expect(okFetcher).toHaveBeenCalledWith("/api/shenute/feedback", {
      body: JSON.stringify(feedback),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    });

    const failingFetcher = vi.fn(
      async () => new Response("<h1>Feedback failed</h1>", { status: 500 }),
    );

    await expect(
      submitShenuteFeedbackOnline(
        { ...feedback, feedbackText: undefined, signal: "like" },
        failingFetcher as unknown as typeof fetch,
      ),
    ).resolves.toEqual({
      ok: false,
      payload: { success: false },
    });
  });
});
